'use strict';

import { PutItemCommand } from '@aws-sdk/client-dynamodb';
import { marshall } from '@aws-sdk/util-dynamodb';
import {
    Banner,
    BANNER_TYPE,
    createBannerRequestSchema,
} from '@jackstenglein/chess-dojo-common/src/banner/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import { v4 as uuidv4 } from 'uuid';
import {
    errToApiGatewayProxyResultV2,
    parseBody,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { bannersTable, dynamo, requireAdmin } from './database';

/** Creates a banner. The caller must be an admin. */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        const { username } = requireUserInfo(event);
        await requireAdmin(username);
        const fields = parseBody(event, createBannerRequestSchema);

        const now = new Date().toISOString();
        const banner: Banner = {
            ...fields,
            type: BANNER_TYPE,
            id: uuidv4(),
            createdAt: now,
            updatedAt: now,
            updatedBy: username,
        };
        await dynamo.send(new PutItemCommand({ TableName: bannersTable, Item: marshall(banner) }));
        return success(banner);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
