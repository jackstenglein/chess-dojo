import { TimeControl } from '@jackstenglein/chess';
import {
    calculateTimeRating,
    getPerfectLineSeconds,
    getTimeRatingMaxMove,
    MIN_MOVE,
    MIN_TIME_CONTROL,
} from '@jackstenglein/chess-dojo-common/src/ratings/clockRating';
import { LiveMove, START_CLOCK_SECONDS } from './lichessFeed';

/** A point on the clock graph: a player's clock after their move. */
export interface ClockPoint {
    moveNumber: number;
    seconds: number;
    /** The ply of the move, to go to it. 0 is the start of the game. */
    ply: number;
}

/** A player's time management rating, as the game editor shows it. */
export interface ClockRating {
    rating: number;
    /** Above 0 the player moved faster than the ideal line, below 0 slower. */
    area: number;
}

export interface ClockGraphData {
    white: ClockPoint[];
    black: ClockPoint[];
    /** The clock that manages time ideally, where the rating is worked out. */
    ideal: ClockPoint[];
    whiteRating?: ClockRating;
    blackRating?: ClockRating;
    /** Whether either player has a clock Lichess sent. */
    hasClocks: boolean;
}

/**
 * The time controls of a game, in the form the time management rating takes.
 * The match has two hours for 40 moves, then 30 minutes more with 30 seconds a
 * move. An added game has its own clock and increment.
 */
export function getTimeControls(initialClock?: number, increment?: number): TimeControl[] {
    if (increment === undefined && (initialClock ?? START_CLOCK_SECONDS) === START_CLOCK_SECONDS) {
        return [
            { moves: 40, seconds: START_CLOCK_SECONDS },
            { seconds: 30 * 60, increment: 30 },
        ] as TimeControl[];
    }
    return [{ seconds: initialClock ?? START_CLOCK_SECONDS, increment }] as TimeControl[];
}

/**
 * Each player's clock after each of their moves, from the clocks in the Lichess
 * PGN, with the ideal clock and the time management rating of each. A move
 * Lichess sent no clock for keeps the clock the player had before it.
 */
export function buildClockGraph(
    moves: LiveMove[],
    initialClock?: number,
    increment?: number,
): ClockGraphData {
    const timeControls = getTimeControls(initialClock, increment);
    const start = timeControls[0].seconds ?? START_CLOCK_SECONDS;
    const white: ClockPoint[] = [{ moveNumber: 0, seconds: start, ply: 0 }];
    const black: ClockPoint[] = [{ moveNumber: 0, seconds: start, ply: 0 }];
    let hasClocks = false;

    for (const m of moves) {
        const line = m.ply % 2 === 1 ? white : black;
        hasClocks ||= m.clock !== undefined;
        line.push({
            moveNumber: Math.ceil(m.ply / 2),
            seconds: m.clock ?? line[line.length - 1].seconds,
            ply: m.ply,
        });
    }

    const ideal: ClockPoint[] = [];
    if (start >= MIN_TIME_CONTROL) {
        const last = Math.min(white.length - 1, getTimeRatingMaxMove(timeControls));
        for (let n = MIN_MOVE; n <= last; n++) {
            ideal.push({
                moveNumber: n,
                seconds: getPerfectLineSeconds(timeControls, n),
                ply: 2 * n - 1,
            });
        }
    }

    return {
        white,
        black,
        ideal,
        whiteRating: hasClocks ? calculateTimeRating(timeControls, white) : undefined,
        blackRating: hasClocks ? calculateTimeRating(timeControls, black) : undefined,
        hasClocks,
    };
}
