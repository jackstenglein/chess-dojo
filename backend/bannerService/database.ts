'use strict';

import {
    ConditionalCheckFailedException,
    PutItemCommand,
    QueryCommand,
    QueryCommandOutput,
    UpdateItemCommand,
} from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';
import {
    Banner,
    BANNER_EVENT_TYPE_PREFIX,
    BANNER_STATS_TYPE,
    BANNER_TYPE,
    BannerEvent,
    BannerStats,
    bannerStatsField,
    EMPTY_BANNER_STATS,
} from '@jackstenglein/chess-dojo-common/src/banner/api';
import { isSiteContentAdmin } from '@jackstenglein/chess-dojo-common/src/database/user';
import { ApiError } from '../directoryService/api';
import { dynamo, getUser } from '../directoryService/database';

/** The name of the DynamoDB table containing banners. */
export const bannersTable = process.env.stage + '-banners';

export { dynamo };

/**
 * Throws a 403 if the given user is not an admin or junior admin.
 * @param username The username of the caller.
 */
export async function requireAdmin(username: string) {
    const user = await getUser(username);
    if (!isSiteContentAdmin(user)) {
        throw new ApiError({
            statusCode: 403,
            publicMessage: 'You must be an admin to manage banners',
        });
    }
}

/** Reads every item in one partition of the banners table. */
async function queryPartition(type: string): Promise<Record<string, any>[]> {
    const items: Record<string, any>[] = [];
    let startKey: Record<string, any> | undefined = undefined;
    do {
        const output: QueryCommandOutput = await dynamo.send(
            new QueryCommand({
                TableName: bannersTable,
                KeyConditionExpression: '#type = :type',
                ExpressionAttributeNames: { '#type': 'type' },
                ExpressionAttributeValues: { ':type': { S: type } },
                ExclusiveStartKey: startKey,
            }),
        );
        items.push(...(output.Items ?? []).map((i) => unmarshall(i)));
        startKey = output.LastEvaluatedKey;
    } while (startKey);
    return items;
}

/**
 * Fetches every banner, newest start first. The table is expected to stay small (a
 * few banners a month), so all banners are read and sorted in memory.
 */
export async function listAllBanners(): Promise<Banner[]> {
    const banners = (await queryPartition(BANNER_TYPE)) as Banner[];
    return banners.sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt));
}

/** Fetches the view, click and close counts of every banner, by banner id. */
export async function listAllStats(): Promise<Record<string, BannerStats>> {
    const stats: Record<string, BannerStats> = {};
    for (const item of await queryPartition(BANNER_STATS_TYPE)) {
        const counts = { ...EMPTY_BANNER_STATS };
        for (const key of Object.keys(counts) as (keyof BannerStats)[]) {
            counts[key] = Number(item[key] ?? 0);
        }
        stats[item.id as string] = counts;
    }
    return stats;
}

/**
 * Records that a member or visitor saw, clicked or closed banners. Each one counts once
 * per banner and event: the first time is saved under them and bumps the banner's count,
 * later ones change nothing.
 * @param who The member's username, or visitor#<id> for a visitor who is not signed in.
 * @param visitor Whether the counts are a visitor's.
 * @param event What they did.
 * @param bannerIds The banners, all known ones.
 * @returns How many counts went up.
 */
export async function recordBannerEvents(
    who: string,
    visitor: boolean,
    event: BannerEvent,
    bannerIds: string[],
): Promise<number> {
    const now = new Date().toISOString();
    const field = bannerStatsField(event, visitor);
    let counted = 0;
    await Promise.all(
        bannerIds.map(async (bannerId) => {
            try {
                await dynamo.send(
                    new PutItemCommand({
                        TableName: bannersTable,
                        Item: marshall({
                            type: BANNER_EVENT_TYPE_PREFIX + who,
                            id: `${bannerId}#${event}`,
                            createdAt: now,
                        }),
                        ConditionExpression: 'attribute_not_exists(id)',
                    }),
                );
            } catch (err) {
                if (err instanceof ConditionalCheckFailedException) {
                    return;
                }
                throw err;
            }
            await dynamo.send(
                new UpdateItemCommand({
                    TableName: bannersTable,
                    Key: marshall({ type: BANNER_STATS_TYPE, id: bannerId }),
                    UpdateExpression: 'ADD #field :one',
                    ExpressionAttributeNames: { '#field': field },
                    ExpressionAttributeValues: { ':one': { N: '1' } },
                }),
            );
            counted++;
        }),
    );
    return counted;
}
