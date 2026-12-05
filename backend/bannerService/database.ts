'use strict';

import { QueryCommand, QueryCommandOutput } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { Banner, BANNER_TYPE } from '@jackstenglein/chess-dojo-common/src/banner/api';
import { ApiError } from '../directoryService/api';
import { dynamo, getUser } from '../directoryService/database';

/** The name of the DynamoDB table containing banners. */
export const bannersTable = process.env.stage + '-banners';

export { dynamo };

/**
 * Throws a 403 if the given user is not an admin.
 * @param username The username of the caller.
 */
export async function requireAdmin(username: string) {
    const user = await getUser(username);
    if (!user.isAdmin) {
        throw new ApiError({
            statusCode: 403,
            publicMessage: 'You must be an admin to manage banners',
        });
    }
}

/**
 * Fetches every banner, newest start first. The table is expected to stay small (a
 * few banners a month), so all banners are read and sorted in memory.
 */
export async function listAllBanners(): Promise<Banner[]> {
    const banners: Banner[] = [];
    let startKey: Record<string, any> | undefined = undefined;
    do {
        const output: QueryCommandOutput = await dynamo.send(
            new QueryCommand({
                TableName: bannersTable,
                KeyConditionExpression: '#type = :type',
                ExpressionAttributeNames: { '#type': 'type' },
                ExpressionAttributeValues: { ':type': { S: BANNER_TYPE } },
                ExclusiveStartKey: startKey,
            }),
        );
        banners.push(...((output.Items ?? []).map((i) => unmarshall(i)) as Banner[]));
        startKey = output.LastEvaluatedKey;
    } while (startKey);

    return banners.sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt));
}
