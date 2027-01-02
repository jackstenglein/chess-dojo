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
import { UpdateItemBuilder, and, attributeExists, equal } from '../directoryService/database';
import { colorCapFor, loadEntitlementUser, requireEditable, requireOwner } from './access';
import {
    dynamo,
    fetchRepertoire,
    parseStoredRepertoire,
    repertoiresTable,
    sumColorMoveCount,
    toApiRepertoire,
} from './database';
import { writeRepertoirePgn } from './pgnStorage';
import { syncShareDenormName } from './shareIndex';

const updateRequestSchema = UpdateOpeningRepertoireSchema.and(
    OpeningRepertoireSchema.pick({ owner: true, id: true }),
);

/**
 * Updates metadata / PGN / active / visibility. Owner or Editor.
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
    const existing = await fetchRepertoire(owner, id, { migrate: true });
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
                statusCode: 400,
                publicMessage: 'Invalid request: visibility must be public or private',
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

    const nextPgn = request.pgn !== undefined ? request.pgn : existing.pgn;
    // Always persist the tree to S3 before dropping a legacy Dynamo `pgn`.
    await writeRepertoirePgn(owner, id, nextPgn);

    const builder = new UpdateItemBuilder()
        .key('owner', owner)
        .key('id', id)
        .set('updatedAt', updatedAt)
        .set('name', request.name)
        .set('active', request.active)
        .set('visibility', request.visibility)
        .set('pgnInS3', true)
        .set('moveCount', request.pgn !== undefined ? nextMoveCount : undefined)
        .set('coverage', request.coverage)
        .set('coverageSummary', request.coverageSummary)
        .remove('pgn')
        .condition(condition)
        .table(repertoiresTable)
        .return('ALL_NEW');

    try {
        const result = await dynamo.send(builder.build());
        const stored = parseStoredRepertoire(unmarshall(result.Attributes!));
        const repertoire = toApiRepertoire(stored, nextPgn);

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
        if (request.pgn !== undefined) {
            await writeRepertoirePgn(owner, id, existing.pgn).catch((restoreErr) => {
                console.error('Failed to restore repertoire PGN after update error', restoreErr);
            });
        }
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
