'use strict';

import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import { success } from '../directoryService/api';

/**
 * Empty health handler for the openings service scaffold.
 * Confirms the Lambda + HTTP route are wired before CRUD lands.
 */
export const handler: APIGatewayProxyHandlerV2 = async () => {
    return success({ ok: true, service: 'chess-dojo-openings' });
};
