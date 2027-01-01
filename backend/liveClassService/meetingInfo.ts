import { QueryCommand, QueryCommandOutput } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import { LiveClass } from '@jackstenglein/chess-dojo-common/src/liveClasses/api';
import { readFileSync } from 'fs';
import { ApiError } from '../directoryService/api';
import { dynamo, LIVE_CLASSES_TABLE } from '../directoryService/database';

export interface MeetingInfo extends Omit<LiveClass, 'recordings'> {
    /** The name of the meeting. */
    name: string;
    /** The names of the Google Meets for the meeting. */
    googleMeetNames: string[];
    /** The IDs of the Google Meet for the meeting. */
    googleMeetIds: string[];
    /** The AWS S3 folder of the meeting's recordings. */
    awsS3Folder: string;
    /** The YouTube playlist ID for uploading recordings. */
    playlistId?: string;
}

/**
 * Parses the meeting info file into a list of meeting info objects. The
 * given tier will be added to the meeting info objects.
 * @param filePath The path to the meeting info file.
 * @param tier The tier to add to the meeting info objects.
 * @returns A list of meeting info objects.
 */
export function parseMeetingInfo(
    filePath: string,
    tier: SubscriptionTier.GameReview | SubscriptionTier.Lecture,
): MeetingInfo[] {
    const data = readFileSync(filePath, 'utf8');
    if (!data) {
        throw new ApiError({
            statusCode: 500,
            publicMessage: 'Internal server error',
            privateMessage: `meeting info file ${filePath} not found or empty`,
        });
    }

    try {
        const meetingInfos: Omit<MeetingInfo, 'type'>[] = JSON.parse(data);
        return meetingInfos.map((info) => ({ ...info, type: tier }));
    } catch (error) {
        throw new ApiError({
            statusCode: 500,
            publicMessage: 'Internal server error',
            privateMessage: `meeting info file ${filePath} is not valid JSON`,
            cause: error,
        });
    }
}

/**
 * Loads LECTURE meeting matchers from the live-classes table, falling back to
 * lectures-{stage}.json for classes that have not been migrated yet.
 */
export async function loadLectureMeetingInfos(stage: string): Promise<MeetingInfo[]> {
    const fromFile = parseMeetingInfo(`lectures-${stage}.json`, SubscriptionTier.Lecture);
    const fromTable: MeetingInfo[] = [];
    let lastEvaluatedKey: QueryCommandOutput['LastEvaluatedKey'];
    do {
        const response = await dynamo.send(
            new QueryCommand({
                TableName: LIVE_CLASSES_TABLE,
                KeyConditionExpression: '#type = :type',
                ExpressionAttributeNames: { '#type': 'type' },
                ExpressionAttributeValues: { ':type': { S: SubscriptionTier.Lecture } },
                ExclusiveStartKey: lastEvaluatedKey,
            }),
        );
        for (const item of response.Items ?? []) {
            const liveClass = unmarshall(item) as LiveClass;
            if (!liveClass.googleMeetNames?.length && !liveClass.googleMeetIds?.length) {
                continue;
            }
            fromTable.push({
                type: SubscriptionTier.Lecture,
                id: liveClass.id,
                name: liveClass.name,
                googleMeetNames: liveClass.googleMeetNames ?? [],
                googleMeetIds: liveClass.googleMeetIds ?? [],
                cohortRange: liveClass.cohortRange,
                tags: liveClass.tags,
                teacher: liveClass.teacher,
                description: liveClass.description,
                imageUrl: liveClass.imageUrl,
                awsS3Folder: liveClass.awsS3Folder ?? '',
                playlistId: liveClass.playlistId,
            });
        }
        lastEvaluatedKey = response.LastEvaluatedKey;
    } while (lastEvaluatedKey);

    if (fromTable.length === 0) {
        return fromFile;
    }
    const migratedIds = new Set(fromTable.map((info) => info.id).filter(Boolean));
    const migratedNames = new Set(fromTable.map((info) => info.name));
    return [
        ...fromTable,
        ...fromFile.filter((info) => !migratedIds.has(info.id) && !migratedNames.has(info.name)),
    ];
}
