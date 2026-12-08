'use strict';

import { PutItemCommand } from '@aws-sdk/client-dynamodb';
import { marshall } from '@aws-sdk/util-dynamodb';
import {
    createWhatsNewCardRequestSchema,
    WHATS_NEW_TYPE,
    WhatsNewCard,
} from '@jackstenglein/chess-dojo-common/src/whatsNew/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import { v4 as uuidv4 } from 'uuid';
import {
    errToApiGatewayProxyResultV2,
    parseBody,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { dynamo, requireAdmin, whatsNewTable } from './database';

/** Creates a What's New card. The caller must be an admin. */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        await requireAdmin(requireUserInfo(event).username);
        const request = parseBody(event, createWhatsNewCardRequestSchema);

        const now = new Date().toISOString();
        const card: WhatsNewCard = {
            type: WHATS_NEW_TYPE,
            id: uuidv4(),
            title: request.title,
            description: request.description,
            link: request.link,
            icon: request.icon,
            active: request.active,
            audience: request.audience,
            paidTiers: request.audience === 'paid' ? request.paidTiers : undefined,
            pinned: request.pinned || undefined,
            publishAt: request.publishAt,
            expiresAt: request.expiresAt,
            minCohort: request.minCohort,
            maxCohort: request.maxCohort,
            newMemberDays: request.newMemberDays,
            hideAfterClick: request.hideAfterClick || undefined,
            createdAt: now,
            updatedAt: now,
        };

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
