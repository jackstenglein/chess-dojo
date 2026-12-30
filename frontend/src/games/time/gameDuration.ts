import { Chess } from '@jackstenglein/chess';
import { clockToSeconds, maxClockSeconds } from '@jackstenglein/chess-dojo-common/src/pgn/clock';
import { MIN_TIME_CONTROL } from '@jackstenglein/chess-dojo-common/src/ratings/clockRating';

/** Longer than any game played in one sitting, so the clocks belong to a correspondence game. */
const MAX_GAME_SECONDS = 12 * 60 * 60;

/**
 * Returns how long the game took, from the time used on both clocks.
 * @param chess The game to get the duration of.
 * @returns The minutes, or undefined if the game has no time control or clock times. If the clocks
 * stop before the end of the game, this is a lower bound.
 */
export function getGameDuration(chess: Chess): number | undefined {
    const timeControl = chess.header().tags.TimeControl?.items?.[0];
    if (!timeControl?.seconds) {
        return undefined;
    }

    const moves = chess.history();
    const clocks = moves.map((move) => clockToSeconds(move.commentDiag?.clk));
    if (clocks.every((clock) => clock === undefined)) {
        return undefined;
    }

    const delay = Math.max(0, timeControl.delay ?? 0);
    let total = 0;
    maxClockSeconds(chess, moves).forEach((max, i) => {
        const clock = clocks[i];
        if (max === undefined || clock === undefined) {
            return;
        }
        const spent = Math.max(0, max - clock);
        // The clock only runs once the delay is used up.
        total += spent > 0 ? spent + delay : 0;
    });
    if (total <= 0 || total > MAX_GAME_SECONDS) {
        return undefined;
    }

    return Math.max(1, Math.round(total / 60));
}

/** Returns whether the game's time control is known to be too short for a classical game. */
export function isShortGame(chess: Chess): boolean {
    const seconds = chess.header().tags.TimeControl?.items?.[0]?.seconds;
    return seconds !== undefined && seconds > 0 && seconds < MIN_TIME_CONTROL;
}
