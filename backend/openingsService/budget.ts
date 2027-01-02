'use strict';

import { OpeningBudgetResponse } from '@jackstenglein/chess-dojo-common/src/openings/api';
import { OpeningRepertoireSchema } from '@jackstenglein/chess-dojo-common/src/openings/database';
import { remainingMoves } from '@jackstenglein/chess-dojo-common/src/openings/entitlements';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    parsePathParameters,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { colorCapFor, loadEntitlementUser, requireOwner } from './access';
import { fetchRepertoireMetadata, sumColorMoveCount, toApiRepertoire } from './database';

const budgetPathSchema = OpeningRepertoireSchema.pick({ owner: true, id: true });

/**
 * Returns the owner's move budget for the repertoire's color.
 * Core+ returns `colorCap: null` / unlimited remaining.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        const { username } = requireUserInfo(event);
        const { owner, id } = parsePathParameters(event, budgetPathSchema);

        const stored = await fetchRepertoireMetadata(owner, id);
        if (!stored) {
            throw new ApiError({
                statusCode: 404,
                publicMessage: 'Repertoire not found',
            });
        }
        const repertoire = toApiRepertoire(stored, stored.pgn ?? '');
        requireOwner(repertoire, username);

        const user = await loadEntitlementUser(owner);
        const colorMoveCount = await sumColorMoveCount(owner, repertoire.color);
        const response: OpeningBudgetResponse = {
            color: repertoire.color,
            colorMoveCount,
            colorCap: colorCapFor(user),
            remaining: remainingMoves(colorMoveCount, user),
        };
        return success(response);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
