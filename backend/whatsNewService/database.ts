'use strict';

import { QueryCommand, QueryCommandOutput } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { isSiteContentAdmin } from '@jackstenglein/chess-dojo-common/src/database/user';
import {
    sortWhatsNewCards,
    WHATS_NEW_EVENT_TYPE_PREFIX,
    WHATS_NEW_STATS_TYPE,
    WHATS_NEW_TYPE,
    WhatsNewCard,
    WhatsNewCardStats,
    WhatsNewEvent,
} from '@jackstenglein/chess-dojo-common/src/whatsNew/api';
import { ApiError } from '../directoryService/api';
import { dynamo, getUser } from '../directoryService/database';

/** The name of the DynamoDB table containing What's New cards. */
export const whatsNewTable = process.env.stage + '-whats-new';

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
            publicMessage: "You must be an admin to manage What's New cards",
        });
    }
}

/** Reads every item in one partition of the What's New table. */
async function queryPartition(type: string): Promise<Record<string, any>[]> {
    const items: Record<string, any>[] = [];
    let startKey: Record<string, any> | undefined = undefined;
    do {
        const output: QueryCommandOutput = await dynamo.send(
            new QueryCommand({
                TableName: whatsNewTable,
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
 * Fetches every What's New card, pinned first and then newest first. The table is expected
 * to stay small (one card per announcement), so all cards are read and sorted in memory.
 */
export async function listAllCards(): Promise<WhatsNewCard[]> {
    return sortWhatsNewCards((await queryPartition(WHATS_NEW_TYPE)) as WhatsNewCard[]);
}

/** Fetches the view and click counts of every card, by card id. */
export async function listAllStats(): Promise<Record<string, WhatsNewCardStats>> {
    const stats: Record<string, WhatsNewCardStats> = {};
    for (const item of await queryPartition(WHATS_NEW_STATS_TYPE)) {
        stats[item.id as string] = {
            views: Number(item.views ?? 0),
            clicks: Number(item.clicks ?? 0),
        };
    }
    return stats;
}

/** The sort key of a member's view or click of a card. */
export function eventId(cardId: string, event: WhatsNewEvent): string {
    return `${cardId}#${event}`;
}

/** The partition key holding a member's views and clicks. */
export function eventType(username: string): string {
    return WHATS_NEW_EVENT_TYPE_PREFIX + username;
}

/** Fetches the ids of the cards the member has viewed and clicked. */
export async function listViewerEvents(
    username: string,
): Promise<Record<WhatsNewEvent, Set<string>>> {
    const events: Record<WhatsNewEvent, Set<string>> = { view: new Set(), click: new Set() };
    for (const item of await queryPartition(eventType(username))) {
        const id = item.id as string;
        const sep = id.lastIndexOf('#');
        const event = id.slice(sep + 1);
        if (event === 'view' || event === 'click') {
            events[event].add(id.slice(0, sep));
        }
    }
    return events;
}
