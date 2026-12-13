'use strict';

import { PutItemCommand } from '@aws-sdk/client-dynamodb';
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
import { dynamo, repertoiresTable, sumColorMoveCount } from './database';

/**
 * Creates a repertoire owned by the caller.
 * Enforces free visibility (public only) and free 150/color move budget.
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
    const visibility = request.visibility ?? OpeningVisibility.public;

    if (!canSetVisibility(visibility, user)) {
        throw new ApiError({
            statusCode: 403,
            publicMessage: 'Private repertoires require a Core subscription',
        });
    }

    let moveCount: number;
    try {
        moveCount = countMovesInPgn(request.pgn);
    } catch (cause) {
        throw new ApiError({
            statusCode: 400,
            publicMessage: 'Invalid request: PGN could not be parsed',
            cause,
        });
    }

    const colorMoveCount = await sumColorMoveCount(username, request.color);
    if (exceedsMoveBudget(colorMoveCount, moveCount, user)) {
        throw new ApiError({
            statusCode: 403,
            publicMessage: `Free move budget exceeded for ${request.color} (cap ${moveCapForUser(user)}). Upgrade to Core for unlimited moves.`,
        });
    }

    const now = new Date().toISOString();
    const repertoire: OpeningRepertoire = {
        owner: username,
        id: uuidv4(),
        name: request.name,
        color: request.color,
        active: request.active ?? true,
        visibility,
        pgn: request.pgn ?? '',
        moveCount,
        ownerColor: ownerColorKey(username, request.color),
        createdAt: now,
        updatedAt: now,
        schemaVersion: 1,
    };

    await dynamo.send(
        new PutItemCommand({
            TableName: repertoiresTable,
            Item: marshall(repertoire, { removeUndefinedValues: true }),
        }),
    );

    const newColorMoveCount = colorMoveCount + moveCount;
    return {
        repertoire,
        accessRole: 'OWNER',
        moveCount,
        colorMoveCount: newColorMoveCount,
        colorCap: colorCapFor(user),
    };
}
