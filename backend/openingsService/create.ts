'use strict';

import { DeleteItemCommand, PutItemCommand } from '@aws-sdk/client-dynamodb';
import { marshall } from '@aws-sdk/util-dynamodb';
import {
    CreateOpeningRepertoireRequest,
    CreateOpeningRepertoireSchema,
    OpeningRepertoireResponse,
} from '@jackstenglein/chess-dojo-common/src/openings/api';
import {
    OpeningRepertoire,
    OpeningVisibility,
    ownerColorKey,
} from '@jackstenglein/chess-dojo-common/src/openings/database';
import {
    canSetVisibility,
    exceedsMoveBudget,
    moveCapForUser,
} from '@jackstenglein/chess-dojo-common/src/openings/entitlements';
import { countMovesInPgn } from '@jackstenglein/chess-dojo-common/src/openings/pgnStats';
import { getOpeningSuggestion } from '@jackstenglein/chess-dojo-common/src/openings/suggestions';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import { v4 as uuidv4 } from 'uuid';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    parseBody,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { colorCapFor, loadEntitlementUser } from './access';
import { dynamo, listOwnedRepertoires, repertoiresTable, sumColorMoveCount } from './database';
import { deleteRepertoirePgn, writeRepertoirePgn } from './pgnStorage';

/**
 * Creates a repertoire owned by the caller.
 * Defaults to private visibility and enforces the free 150/color move budget.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        const { username } = requireUserInfo(event);
        const request = parseBody(event, CreateOpeningRepertoireSchema);
        const response = await createRepertoire(username, request);
        return success(response);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

async function createRepertoire(
    username: string,
    request: CreateOpeningRepertoireRequest,
): Promise<OpeningRepertoireResponse> {
    const user = await loadEntitlementUser(username);

    const trainingPlan = request.trainingPlan;
    const suggestion = trainingPlan ? getOpeningSuggestion(trainingPlan.task) : undefined;
    if (trainingPlan && suggestion) {
        const existing = await listOwnedRepertoires(username);
        if (existing.some((r) => r.trainingPlan?.task === trainingPlan.task)) {
            throw new ApiError({
                statusCode: 409,
                publicMessage: `You already have a repertoire for “${suggestion.name}”`,
            });
        }
        if (request.color !== suggestion.color) {
            throw new ApiError({
                statusCode: 400,
                publicMessage: `Invalid request: “${suggestion.name}” must be a ${suggestion.color} repertoire`,
            });
        }
    }

    const color = suggestion?.color ?? request.color;
    const pgn = suggestion ? suggestion.pgn : (request.pgn ?? '');
    const visibility = request.visibility ?? OpeningVisibility.private;

    if (!canSetVisibility(visibility, user)) {
        throw new ApiError({
            statusCode: 400,
            publicMessage: 'Invalid request: visibility must be public or private',
        });
    }

    let moveCount: number;
    try {
        moveCount = countMovesInPgn(pgn);
    } catch (cause) {
        throw new ApiError({
            statusCode: 400,
            publicMessage: 'Invalid request: PGN could not be parsed',
            cause,
        });
    }

    const colorMoveCount = await sumColorMoveCount(username, color);
    if (exceedsMoveBudget(colorMoveCount, moveCount, user)) {
        throw new ApiError({
            statusCode: 403,
            publicMessage: `Free move budget exceeded for ${color} (cap ${moveCapForUser(user)}). Upgrade to Core for unlimited moves.`,
        });
    }

    const now = new Date().toISOString();
    const repertoire: OpeningRepertoire = {
        owner: username,
        id: uuidv4(),
        name: request.name,
        color,
        active: request.active ?? true,
        visibility,
        pgn,
        moveCount,
        ownerColor: ownerColorKey(username, color),
        trainingPlan,
        createdAt: now,
        updatedAt: now,
        schemaVersion: 1,
    };

    const { pgn: _pgn, ...metadata } = repertoire;
    await dynamo.send(
        new PutItemCommand({
            TableName: repertoiresTable,
            Item: marshall({ ...metadata, pgnInS3: true }, { removeUndefinedValues: true }),
        }),
    );
    try {
        await writeRepertoirePgn(repertoire.owner, repertoire.id, pgn);
    } catch (cause) {
        await dynamo.send(
            new DeleteItemCommand({
                TableName: repertoiresTable,
                Key: {
                    owner: { S: repertoire.owner },
                    id: { S: repertoire.id },
                },
            }),
        );
        await deleteRepertoirePgn(repertoire.owner, repertoire.id).catch(() => undefined);
        throw cause;
    }

    const newColorMoveCount = colorMoveCount + moveCount;
    return {
        repertoire,
        accessRole: 'OWNER',
        moveCount,
        colorMoveCount: newColorMoveCount,
        colorCap: colorCapFor(user),
    };
}
