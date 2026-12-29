import { Chess } from '@jackstenglein/chess';
import { clockToSeconds, maxClockSeconds } from '@jackstenglein/chess-dojo-common/src/pgn/clock';
import { MIN_TIME_CONTROL } from '@jackstenglein/chess-dojo-common/src/ratings/clockRating';

/** Longer than any game played in one sitting, so the clocks belong to a correspondence game. */
const MAX_GAME_SECONDS = 12 * 60 * 60;

export interface GameDuration {
    /** The minutes used on both clocks. */
    minutes: number;
    /** Whether the clocks cover the game to its end. If not, minutes is only a lower bound. */
    complete: boolean;
}

/**
 * Returns how long the game took, from the time used on both clocks.
 * @param chess The game to get the duration of.
 * @returns The duration, or undefined if the game has no time control or clock times.
 */
export function getGameDuration(chess: Chess): GameDuration | undefined {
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

    return {
        minutes: Math.max(1, Math.round(total / 60)),
        // A move without a clock is covered by the player's next one, so the last of each will do.
        complete: clocks.slice(-2).every((clock) => clock !== undefined),
    };
}

/** Returns whether the game's time control is known to be too short for a classical game. */
export function isShortGame(chess: Chess): boolean {
    const seconds = chess.header().tags.TimeControl?.items?.[0]?.seconds;
    return seconds !== undefined && seconds > 0 && seconds < MIN_TIME_CONTROL;
}
