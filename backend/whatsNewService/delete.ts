'use strict';

import { DeleteItemCommand } from '@aws-sdk/client-dynamodb';
import { marshall } from '@aws-sdk/util-dynamodb';
import {
    deleteWhatsNewCardRequestSchema,
    WHATS_NEW_STATS_TYPE,
    WHATS_NEW_TYPE,
} from '@jackstenglein/chess-dojo-common/src/whatsNew/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    errToApiGatewayProxyResultV2,
    parsePathParameters,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { dynamo, requireAdmin, whatsNewTable } from './database';

/** Deletes a What's New card. The caller must be an admin. */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        await requireAdmin(requireUserInfo(event).username);
        const { id } = parsePathParameters(event, deleteWhatsNewCardRequestSchema);

        await dynamo.send(
            new DeleteItemCommand({
                TableName: whatsNewTable,
                Key: marshall({ type: WHATS_NEW_TYPE, id }),
            }),
        );
        await dynamo.send(
            new DeleteItemCommand({
                TableName: whatsNewTable,
                Key: marshall({ type: WHATS_NEW_STATS_TYPE, id }),
            }),
        );
        return success({ id });
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
