import { AttributeValue, QueryCommand, QueryCommandOutput } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import {
    GetLiveClassViewsResponse,
    LiveClass,
    LiveClassOpens,
    LiveClassViews,
    RECORDING_MONTH_VIEWS_TYPE,
    RECORDING_VIEWS_TYPE,
    RecordingMonthViews,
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
 * view count; plays from S3 are counted by getRecording. Months and different members are
 * counted on the site for both. The caller must be an admin.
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

        const [classes, siteViews, monthViews] = await Promise.all([
            fetchClasses(),
            fetchCounters<RecordingViews>(RECORDING_VIEWS_TYPE),
            fetchCounters<RecordingMonthViews>(RECORDING_MONTH_VIEWS_TYPE),
        ]);
        const opensOf = (type?: LiveClass['type']) =>
            getOpens(
                monthViews,
                classes.filter((c) => !type || c.type === type).flatMap((c) => c.recordings),
            );
        const youtubeViews = await fetchYoutubeViews(classes);
        const response: GetLiveClassViewsResponse = {
            classes: getClassViews(classes, siteViews, monthViews, youtubeViews),
            youtubeAvailable: !!youtubeViews,
            siteViewsSince: siteViews.map((v) => v.firstViewedAt).sort()[0],
            all: opensOf(),
            byType: {
                [SubscriptionTier.Lecture]: opensOf(SubscriptionTier.Lecture),
                [SubscriptionTier.GameReview]: opensOf(SubscriptionTier.GameReview),
            },
            opensSince: monthViews.map((v) => v.firstViewedAt).sort()[0],
        };
        return jsonResponse(event, response);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

/**
 * Returns every play counter of the given type.
 * @param type The partition key of the counters.
 */
async function fetchCounters<T extends { type: string }>(type: T['type']): Promise<T[]> {
    let lastEvaluatedKey: Record<string, AttributeValue> | undefined = undefined;
    const counters: T[] = [];
    do {
        const response: QueryCommandOutput = await dynamo.send(
            new QueryCommand({
                KeyConditionExpression: `#type = :type`,
                ExpressionAttributeNames: { '#type': 'type' },
                ExpressionAttributeValues: { ':type': { S: type } },
                TableName: LIVE_CLASSES_TABLE,
                ExclusiveStartKey: lastEvaluatedKey,
            }),
        );
        counters.push(...(response.Items ?? []).map((item) => unmarshall(item) as T));
        lastEvaluatedKey = response.LastEvaluatedKey;
    } while (lastEvaluatedKey);
    return counters;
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
 * @param monthViews The monthly play counters of every recording.
 * @param youtubeViews The YouTube view counts by video id, if available.
 */
export function getClassViews(
    classes: LiveClass[],
    siteViews: Pick<RecordingViews, 'id' | 'views'>[],
    monthViews: Pick<RecordingMonthViews, 'id' | 'views' | 'viewers'>[],
    youtubeViews?: Map<string, number>,
): LiveClassViews[] {
    // Two recordings from the same day share an S3 key, so each counter is used once.
    const remaining = new Map(siteViews.map((v) => [v.id, v.views]));
    return classes.map(({ type, id, name, teacher, recordings }) => ({
        type,
        id,
        name,
        teacher,
        ...getOpens(monthViews, recordings),
        recordings: recordings.map(({ date, title, s3Key, url }) => {
            const youtubeId = getYoutubeId(url);
            const onYoutube = youtubeId ? youtubeViews?.get(youtubeId) : 0;
            const onSite = remaining.get(s3Key) ?? 0;
            remaining.delete(s3Key);
            return {
                date,
                title,
                views: onYoutube === undefined ? undefined : onYoutube + onSite,
                viewers: getOpens(monthViews, [{ s3Key }]).viewers,
            };
        }),
    }));
}

/**
 * Returns how often the given recordings were opened on the site each month, and by how
 * many different members.
 * @param monthViews The monthly play counters of every recording.
 * @param recordings The recordings to count.
 */
export function getOpens(
    monthViews: Pick<RecordingMonthViews, 'id' | 'views' | 'viewers'>[],
    recordings: Pick<LiveClass['recordings'][number], 's3Key'>[],
): LiveClassOpens {
    const s3Keys = new Set(recordings.map((r) => r.s3Key));
    const everyone = new Set<string>();
    const months = new Map<string, { views: number; viewers: Set<string> }>();
    for (const { id, views, viewers } of monthViews) {
        const slash = id.indexOf('/');
        if (!s3Keys.has(id.slice(slash + 1))) {
            continue;
        }
        const key = id.slice(0, slash);
        const month = months.get(key) ?? { views: 0, viewers: new Set<string>() };
        months.set(key, month);
        month.views += views;
        viewers?.forEach((viewer) => {
            month.viewers.add(viewer);
            everyone.add(viewer);
        });
    }
    return {
        viewers: everyone.size,
        months: [...months]
            .map(([month, m]) => ({ month, views: m.views, viewers: m.viewers.size }))
            .sort((a, b) => a.month.localeCompare(b.month)),
    };
}
