'use strict';

import { OpeningRepertoireResponse } from '@jackstenglein/chess-dojo-common/src/openings/api';
import { OpeningRepertoireSchema } from '@jackstenglein/chess-dojo-common/src/openings/database';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import * as z from 'zod';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    parsePathParameters,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { colorCapFor, loadEntitlementUser, requireReadable } from './access';
import { fetchRepertoire, sumColorMoveCount } from './database';

const getPathSchema = OpeningRepertoireSchema.pick({ owner: true, id: true });

/**
 * Returns a repertoire when the caller is owner, has access, or it is public.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        const { username } = requireUserInfo(event);
        const { owner, id } = parsePathParameters(event, getPathSchema);
        const response = await getRepertoire(owner, id, username);
        return success(response);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

export async function getRepertoire(
    owner: string,
    id: string,
    callerUsername: string,
): Promise<OpeningRepertoireResponse> {
    const repertoire = await fetchRepertoire(owner, id, { migrate: true });
    if (!repertoire) {
        throw new ApiError({
            statusCode: 404,
            publicMessage: 'Repertoire not found',
        });
    }

    const accessRole = requireReadable(repertoire, callerUsername);
    const ownerUser = await loadEntitlementUser(owner);
    const colorMoveCount = await sumColorMoveCount(owner, repertoire.color);

    return {
        repertoire,
        accessRole,
        moveCount: repertoire.moveCount,
        colorMoveCount,
        colorCap: colorCapFor(ownerUser),
    };
}

/** Path schema export for tests. */
export const GetOpeningPathSchema: z.ZodType<{ owner: string; id: string }> = getPathSchema;
