'use strict';

import { QueryCommand, QueryCommandOutput } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { WHATS_NEW_TYPE, WhatsNewCard } from '@jackstenglein/chess-dojo-common/src/whatsNew/api';
import { ApiError } from '../directoryService/api';
import { dynamo, getUser } from '../directoryService/database';

/** The name of the DynamoDB table containing What's New cards. */
export const whatsNewTable = process.env.stage + '-whats-new';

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
            publicMessage: "You must be an admin to manage What's New cards",
        });
    }
}

/**
 * Fetches every What's New card, newest first. The table is expected to stay small
 * (one card per announcement), so all cards are read and sorted in memory.
 */
export async function listAllCards(): Promise<WhatsNewCard[]> {
    const cards: WhatsNewCard[] = [];
    let startKey: Record<string, any> | undefined = undefined;
    do {
        const output: QueryCommandOutput = await dynamo.send(
            new QueryCommand({
                TableName: whatsNewTable,
                KeyConditionExpression: '#type = :type',
                ExpressionAttributeNames: { '#type': 'type' },
                ExpressionAttributeValues: { ':type': { S: WHATS_NEW_TYPE } },
                ExclusiveStartKey: startKey,
            }),
        );
        cards.push(...((output.Items ?? []).map((i) => unmarshall(i)) as WhatsNewCard[]));
        startKey = output.LastEvaluatedKey;
    } while (startKey);

    return cards.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
