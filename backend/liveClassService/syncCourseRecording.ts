import { GetItemCommand, PutItemCommand, QueryCommand } from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';
import { createHash, randomBytes } from 'crypto';
import { COURSES_TABLE, dynamo } from '../directoryService/database';

const LATEST_RECORDINGS = 'Latest recordings';
const MAX_RETRIES = 5;

export interface CourseRecording {
    liveClassId: string;
    date: string;
    url: string;
    title?: string;
}

interface CourseModule {
    id?: string;
    name?: string;
    type?: string;
    videoUrls?: string[];
    [key: string]: unknown;
}

interface CourseChapter {
    name?: string;
    modules?: CourseModule[];
    [key: string]: unknown;
}

export interface WorkshopCourseItem {
    type: string;
    id: string;
    liveClassId?: string;
    revision?: string;
    chapters?: CourseChapter[];
    [key: string]: unknown;
}

/** Returns true if any module already embeds this YouTube URL. */
export function courseContainsVideo(course: WorkshopCourseItem, url: string): boolean {
    return (course.chapters ?? []).some((chapter) =>
        (chapter.modules ?? []).some((module) => (module.videoUrls ?? []).includes(url)),
    );
}

/**
 * Appends a recording module to the Latest recordings chapter unless the
 * YouTube URL is already present. Returns whether the course changed.
 */
export function appendRecordingToCourse(
    course: WorkshopCourseItem,
    recording: CourseRecording,
): boolean {
    if (!recording.url || courseContainsVideo(course, recording.url)) {
        return false;
    }
    const moduleId = `${recording.liveClassId}/${recording.date}`;
    const chapters = [...(course.chapters ?? [])];
    let chapter = chapters.find((item) => item.name === LATEST_RECORDINGS);
    if (!chapter) {
        chapter = { name: LATEST_RECORDINGS, modules: [] };
        chapters.push(chapter);
    }
    const modules = [...(chapter.modules ?? [])];
    if (modules.some((module) => module.id === moduleId)) {
        return false;
    }
    modules.push({
        id: moduleId,
        name: recording.title || recording.date,
        type: 'VIDEO',
        description: '',
        postscript: '',
        videoUrls: [recording.url],
        pgns: [],
        coach: 'JESSE',
        positions: [],
        boardOrientation: 'white',
    });
    chapter.modules = modules;
    course.chapters = chapters;
    return true;
}

async function findCourseByLiveClassId(
    liveClassId: string,
): Promise<WorkshopCourseItem | undefined> {
    const response = await dynamo.send(
        new QueryCommand({
            TableName: COURSES_TABLE,
            IndexName: 'CourseCatalogIndex',
            KeyConditionExpression: '#type = :type',
            FilterExpression: 'liveClassId = :liveClassId',
            ExpressionAttributeNames: { '#type': 'type' },
            ExpressionAttributeValues: {
                ':type': { S: 'WORKSHOP' },
                ':liveClassId': { S: liveClassId },
            },
        }),
    );
    const item = response.Items?.[0];
    if (!item) {
        return undefined;
    }
    const summary = unmarshall(item) as WorkshopCourseItem;
    const full = await dynamo.send(
        new GetItemCommand({
            TableName: COURSES_TABLE,
            Key: marshall({ type: summary.type, id: summary.id }),
            ConsistentRead: true,
        }),
    );
    return full.Item ? (unmarshall(full.Item) as WorkshopCourseItem) : undefined;
}

function nextRevision(course: WorkshopCourseItem): string {
    return createHash('sha256')
        .update(`${course.revision ?? ''}\n${randomBytes(8).toString('hex')}`)
        .digest('hex')
        .slice(0, 16);
}

/**
 * Adds a new live-class recording to the linked workshop course.
 * Duplicate YouTube URLs are skipped. A 409 reloads the course and retries.
 */
export async function syncRecordingToCourse(recording: CourseRecording): Promise<void> {
    if (!recording.liveClassId || !recording.url) {
        return;
    }
    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
        const course = await findCourseByLiveClassId(recording.liveClassId);
        if (!course) {
            console.warn(`No workshop course linked to live class ${recording.liveClassId}`);
            return;
        }
        const baseRevision = course.revision ?? '';
        if (!appendRecordingToCourse(course, recording)) {
            return;
        }
        course.revision = nextRevision(course);
        try {
            await dynamo.send(
                new PutItemCommand({
                    TableName: COURSES_TABLE,
                    Item: marshall(course, { removeUndefinedValues: true }),
                    ConditionExpression:
                        'attribute_not_exists(#revision) OR #revision = :base OR #revision = :next',
                    ExpressionAttributeNames: { '#revision': 'revision' },
                    ExpressionAttributeValues: marshall({
                        ':base': baseRevision,
                        ':next': course.revision,
                    }),
                }),
            );
            return;
        } catch (err) {
            const name = (err as { name?: string }).name;
            if (name !== 'ConditionalCheckFailedException' || attempt === MAX_RETRIES - 1) {
                throw err;
            }
        }
    }
}
