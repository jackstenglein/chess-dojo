import { QueryCommand, QueryCommandOutput } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import {
    canAccessCourseContent,
    CourseAccessFields,
} from '@jackstenglein/chess-dojo-common/src/courses/access';
import {
    getSubscriptionTier,
    SubscriptionTier,
    User,
} from '@jackstenglein/chess-dojo-common/src/database/user';
import { LiveClass } from '@jackstenglein/chess-dojo-common/src/liveClasses/api';
import { ApiError } from '../directoryService/api';
import { COURSES_TABLE, dynamo } from '../directoryService/database';

/** Catalogue fields loaded from WORKSHOP courses. */
export interface WorkshopCourse extends CourseAccessFields {
    type: string;
    name: string;
    liveClassId?: string;
}

const CACHE_MS = 5 * 60 * 1000;
let cachedCourses: { fetchedAt: number; courses: WorkshopCourse[] } | undefined;

/** Clears the in-memory workshop catalogue cache. Used by tests. */
export function resetWorkshopCourseCache() {
    cachedCourses = undefined;
}

/** Loads published workshop courses from the catalogue index. */
export async function loadWorkshopCourses(): Promise<WorkshopCourse[]> {
    if (cachedCourses && Date.now() - cachedCourses.fetchedAt < CACHE_MS) {
        return cachedCourses.courses;
    }
    try {
        const courses: WorkshopCourse[] = [];
        let lastEvaluatedKey: QueryCommandOutput['LastEvaluatedKey'];
        do {
            const response = await dynamo.send(
                new QueryCommand({
                    TableName: COURSES_TABLE,
                    IndexName: 'CourseCatalogIndex',
                    KeyConditionExpression: '#type = :type',
                    ExpressionAttributeNames: { '#type': 'type' },
                    ExpressionAttributeValues: { ':type': { S: 'WORKSHOP' } },
                    ExclusiveStartKey: lastEvaluatedKey,
                }),
            );
            courses.push(
                ...(response.Items ?? []).map((item) => unmarshall(item) as WorkshopCourse),
            );
            lastEvaluatedKey = response.LastEvaluatedKey;
        } while (lastEvaluatedKey);
        cachedCourses = { fetchedAt: Date.now(), courses };
        return courses;
    } catch (err) {
        console.error('Failed to load workshop courses:', err);
        return [];
    }
}

/** Finds the workshop course linked to a live class id. */
export function courseForLiveClass(
    courses: WorkshopCourse[],
    liveClassId: string | undefined,
): WorkshopCourse | undefined {
    if (!liveClassId) {
        return undefined;
    }
    return courses.find((course) => course.liveClassId === liveClassId);
}

/** Finds the workshop course whose live class owns this recording key. */
export function courseForRecording(
    courses: WorkshopCourse[],
    classes: Pick<LiveClass, 'id' | 'awsS3Folder' | 'recordings'>[],
    s3Key: string,
): WorkshopCourse | undefined {
    const liveClass = classes.find(
        (item) =>
            item.recordings?.some((recording) => recording.s3Key === s3Key) ||
            (!!item.awsS3Folder && s3Key.includes(`/${item.awsS3Folder}/`)),
    );
    return courseForLiveClass(courses, liveClass?.id);
}

/** Copies unified course flags onto a live class for listing and playback. */
export function attachCourseAccess(liveClass: LiveClass, course: WorkshopCourse | undefined) {
    if (!course) {
        return;
    }
    liveClass.courseId = course.id;
    liveClass.includedTiers = [...(course.includedTiers ?? [])];
    liveClass.availableForFreeUsers = course.availableForFreeUsers;
    liveClass.purchaseIncludesLiveMeetings = course.purchaseIncludesLiveMeetings;
    liveClass.showOnLiveClassesPage = course.showOnLiveClassesPage;
}

/**
 * Returns true if the caller may watch a LECTURE recording or open its homework.
 * Game Review recordings keep the Sensei Review tier check. Admins always pass.
 */
export function canAccessLiveClassContent(
    user: User | undefined,
    s3KeyOrType: string,
    course: WorkshopCourse | undefined,
): boolean {
    if (user?.isAdmin) {
        return true;
    }
    if (
        s3KeyOrType.startsWith(SubscriptionTier.GameReview) ||
        s3KeyOrType === SubscriptionTier.GameReview
    ) {
        return getSubscriptionTier(user) === SubscriptionTier.GameReview;
    }
    if (course) {
        return canAccessCourseContent(course, user);
    }
    const tier = getSubscriptionTier(user);
    return tier === SubscriptionTier.Lecture || tier === SubscriptionTier.GameReview;
}

/** Throws 403 if the caller cannot access the recording. */
export function requireLiveClassContentAccess(
    user: User,
    s3Key: string,
    course: WorkshopCourse | undefined,
) {
    if (canAccessLiveClassContent(user, s3Key, course)) {
        return;
    }
    if (s3Key.startsWith(SubscriptionTier.GameReview)) {
        throw new ApiError({
            statusCode: 403,
            publicMessage: `You must be a subscriber on the Sensei Review tier to download this recording`,
        });
    }
    throw new ApiError({
        statusCode: 403,
        publicMessage: `You do not have access to this recording`,
    });
}
