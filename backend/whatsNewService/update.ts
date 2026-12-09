'use strict';

import { GetItemCommand, PutItemCommand } from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';
import { dojoCohorts } from '@jackstenglein/chess-dojo-common/src/database/cohort';
import {
    updateWhatsNewCardRequestSchema,
    WHATS_NEW_CLEARABLE_FIELDS,
    WHATS_NEW_TYPE,
    WhatsNewCard,
} from '@jackstenglein/chess-dojo-common/src/whatsNew/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    parseEvent,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { dynamo, requireAdmin, whatsNewTable } from './database';

/** Updates a What's New card. The caller must be an admin. */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        await requireAdmin(requireUserInfo(event).username);
        const { id, ...fields } = parseEvent(event, updateWhatsNewCardRequestSchema);

        const output = await dynamo.send(
            new GetItemCommand({
                TableName: whatsNewTable,
                Key: marshall({ type: WHATS_NEW_TYPE, id }),
            }),
        );
        if (!output.Item) {
            throw new ApiError({ statusCode: 404, publicMessage: `Card not found: ${id}` });
        }

        const existing = unmarshall(output.Item) as WhatsNewCard;
        const definedFields = Object.fromEntries(
            Object.entries(fields).filter(([, v]) => v !== undefined),
        );
        const card = {
            ...existing,
            ...definedFields,
            updatedAt: new Date().toISOString(),
        } as WhatsNewCard & Record<(typeof WHATS_NEW_CLEARABLE_FIELDS)[number], unknown>;
        for (const key of WHATS_NEW_CLEARABLE_FIELDS) {
            if (card[key] === null) {
                delete card[key];
            }
        }
        if (card.audience !== 'paid') {
            delete card.paidTiers;
        }
        if (card.publishAt && card.expiresAt && card.expiresAt <= card.publishAt) {
            throw new ApiError({
                statusCode: 400,
                publicMessage: 'The card must expire after it goes live',
            });
        }
        if (
            card.minCohort &&
            card.maxCohort &&
            dojoCohorts.indexOf(card.maxCohort) < dojoCohorts.indexOf(card.minCohort)
        ) {
            throw new ApiError({
                statusCode: 400,
                publicMessage: 'The highest cohort must not be below the lowest',
            });
        }
        if (!card.pinned) {
            delete card.pinned;
        }
        if (!card.hideAfterClick) {
            delete card.hideAfterClick;
        }

        await dynamo.send(
            new PutItemCommand({
                TableName: whatsNewTable,
                Item: marshall(card, { removeUndefinedValues: true }),
            }),
        );
        return success(card);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
