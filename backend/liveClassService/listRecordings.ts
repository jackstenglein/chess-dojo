import { AttributeValue, QueryCommand, QueryCommandOutput } from '@aws-sdk/client-dynamodb';
import { _Object, ListObjectsV2Command, S3Client } from '@aws-sdk/client-s3';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { SubscriptionTier, User } from '@jackstenglein/chess-dojo-common/src/database/user';
import {
    canManageLiveClass,
    getLiveClassHomeworkId,
    LIVE_CLASS_COACHES_TYPE,
    LIVE_CLASS_HOMEWORK_TYPE,
    LiveClass,
    LiveClassCoaches,
    LiveClassHomework,
    LiveClassHomeworkSummary,
} from '@jackstenglein/chess-dojo-common/src/liveClasses/api';
import {
    APIGatewayProxyEventV2,
    APIGatewayProxyHandlerV2,
    APIGatewayProxyResultV2,
} from 'aws-lambda';
import { gzipSync } from 'zlib';
import { errToApiGatewayProxyResultV2, getUserInfo } from '../directoryService/api';
import {
    dynamo,
    GetItemBuilder,
    LIVE_CLASSES_TABLE,
    USER_TABLE,
} from '../directoryService/database';
import {
    attachCourseAccess,
    canAccessLiveClassContent,
    courseForLiveClass,
    loadWorkshopCourses,
} from './courseAccess';
import { MeetingInfo, parseMeetingInfo } from './meetingInfo';

const S3_BUCKET = process.env.s3Bucket;
const S3_CLIENT = new S3Client({ region: 'us-east-1' });
const STAGE = process.env.stage || '';
const DATE_REGEX = /\d{4}-\d{2}-\d{2}/;

var meetingInfos: MeetingInfo[] = [];

/** How long a warm lambda reuses the class list before reading S3 and Dynamo again. */
const CLASSES_CACHE_MS = 5 * 60 * 1000;

/** The class list, before redaction, cached for the lifetime of the lambda context. */
let cachedClasses: { fetchedAt: number; classes: LiveClass[] } | undefined;

/**
 * Returns a list of class recordings found in S3.
 * @param event The event that triggered the lambda.
 * @returns A list of class recordings found in S3.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: ', event);
        const [allClasses, user, courses] = await Promise.all([
            fetchClasses(),
            fetchCaller(event),
            loadWorkshopCourses(),
        ]);
        // Redaction changes the classes, so it works on a copy of the cached list.
        const classes = structuredClone(allClasses)
            .map((liveClass) => {
                attachCourseAccess(liveClass, courseForLiveClass(courses, liveClass.id));
                return liveClass;
            })
            .filter(
                (liveClass) =>
                    liveClass.type !== SubscriptionTier.Lecture ||
                    liveClass.showOnLiveClassesPage !== false,
            );
        redactRecordings(user, classes, courses);
        redactCoaches(user, classes);
        return jsonResponse(event, { classes });
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

/**
 * A 200 JSON response, gzipped when the client accepts it: the list of every class and
 * recording is a few hundred KB, and API Gateway does not compress responses. Unlike
 * success(), the body is not logged.
 */
