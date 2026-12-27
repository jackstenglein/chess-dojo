'use strict';

import { OpeningRepertoireListResponse } from '@jackstenglein/chess-dojo-common/src/openings/api';
import { OpeningVisibility } from '@jackstenglein/chess-dojo-common/src/openings/database';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import * as z from 'zod';
import {
    errToApiGatewayProxyResultV2,
    parsePathParameters,
    success,
} from '../directoryService/api';
import { listOwnedRepertoires, toSummary } from './database';

const listPublicPathSchema = z.object({
    owner: z.string().min(1),
});

/**
 * Lists an owner's public repertoires for profile pages.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        const { owner } = parsePathParameters(event, listPublicPathSchema);
        const repertoires = await listOwnedRepertoires(owner);
        const response: OpeningRepertoireListResponse = {
            repertoires: repertoires
                .filter((r) => r.visibility === OpeningVisibility.public)
                .map(toSummary),
        };
        return success(response);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
