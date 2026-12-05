'use strict';

import { PutItemCommand } from '@aws-sdk/client-dynamodb';
import { marshall } from '@aws-sdk/util-dynamodb';
import {
    SaleBanner,
    setSaleBannerRequestSchema,
} from '@jackstenglein/chess-dojo-common/src/saleBanner/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    parseBody,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { dynamo, getUser } from '../directoryService/database';
import { SALE_BANNER_ID, saleBannerTable } from './database';

/** Saves the sale banner. The caller must be an admin. */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        const { username } = requireUserInfo(event);
        const user = await getUser(username);
        if (!user.isAdmin) {
            throw new ApiError({
                statusCode: 403,
                publicMessage: 'You must be an admin to edit the sale banner',
            });
        }

        const fields = parseBody(event, setSaleBannerRequestSchema);
        const banner: SaleBanner = {
            ...fields,
            updatedAt: new Date().toISOString(),
            updatedBy: username,
        };
        await dynamo.send(
            new PutItemCommand({
                TableName: saleBannerTable,
                Item: marshall({ id: SALE_BANNER_ID, ...banner }),
            }),
        );
        return success(banner);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
