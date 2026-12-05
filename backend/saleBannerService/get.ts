'use strict';

import { GetItemCommand } from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';
import {
    GetSaleBannerResponse,
    SaleBanner,
} from '@jackstenglein/chess-dojo-common/src/saleBanner/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import { errToApiGatewayProxyResultV2, success } from '../directoryService/api';
import { dynamo } from '../directoryService/database';
import { SALE_BANNER_ID, saleBannerTable } from './database';

/**
 * Returns the sale banner as saved, or null if none was ever saved. The frontend
 * decides who sees it, so admins get the same answer as members.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        const output = await dynamo.send(
            new GetItemCommand({
                TableName: saleBannerTable,
                Key: marshall({ id: SALE_BANNER_ID }),
            }),
        );
        const response: GetSaleBannerResponse = {
            banner: output.Item ? (stripKey(unmarshall(output.Item)) as SaleBanner) : null,
        };
        return success(response);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

/** Removes the table key from a stored record. */
function stripKey(item: Record<string, unknown>) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { id, ...banner } = item;
    return banner;
}
