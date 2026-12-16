'use strict';

import { GetItemCommand } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { Chess, CommentType } from '@jackstenglein/chess';
import {
    FromGameRequest,
    FromGameSchema,
    OpeningRepertoireResponse,
} from '@jackstenglein/chess-dojo-common/src/openings/api';
import { siblingMoves } from '@jackstenglein/chess-dojo-common/src/openings/pgnStats';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    parseBody,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { requireEditable } from './access';
import { dynamo, fetchRepertoire } from './database';
import { updateRepertoire } from './update';

const gamesTable = `${process.env.stage}-games`;

/**
 * Adds game moves through the clicked ply into a chosen repertoire,
 * with an auto game-link comment. Re-validates previewSans against the game PGN.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        console.log('Event: %j', event);
        const { username } = requireUserInfo(event);
        const request = parseBody(event, FromGameSchema);
        const response = await fromGame(username, request);
        return success(response);
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

async function fromGame(
    callerUsername: string,
    request: FromGameRequest,
): Promise<OpeningRepertoireResponse> {
    const existing = await fetchRepertoire(request.targetOwner, request.targetId);
    if (!existing) {
        throw new ApiError({ statusCode: 404, publicMessage: 'Repertoire not found' });
    }
    requireEditable(existing, callerUsername);

    if (existing.color !== request.color) {
        throw new ApiError({
            statusCode: 400,
            publicMessage: `Repertoire color is ${existing.color}; request color is ${request.color}`,
        });
    }

    const gamePgn = await loadGamePgn(request);
    let gameSans: string[];
    try {
        const gameChess = new Chess({ pgn: gamePgn });
        gameSans = gameChess
            .history()
            .slice(0, request.throughPly)
            .map((move) => move.san);
    } catch (cause) {
        throw new ApiError({
            statusCode: 400,
            publicMessage: 'Invalid request: game PGN could not be parsed',
            cause,
        });
    }

    if (gameSans.length !== request.previewSans.length) {
        throw new ApiError({
            statusCode: 400,
            publicMessage: 'previewSans length does not match throughPly',
        });
    }
    for (let i = 0; i < gameSans.length; i++) {
        if (gameSans[i] !== request.previewSans[i]) {
            throw new ApiError({
                statusCode: 400,
                publicMessage: `previewSans mismatch at ply ${i + 1}`,
            });
        }
    }

    const linkComment = gameLinkComment(request);
    const pgnToWrite = mergeSansIntoTree(existing.pgn, gameSans, linkComment);

    return updateRepertoire(request.targetOwner, request.targetId, callerUsername, {
        pgn: pgnToWrite,
    });
}

async function loadGamePgn(request: FromGameRequest): Promise<string> {
    if ('externalUrl' in request.game) {
        throw new ApiError({
            statusCode: 400,
            publicMessage: 'externalUrl from-game is not supported in MVP; use a Dojo game',
        });
    }
    const { cohort, id } = request.game;
    const output = await dynamo.send(
        new GetItemCommand({
            TableName: gamesTable,
            Key: {
                cohort: { S: cohort },
                id: { S: id },
            },
        }),
    );
    if (!output.Item) {
        throw new ApiError({ statusCode: 404, publicMessage: 'Game not found' });
    }
    const game = unmarshall(output.Item) as { pgn?: string };
    if (!game.pgn) {
        throw new ApiError({ statusCode: 400, publicMessage: 'Game has no PGN' });
    }
    return game.pgn;
}

function gameLinkComment(request: FromGameRequest): string {
    if ('externalUrl' in request.game) {
        return request.game.externalUrl;
    }
    return `Dojo game: /games/${request.game.cohort}/${request.game.id}`;
}

/**
 * Walks the existing repertoire from the root; follows matching sibling SANs,
 * otherwise adds a new move/variation. Attaches the game-link comment on the last ply.
 */
function mergeSansIntoTree(existingPgn: string, sans: string[], comment: string): string {
    const chess = existingPgn.trim() ? new Chess({ pgn: existingPgn.trim() }) : new Chess();
    chess.seek(null);
    let parent = null as ReturnType<Chess['currentMove']>;

    for (let i = 0; i < sans.length; i++) {
        const san = sans[i];
        const siblings = siblingMoves(chess, parent);
        const match = siblings.find((m) => m.san === san);
        if (match) {
            chess.seek(match);
            parent = match;
        } else {
            const moved = chess.move(san);
            if (!moved) {
                throw new ApiError({
                    statusCode: 400,
                    publicMessage: `Unable to add move ${san} at ply ${i + 1}`,
                });
            }
            parent = moved;
        }
        if (i === sans.length - 1 && parent) {
            chess.setComment(comment, CommentType.After, parent);
        }
    }

    return chess.renderPgn();
}
