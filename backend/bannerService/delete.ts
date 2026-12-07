'use strict';

import { DeleteItemCommand } from '@aws-sdk/client-dynamodb';
import { marshall } from '@aws-sdk/util-dynamodb';
import {
    BANNER_STATS_TYPE,
    BANNER_TYPE,
    deleteBannerRequestSchema,
} from '@jackstenglein/chess-dojo-common/src/banner/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    errToApiGatewayProxyResultV2,
    parsePathParameters,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { bannersTable, dynamo, requireAdmin } from './database';

/** Deletes a banner. The caller must be an admin. */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        await requireAdmin(requireUserInfo(event).username);
        const { id } = parsePathParameters(event, deleteBannerRequestSchema);

        await dynamo.send(
            new DeleteItemCommand({
                TableName: bannersTable,
                Key: marshall({ type: BANNER_TYPE, id }),
            }),
        );
        await dynamo.send(
            new DeleteItemCommand({
                TableName: bannersTable,
                Key: marshall({ type: BANNER_STATS_TYPE, id }),
            }),
        );
        return success({ id });
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
