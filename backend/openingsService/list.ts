'use strict';

import { OpeningRepertoireListResponse } from '@jackstenglein/chess-dojo-common/src/openings/api';
import { OpeningColor } from '@jackstenglein/chess-dojo-common/src/openings/database';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import * as z from 'zod';
import {
    errToApiGatewayProxyResultV2,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { listOwnedRepertoires, toSummary } from './database';

const listQuerySchema = z.object({
    color: z.enum(OpeningColor).optional(),
});

/**
 * Lists the caller's owned repertoires, optionally filtered by `?color=`.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        const { username } = requireUserInfo(event);
        const query = listQuerySchema.parse(event.queryStringParameters ?? {});
        const repertoires = await listOwnedRepertoires(username, query.color);
        const response: OpeningRepertoireListResponse = {
            repertoires: repertoires.map(toSummary),
        };
        return success(response);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
