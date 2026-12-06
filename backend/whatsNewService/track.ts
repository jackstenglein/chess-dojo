'use strict';

import {
    ConditionalCheckFailedException,
    PutItemCommand,
    UpdateItemCommand,
} from '@aws-sdk/client-dynamodb';
import { marshall } from '@aws-sdk/util-dynamodb';
import {
    trackWhatsNewRequestSchema,
    WHATS_NEW_STATS_TYPE,
} from '@jackstenglein/chess-dojo-common/src/whatsNew/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    errToApiGatewayProxyResultV2,
    parseBody,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { dynamo, eventId, eventType, listAllCards, whatsNewTable } from './database';

/**
 * Records that the caller viewed or clicked What's New cards. Each member counts once per
 * card and event: the first time is saved under the member and bumps the card's count,
 * later ones change nothing. Ids of unknown cards are ignored.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        const { username } = requireUserInfo(event);
        const request = parseBody(event, trackWhatsNewRequestSchema);

        const known = new Set((await listAllCards()).map((c) => c.id));
        const cardIds = [...new Set(request.cardIds)].filter((id) => known.has(id));
        const now = new Date().toISOString();
        const field = request.event === 'view' ? 'views' : 'clicks';

        let counted = 0;
        await Promise.all(
            cardIds.map(async (cardId) => {
                try {
                    await dynamo.send(
                        new PutItemCommand({
                            TableName: whatsNewTable,
                            Item: marshall({
                                type: eventType(username),
                                id: eventId(cardId, request.event),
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
                        TableName: whatsNewTable,
                        Key: marshall({ type: WHATS_NEW_STATS_TYPE, id: cardId }),
                        UpdateExpression: 'ADD #field :one',
                        ExpressionAttributeNames: { '#field': field },
                        ExpressionAttributeValues: { ':one': { N: '1' } },
                    }),
                );
                counted++;
            }),
        );
        return success({ counted });
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
