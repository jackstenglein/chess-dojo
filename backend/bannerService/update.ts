'use strict';

import { GetItemCommand, PutItemCommand } from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';
import {
    Banner,
    BANNER_TYPE,
    updateBannerRequestSchema,
} from '@jackstenglein/chess-dojo-common/src/banner/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    parseEvent,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { bannersTable, dynamo, requireAdmin } from './database';

/** Replaces a banner's fields. The caller must be an admin. */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        const { username } = requireUserInfo(event);
        await requireAdmin(username);
        const { id, ...fields } = parseEvent(event, updateBannerRequestSchema);

        const output = await dynamo.send(
            new GetItemCommand({
                TableName: bannersTable,
                Key: marshall({ type: BANNER_TYPE, id }),
            }),
        );
        if (!output.Item) {
            throw new ApiError({ statusCode: 404, publicMessage: `Banner not found: ${id}` });
        }

        const existing = unmarshall(output.Item) as Banner;
        const banner: Banner = {
            ...fields,
            type: BANNER_TYPE,
            id,
            createdAt: existing.createdAt,
            updatedAt: new Date().toISOString(),
            updatedBy: username,
        };
        await dynamo.send(new PutItemCommand({ TableName: bannersTable, Item: marshall(banner) }));
        return success(banner);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
