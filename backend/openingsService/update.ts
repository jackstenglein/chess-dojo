'use strict';

import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import {
    OpeningRepertoireResponse,
    UpdateOpeningRepertoireRequest,
    UpdateOpeningRepertoireSchema,
} from '@jackstenglein/chess-dojo-common/src/openings/api';
import {
    OpeningCallerRole,
    OpeningRepertoireSchema,
} from '@jackstenglein/chess-dojo-common/src/openings/database';
import {
    canSetVisibility,
    exceedsMoveBudget,
    moveCapForUser,
} from '@jackstenglein/chess-dojo-common/src/openings/entitlements';
import { countMovesInPgn } from '@jackstenglein/chess-dojo-common/src/openings/pgnStats';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    parseEvent,
    requireUserInfo,
    success,
} from '../directoryService/api';
import {
    UpdateItemBuilder,
    and,
    attributeExists,
    equal,
} from '../directoryService/database';
import { colorCapFor, loadEntitlementUser, requireEditable, requireOwner } from './access';
import { dynamo, fetchRepertoire, repertoiresTable, sumColorMoveCount } from './database';
import { syncShareDenormName } from './shareIndex';

const updateRequestSchema = UpdateOpeningRepertoireSchema.and(
    OpeningRepertoireSchema.pick({ owner: true, id: true }),
);

/**
 * Updates metadata / PGN / active / visibility / coverage. Owner or Editor.
 * Visibility and budget rules apply to the owner’s entitlements.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        const { username } = requireUserInfo(event);
        const request = parseEvent(event, updateRequestSchema);
        const { owner, id, ...body } = request;
        const response = await updateRepertoire(owner, id, username, body);
        return success(response);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

export async function updateRepertoire(
    owner: string,
    id: string,
    callerUsername: string,
    request: UpdateOpeningRepertoireRequest,
): Promise<OpeningRepertoireResponse> {
    const existing = await fetchRepertoire(owner, id);
    if (!existing) {
        throw new ApiError({
            statusCode: 404,
            publicMessage: 'Repertoire not found',
        });
    }

    const accessRole = requireEditable(existing, callerUsername);
    const ownerUser = await loadEntitlementUser(owner);

    if (request.visibility !== undefined) {
        requireOwner(existing, callerUsername);
        if (!canSetVisibility(request.visibility, ownerUser)) {
            throw new ApiError({
                statusCode: 403,
                publicMessage: 'Private repertoires require a Core subscription',
            });
        }
    }

    let nextMoveCount = existing.moveCount;
    if (request.pgn !== undefined) {
        try {
            nextMoveCount = countMovesInPgn(request.pgn);
        } catch (cause) {
            throw new ApiError({
                statusCode: 400,
                publicMessage: 'Invalid request: PGN could not be parsed',
                cause,
            });
        }

        // Invitee edits do not count against the owner budget.
        if (accessRole === OpeningCallerRole.enum.OWNER) {
            const colorMoveCount = await sumColorMoveCount(owner, existing.color);
            const additional = nextMoveCount - existing.moveCount;
            if (exceedsMoveBudget(colorMoveCount, additional, ownerUser)) {
                throw new ApiError({
                    statusCode: 403,
                    publicMessage: `Free move budget exceeded for ${existing.color} (cap ${moveCapForUser(ownerUser)}). Upgrade to Core for unlimited moves.`,
                });
            }
        }
    }

    const updatedAt = new Date().toISOString();
    const condition = request.expectedUpdatedAt
        ? and(attributeExists('id'), equal('updatedAt', request.expectedUpdatedAt))
        : attributeExists('id');

    const builder = new UpdateItemBuilder()
        .key('owner', owner)
        .key('id', id)
        .set('updatedAt', updatedAt)
        .set('name', request.name)
        .set('active', request.active)
        .set('visibility', request.visibility)
        .set('pgn', request.pgn)
        .set('moveCount', request.pgn !== undefined ? nextMoveCount : undefined)
        .set('coverage', request.coverage)
        .set('coverageSummary', request.coverageSummary)
        .condition(condition)
        .table(repertoiresTable)
        .return('ALL_NEW');

    try {
        const result = await dynamo.send(builder.build());
        const repertoire = OpeningRepertoireSchema.parse(unmarshall(result.Attributes!));

        if (request.name !== undefined && request.name !== existing.name) {
            await syncShareDenormName(repertoire);
        }

        const colorMoveCount = await sumColorMoveCount(owner, repertoire.color);
        return {
            repertoire,
            accessRole,
            moveCount: repertoire.moveCount,
            colorMoveCount,
            colorCap: colorCapFor(ownerUser),
        };
    } catch (err) {
        if (err instanceof ConditionalCheckFailedException) {
            throw new ApiError({
                statusCode: 409,
                publicMessage: 'Repertoire was updated by someone else. Refresh and try again.',
                cause: err,
            });
        }
        throw err;
    }
}