export function jsonResponse(
    event: APIGatewayProxyEventV2,
    value: unknown,
): APIGatewayProxyResultV2 {
    const body = JSON.stringify(value);
    const acceptEncoding = event.headers?.['accept-encoding'] ?? '';
    if (/\bgzip\b/.test(acceptEncoding)) {
        return {
            statusCode: 200,
            headers: { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip' },
            isBase64Encoded: true,
            body: gzipSync(body).toString('base64'),
        };
    }
    return { statusCode: 200, headers: { 'Content-Type': 'application/json' }, body };
}

/**
 * Returns every live class, from S3 and Dynamo, reusing the list for a few minutes in
 * a warm lambda.
 */
export async function fetchClasses(): Promise<LiveClass[]> {
    if (cachedClasses && Date.now() - cachedClasses.fetchedAt < CLASSES_CACHE_MS) {
        return cachedClasses.classes;
    }
    const fetchedAt = Date.now();
    const [dynamoClasses, homework, coaches, s3Response] = await Promise.all([
        fetchFromDynamo(),
        fetchHomework(),
        fetchCoaches(),
        S3_CLIENT.send(new ListObjectsV2Command({ Bucket: S3_BUCKET })),
    ]);
    const classes = getLiveClasses(s3Response.Contents ?? [], getMeetingInfos());
    classes.push(...dynamoClasses);
    addHomework(classes, homework);
    addCoaches(classes, coaches);
    cachedClasses = { fetchedAt, classes };
    return classes;
}

async function fetchFromDynamo(): Promise<LiveClass[]> {
    let lastEvaluatedKey: Record<string, AttributeValue> | undefined = undefined;
    const classes: LiveClass[] = [];

    for (const tier of [SubscriptionTier.Lecture /*SubscriptionTier.GameReview*/]) {
        do {
            const response: QueryCommandOutput = await dynamo.send(
                new QueryCommand({
                    KeyConditionExpression: `#type = :type`,
                    ExpressionAttributeNames: { '#type': 'type' },
                    ExpressionAttributeValues: { ':type': { S: tier } },
                    TableName: LIVE_CLASSES_TABLE,
                    ExclusiveStartKey: lastEvaluatedKey,
                }),
            );
            classes.push(...(response.Items ?? []).map((item) => unmarshall(item) as LiveClass));
            lastEvaluatedKey = response.LastEvaluatedKey;
        } while (lastEvaluatedKey);
    }

    for (const liveClass of classes) {
        liveClass.recordings.sort((lhs, rhs) => rhs.date.localeCompare(lhs.date));
    }
    classes.sort((lhs, rhs) =>
        lhs.recordings[0]?.date.localeCompare(rhs.recordings[0]?.date || ''),
    );
    return classes;
}

/** Returns the id and name of every homework. The PGNs are left out. */
async function fetchHomework(): Promise<Pick<LiveClassHomework, 'id' | 'name'>[]> {
    let lastEvaluatedKey: Record<string, AttributeValue> | undefined = undefined;
    const homework: Pick<LiveClassHomework, 'id' | 'name'>[] = [];
    do {
        const response: QueryCommandOutput = await dynamo.send(
            new QueryCommand({
                KeyConditionExpression: `#type = :type`,
                ProjectionExpression: '#id, #name',
                ExpressionAttributeNames: { '#type': 'type', '#id': 'id', '#name': 'name' },
                ExpressionAttributeValues: { ':type': { S: LIVE_CLASS_HOMEWORK_TYPE } },
                TableName: LIVE_CLASSES_TABLE,
                ExclusiveStartKey: lastEvaluatedKey,
            }),
        );
        homework.push(
            ...(response.Items ?? []).map(
                (item) => unmarshall(item) as Pick<LiveClassHomework, 'id' | 'name'>,
            ),
        );
        lastEvaluatedKey = response.LastEvaluatedKey;
    } while (lastEvaluatedKey);
    return homework;
}

/**
 * Adds the name of each homework to the recording it was reviewed in: the one from the date it
 * was set for or, if the class moved, the first one after that. Homework for a class that is not
 * recorded yet is added to the class. The classes are modified in place.
 * @param classes The live classes to add the homework to.
 * @param homework The homework to add.
 */
export function addHomework(
    classes: LiveClass[],
    homework: Pick<LiveClassHomework, 'id' | 'name'>[],
) {
    for (const liveClass of classes) {
        const prefix = getLiveClassHomeworkId(liveClass.id, '');
        const byDate = new Map(
            homework
                .filter(({ id }) => id.startsWith(prefix))
                .map(({ id, name }) => [id.slice(prefix.length), name])
                .sort(([a], [b]) => a.localeCompare(b)) as [string, string][],
        );
        for (const recording of liveClass.recordings) {
            const name = byDate.get(recording.date);
            if (name) {
                recording.homework = { name };
            }
        }

        const recorded = new Set(liveClass.recordings.map((r) => r.date));
        const oldestFirst = [...liveClass.recordings].sort((a, b) => a.date.localeCompare(b.date));
        const upcoming: LiveClassHomeworkSummary[] = [];
        for (const [date, name] of byDate) {
            if (recorded.has(date)) {
                continue;
            }
            const next = oldestFirst.find((r) => r.date > date);
            if (!next) {
                upcoming.push({ name, date });
            } else {
                next.homework ??= { name, date };
            }
        }
        if (upcoming.length > 0) {
            liveClass.upcomingHomework = upcoming;
        }
    }
}

/** Returns the coaches of every class that has any. */
async function fetchCoaches(): Promise<LiveClassCoaches[]> {
    let lastEvaluatedKey: Record<string, AttributeValue> | undefined = undefined;
    const coaches: LiveClassCoaches[] = [];
    do {
        const response: QueryCommandOutput = await dynamo.send(
            new QueryCommand({
                KeyConditionExpression: `#type = :type`,
                ExpressionAttributeNames: { '#type': 'type' },
                ExpressionAttributeValues: { ':type': { S: LIVE_CLASS_COACHES_TYPE } },
                TableName: LIVE_CLASSES_TABLE,
                ExclusiveStartKey: lastEvaluatedKey,
            }),
        );
        coaches.push(...(response.Items ?? []).map((item) => unmarshall(item) as LiveClassCoaches));
        lastEvaluatedKey = response.LastEvaluatedKey;
    } while (lastEvaluatedKey);
    return coaches;
}

/**
 * Adds the coaches to their classes. The classes are modified in place.
 * @param classes The live classes to add the coaches to.
 * @param coaches The coaches to add.
 */
export function addCoaches(
    classes: LiveClass[],
    coaches: Pick<LiveClassCoaches, 'id' | 'coaches'>[],
) {
    const byClass = new Map(coaches.map((c) => [c.id, c.coaches]));
    for (const liveClass of classes) {
        liveClass.coaches = byClass.get(liveClass.id);
    }
}

/**
 * Removes the coaches from the classes the caller can't manage.
 * The classes are modified in place.
 * @param user The caller, or undefined for public requests.
 * @param classes The list of live classes to redact.
 */
export function redactCoaches(user: User | undefined, classes: LiveClass[]) {
    for (const liveClass of classes) {
        if (!canManageLiveClass(user, liveClass.coaches)) {
            liveClass.coaches = undefined;
        }
    }
}

/**
 * Returns the caller, or undefined for public requests.
 * @param event The event that triggered the lambda.
 */
async function fetchCaller(event: APIGatewayProxyEventV2): Promise<User | undefined> {
    const username = getUserInfo(event).username;
    if (!username) {
        return undefined;
    }
    return new GetItemBuilder<User>().key('username', username).table(USER_TABLE).send();
}

/**
 * Redacts recording URLs the caller cannot access.
 * The classes are modified in place.
 */
export function redactRecordings(
    user: User | undefined,
    classes: LiveClass[],
    courses: Awaited<ReturnType<typeof loadWorkshopCourses>> = [],
) {
    for (const liveClass of classes) {
        const course = courseForLiveClass(courses, liveClass.id);
        const allowed =
            liveClass.type === SubscriptionTier.GameReview
                ? canAccessLiveClassContent(user, SubscriptionTier.GameReview, undefined)
                : canAccessLiveClassContent(user, SubscriptionTier.Lecture, course);
        if (!allowed) {
            for (const recording of liveClass.recordings) {
                recording.url = undefined;
            }
        }
    }
}

/**
 * Gets the list of live classes from the S3 items and meeting infos.
 * @param s3Items The list of S3 items to process.
 * @param meetingInfos The list of meeting infos to use.
 * @returns The list of live classes.
 */
export function getLiveClasses(s3Items: _Object[], meetingInfos: MeetingInfo[]): LiveClass[] {
    const classMap: Record<string, LiveClass> = {};
    for (const item of s3Items) {
        processItem(item, meetingInfos, classMap);
    }

    const classes = Object.values(classMap).sort((lhs, rhs) =>
        lhs.recordings[0].date.localeCompare(rhs.recordings[0].date),
    );
    for (const liveClass of classes) {
        liveClass.recordings.sort((lhs, rhs) => rhs.date.localeCompare(lhs.date));
    }
    return classes;
}

/**
 * Gets the list of meeting infos from the local files. The result is cached
 * for the lifetime of the lambda context.
 * @returns The list of meeting infos.
 */
function getMeetingInfos(): MeetingInfo[] {
    if (meetingInfos.length > 0) {
        return meetingInfos;
    }
    meetingInfos = [
        ...parseMeetingInfo(`lectures-${STAGE}.json`, SubscriptionTier.Lecture),
        ...parseMeetingInfo(`game-reviews-${STAGE}.json`, SubscriptionTier.GameReview),
    ];
    return meetingInfos;
}

/**
 * Adds the S3 item to the classes map. If the item does not match
 * any of the meeting info's AWS S3 folders, it will be skipped.
 * @param item The item to add to the classes map.
 * @param meetingInfos The list of meeting infos to use.
 * @param classes The map of classes already found.
 */
function processItem(
    item: _Object,
    meetingInfos: MeetingInfo[],
    classes: Record<string, LiveClass>,
) {
    const meetingInfo = meetingInfos.find((info) => item.Key?.includes(`/${info.awsS3Folder}/`));
    if (!meetingInfo) {
        console.error(`No meeting info found for item ${item.Key}`);
        return;
    }
    if (meetingInfo.id && meetingInfo.type === SubscriptionTier.Lecture) {
        // Handled outside of S3 (in Dynamo). Not logged: there is one such item per
        // recording, and logging each one slowed every request.
        return;
    }

    let date = item.Key?.split('/').at(-1);
    if (!date || !DATE_REGEX.test(date)) {
        console.error(`No date found for item ${item.Key}`);
        return;
    }
    date = DATE_REGEX.exec(date)?.[0] ?? date;

    if (!classes[meetingInfo.name]) {
        classes[meetingInfo.name] = { ...meetingInfo, recordings: [] };
    }
    classes[meetingInfo.name].recordings.push({ date, s3Key: item.Key ?? '' });
}
