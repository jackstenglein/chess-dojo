import { AttributeValue, QueryCommand, QueryCommandOutput } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import {
    GetLiveClassViewsResponse,
    LiveClass,
    LiveClassViews,
    RECORDING_VIEWS_TYPE,
    RecordingViews,
} from '@jackstenglein/chess-dojo-common/src/liveClasses/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    requireUserInfo,
} from '../../directoryService/api';
import { dynamo, getUser, LIVE_CLASSES_TABLE } from '../../directoryService/database';
import { getYoutubeClient } from '../copyRecordings';
import { fetchClasses, jsonResponse } from '../listRecordings';

const YOUTUBE_ID_REGEX = /(?:\/embed\/|[?&]v=|youtu\.be\/)([\w-]{11})/;

/** The most videos YouTube returns in one request. */
const YOUTUBE_BATCH_SIZE = 50;

/**
 * Returns the views of every live class recording. Recordings on YouTube use YouTube's
 * view count; plays from S3 are counted by getRecording. The caller must be an admin.
 * @param event The event that triggered the request.
 * @returns The views of every live class recording.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const userInfo = requireUserInfo(event);
        const user = await getUser(userInfo.username);
        if (!user.isAdmin) {
            throw new ApiError({
                statusCode: 403,
                publicMessage: `You must be an admin to perform this action`,
            });
        }

        const [classes, siteViews] = await Promise.all([fetchClasses(), fetchSiteViews()]);
        const youtubeViews = await fetchYoutubeViews(classes);
        const response: GetLiveClassViewsResponse = {
            classes: getClassViews(classes, siteViews, youtubeViews),
            youtubeAvailable: !!youtubeViews,
            siteViewsSince: siteViews.map((v) => v.firstViewedAt).sort()[0],
        };
        return jsonResponse(event, response);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

/** Returns the play counters of the recordings in S3. */
async function fetchSiteViews(): Promise<RecordingViews[]> {
    let lastEvaluatedKey: Record<string, AttributeValue> | undefined = undefined;
    const views: RecordingViews[] = [];
    do {
        const response: QueryCommandOutput = await dynamo.send(
            new QueryCommand({
                KeyConditionExpression: `#type = :type`,
                ExpressionAttributeNames: { '#type': 'type' },
                ExpressionAttributeValues: { ':type': { S: RECORDING_VIEWS_TYPE } },
                TableName: LIVE_CLASSES_TABLE,
                ExclusiveStartKey: lastEvaluatedKey,
            }),
        );
        views.push(...(response.Items ?? []).map((item) => unmarshall(item) as RecordingViews));
        lastEvaluatedKey = response.LastEvaluatedKey;
    } while (lastEvaluatedKey);
    return views;
}

/**
 * Returns the view count of every YouTube video in the given classes by video id, or
 * undefined if YouTube could not be read.
 * @param classes The classes to get the views for.
 */
async function fetchYoutubeViews(classes: LiveClass[]): Promise<Map<string, number> | undefined> {
    const ids = [
        ...new Set(classes.flatMap((c) => c.recordings.map((r) => getYoutubeId(r.url) ?? ''))),
    ].filter((id) => id);
    try {
        const client = await getYoutubeClient();
        const batches: string[][] = [];
        for (let i = 0; i < ids.length; i += YOUTUBE_BATCH_SIZE) {
            batches.push(ids.slice(i, i + YOUTUBE_BATCH_SIZE));
        }
        const responses = await Promise.all(
            batches.map((id) =>
                client.videos.list({ part: ['statistics'], id, maxResults: YOUTUBE_BATCH_SIZE }),
            ),
        );
        const views = new Map<string, number>();
        for (const video of responses.flatMap((r) => r.data.items ?? [])) {
            if (video.id && video.statistics?.viewCount != null) {
                views.set(video.id, Number(video.statistics.viewCount));
            }
        }
        return views;
    } catch (err) {
        console.error('Failed to get YouTube views:', err);
        return undefined;
    }
}

/**
 * Returns the YouTube video id in the given URL.
 * @param url The URL to parse.
 */
export function getYoutubeId(url?: string): string | undefined {
    return url ? YOUTUBE_ID_REGEX.exec(url)?.[1] : undefined;
}

/**
 * Combines the classes with their views. A recording on YouTube can also be played from
 * S3 (the free sample), in which case the counts are added together.
 * @param classes The live classes.
 * @param siteViews The play counters of the recordings in S3.
 * @param youtubeViews The YouTube view counts by video id, if available.
 */
export function getClassViews(
    classes: LiveClass[],
    siteViews: Pick<RecordingViews, 'id' | 'views'>[],
    youtubeViews?: Map<string, number>,
): LiveClassViews[] {
    // Two recordings from the same day share an S3 key, so each counter is used once.
    const remaining = new Map(siteViews.map((v) => [v.id, v.views]));
    return classes.map(({ type, id, name, teacher, recordings }) => ({
        type,
        id,
        name,
        teacher,
        recordings: recordings.map(({ date, title, s3Key, url }) => {
            const youtubeId = getYoutubeId(url);
            const onYoutube = youtubeId ? youtubeViews?.get(youtubeId) : 0;
            const onSite = remaining.get(s3Key) ?? 0;
            remaining.delete(s3Key);
            return {
                date,
                title,
                views: onYoutube === undefined ? undefined : onYoutube + onSite,
            };
        }),
    }));
}
