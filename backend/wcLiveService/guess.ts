import { Chess, type Square } from '@jackstenglein/chess';
import { WcGuessRequestSchema } from '@jackstenglein/chess-dojo-common/src/wcLive/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    parseBody,
    requireUserInfo,
} from '../directoryService/api';
import { displayNameFor, getPlayed, ok, putGuess } from './database';
import { getRoundState, RoundState } from './lichess';

/**
 * Saves a guess for the next move of a game, or for the move after it. The
 * guess can change as often as the user likes until Lichess shows the move as
 * played. Guesses for move 1 are open until the game starts.
 *
 * A guess for the move after the next one says which move it follows (after).
 * It is saved with that condition and only counts if that move is played: a
 * conditional premove. The page sends after for the next move too, so a guess
 * made the moment a move comes in is accepted while this server's copy of the
 * game is still a move behind.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const { username } = requireUserInfo(event);
        const request = parseBody(event, WcGuessRequestSchema);

        const state = await getRoundState(request.roundId);
        const condition = checkGuess(state, request.ply, request.uci, request.after);

        // Another server may have seen the move already, even if this one's
        // copy of the game is a second or two old.
        const played = await getPlayed(request.roundId);
        if (seenElsewhere(played[request.ply], Date.now())) {
            throw new ApiError({
                statusCode: 409,
                publicMessage: 'That move has already been played',
            });
        }

        const displayName = await displayNameFor(username);
        await putGuess(
            request.roundId,
            username,
            displayName,
            request.ply,
            request.uci,
            new Date().toISOString(),
            condition,
        );
        return ok({ roundId: request.roundId, ply: request.ply, uci: request.uci });
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};

/**
 * How long a move another server saw, but Lichess no longer shows, still
 * blocks guesses for it. Each server reads Lichess every 2 seconds, so a real
 * move shows up everywhere well within this.
 */
export const PLAYED_ELSEWHERE_MS = 30_000;

/**
 * Whether another server saw the move recently enough that it still blocks a
 * guess. Lichess sometimes shows a move for a moment and then takes it back.
 * The server that saw it keeps its mark, so an older mark for a move Lichess
 * doesn't show is a taken-back move and must not stop the guessing.
 */
export function seenElsewhere(seenAt: string | undefined, now: number): boolean {
    if (!seenAt) {
        return false;
    }
    const at = Date.parse(seenAt);
    return Number.isNaN(at) || now - at < PLAYED_ELSEWHERE_MS;
}

/** Whether uci is a legal move in the position. */
function isLegal(fen: string, uci: string): boolean {
    try {
        const chess = new Chess({ fen });
        return chess.moves({ disableNullMoves: true }).some((m) => {
            const move = m as { from: string; to: string; promotion?: string };
            return `${move.from}${move.to}${move.promotion ?? ''}` === uci;
        });
    } catch {
        return false;
    }
}

/** The position after playing uci, or undefined if it isn't legal. */
function playUci(fen: string, uci: string): string | undefined {
    if (!isLegal(fen, uci)) {
        return undefined;
    }
    const move = new Chess({ fen }).move({
        from: uci.slice(0, 2) as Square,
        to: uci.slice(2, 4) as Square,
        promotion: uci[4],
    });
    return move?.fen;
}

/**
 * Throws unless the guess is a legal move for the next ply, or for the ply
 * after it following the move after. Returns the condition to save with the
 * guess: the move it follows when that move isn't played yet, otherwise ''.
 */
export function checkGuess(state: RoundState, ply: number, uci: string, after?: string): string {
    if (state.result !== '*') {
        throw new ApiError({ statusCode: 409, publicMessage: 'This game is over' });
    }
    if (ply <= state.played.length) {
        throw new ApiError({
            statusCode: 409,
            publicMessage: 'That move has already been played',
        });
    }
    const illegal = new ApiError({ statusCode: 400, publicMessage: 'That move is not legal here' });

    if (ply === state.played.length + 1) {
        // A guess made after a move that turned out different isn't for this position.
        if (after && ply >= 2 && state.played[ply - 2] !== after) {
            throw new ApiError({
                statusCode: 409,
                publicMessage: 'That move was not played',
            });
        }
        if (!isLegal(state.fen, uci)) {
            throw illegal;
        }
        return '';
    }

    if (ply === state.played.length + 2 && after) {
        const next = playUci(state.fen, after);
        if (!next || !isLegal(next, uci)) {
            throw illegal;
        }
        return after;
    }

    throw new ApiError({
        statusCode: 400,
        publicMessage: 'You can only guess the next move and the reply to it',
    });
}
