'use strict';

import { GetItemCommand } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import {
    getSubscriptionStatus,
    SubscriptionStatus,
    User,
} from '@jackstenglein/chess-dojo-common/src/database/user';
import {
    FromCourseRequest,
    FromCourseSchema,
    OpeningRepertoireResponse,
} from '@jackstenglein/chess-dojo-common/src/openings/api';
import { OpeningRepertoireSchema } from '@jackstenglein/chess-dojo-common/src/openings/database';
import {
    mergeOpeningPgns,
    OpeningPgnMergeError,
} from '@jackstenglein/chess-dojo-common/src/openings/mergePgn';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    parseEvent,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { UpdateItemBuilder, attributeExists } from '../directoryService/database';
import { requireEditable } from './access';
import { dynamo, fetchRepertoire, getUser, repertoiresTable } from './database';
import { updateRepertoire } from './update';

const coursesTable = `${process.env.stage}-courses`;

const pathAndBodySchema = FromCourseSchema.and(
    OpeningRepertoireSchema.pick({ owner: true, id: true }),
);

interface CourseChapter {
    modules?: Array<{ pgns?: string[] }>;
}

interface CourseRecord {
    type: string;
    id: string;
    chapters?: CourseChapter[];
    includedWithSubscription?: boolean;
    availableForFreeUsers?: boolean;
}

/**
 * Merges entitled course chapter/module PGNs into a repertoire tree.
 * Existing moves/comments/NAGs are kept; new course branches are added.
 * Free tier still respects the 150/color move budget via updateRepertoire.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        const { username } = requireUserInfo(event);
        const request = parseEvent(event, pathAndBodySchema);
        const response = await fromCourse(request.owner, request.id, username, request);
        return success(response);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

async function fromCourse(
    owner: string,
    id: string,
    callerUsername: string,
    request: FromCourseRequest & { owner: string; id: string },
): Promise<OpeningRepertoireResponse> {
    const existing = await fetchRepertoire(owner, id);
    if (!existing) {
        throw new ApiError({ statusCode: 404, publicMessage: 'Repertoire not found' });
    }
    requireEditable(existing, callerUsername);

    const course = await fetchCourse(request.courseType, request.courseId);
    const user = await getUser(callerUsername);
    if (!isCourseEntitled(user, course)) {
        throw new ApiError({
            statusCode: 403,
            publicMessage: 'You do not have access to this course',
        });
    }

    const chapter = course.chapters?.[request.chapterIndex];
    if (!chapter) {
        throw new ApiError({
            statusCode: 400,
            publicMessage: 'Invalid request: chapterIndex out of range',
        });
    }

    const modules = chapter.modules ?? [];
    const indexes =
        request.moduleIndexes && request.moduleIndexes.length > 0
            ? request.moduleIndexes
            : modules.map((_, i) => i);

    const pgnParts: string[] = [];
    for (const index of indexes) {
        const mod = modules[index];
        if (!mod) {
            throw new ApiError({
                statusCode: 400,
                publicMessage: `Invalid request: moduleIndexes contains ${index}`,
            });
        }
        for (const pgn of mod.pgns ?? []) {
            if (pgn.trim()) {
                pgnParts.push(pgn.trim());
            }
        }
    }

    if (pgnParts.length === 0) {
        throw new ApiError({
            statusCode: 400,
            publicMessage: 'Selected course content has no PGNs to merge',
        });
    }

    let mergedPgn: string;
    try {
        mergedPgn = mergeOpeningPgns(existing.pgn, pgnParts);
    } catch (cause) {
        if (cause instanceof OpeningPgnMergeError) {
            throw new ApiError({
                statusCode: 400,
                publicMessage: cause.message,
                cause,
            });
        }
        throw new ApiError({
            statusCode: 400,
            publicMessage: 'Unable to merge course PGNs into this repertoire',
            cause,
        });
    }

    // Budget is enforced inside updateRepertoire (403 if free cap would be exceeded).
    const response = await updateRepertoire(owner, id, callerUsername, { pgn: mergedPgn });

    await dynamo.send(
        new UpdateItemBuilder()
            .key('owner', owner)
            .key('id', id)
            .set('provenance', {
                type: 'course',
                courseType: request.courseType,
                courseId: request.courseId,
                chapterIndex: request.chapterIndex,
                moduleIndexes: indexes,
            })
            .condition(attributeExists('id'))
            .table(repertoiresTable)
            .build(),
    );

    const refreshed = await fetchRepertoire(owner, id);
    return {
        ...response,
        repertoire: refreshed ?? response.repertoire,
    };
}

async function fetchCourse(type: string, id: string): Promise<CourseRecord> {
    const output = await dynamo.send(
        new GetItemCommand({
            TableName: coursesTable,
            Key: {
                type: { S: type },
                id: { S: id },
            },
        }),
    );
    if (!output.Item) {
        throw new ApiError({ statusCode: 404, publicMessage: 'Course not found' });
    }
    return unmarshall(output.Item) as CourseRecord;
}

/** Mirrors courseService/get access rules (admin / included / purchased). */
function isCourseEntitled(user: User, course: CourseRecord): boolean {
    if (user.isAdmin) {
        return true;
    }

    const subscribed = getSubscriptionStatus(user) === SubscriptionStatus.Subscribed;

    if (!course.availableForFreeUsers && !subscribed) {
        return false;
    }

    if (subscribed && course.includedWithSubscription) {
        return true;
    }

    if (user.purchasedCourses?.[course.id]) {
        return true;
    }

    return false;
}
