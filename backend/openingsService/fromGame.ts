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
    const existing = await fetchRepertoire(request.targetOwner, request.targetId, {
        migrate: true,
    });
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

    const loaded = await loadGame(request);
    let gameSans: string[];
    let gameChess: Chess;
    try {
        gameChess = new Chess({ pgn: loaded.pgn });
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

    const linkComment = gameLinkComment(request, {
        white: loaded.headers?.White ?? gameChess.header().getRawValue('White'),
        black: loaded.headers?.Black ?? gameChess.header().getRawValue('Black'),
    });
    const pgnToWrite = mergeSansIntoTree(existing.pgn, gameSans, linkComment);

    return updateRepertoire(request.targetOwner, request.targetId, callerUsername, {
        pgn: pgnToWrite,
    });
}

interface LoadedGame {
    pgn: string;
    headers?: Record<string, string>;
}

async function loadGame(request: FromGameRequest): Promise<LoadedGame> {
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
    const game = unmarshall(output.Item) as {
        pgn?: string;
        headers?: Record<string, string>;
    };
    if (!game.pgn) {
        throw new ApiError({ statusCode: 400, publicMessage: 'Game has no PGN' });
    }
    return { pgn: game.pgn, headers: game.headers };
}

/**
 * Markdown citation for a Dojo game, e.g.
 * `[Alice - Bob](https://www.chessdojo.club/games/1800-1900/abc)`.
 * Path shape matches the prior `/games/{cohort}/{id}` comment; host comes from
 * `frontendHost` (same pattern as PGN merge citations).
 */
export function buildFromGameCitationComment(options: {
    white?: string;
    black?: string;
    cohort: string;
    id: string;
    host?: string;
}): string {
    const escape = (text: string) => text.replace(/[\\[\]]/g, '\\$&');
    const white = escape(options.white?.trim() || 'NN');
    const black = escape(options.black?.trim() || 'NN');
    const host = (options.host ?? process.env.frontendHost ?? 'https://www.chessdojo.club').replace(
        /\/$/,
        '',
    );
    return `[${white} - ${black}](${host}/games/${options.cohort}/${options.id})`;
}

function gameLinkComment(
    request: FromGameRequest,
    players: { white?: string; black?: string },
): string {
    if ('externalUrl' in request.game) {
        return request.game.externalUrl;
    }
    return buildFromGameCitationComment({
        white: players.white,
        black: players.black,
        cohort: request.game.cohort,
        id: request.game.id,
    });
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
