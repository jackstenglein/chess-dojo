/** The minimum number of games before a time management rating is no longer provisional. */
export const MIN_GAMES_FOR_ELO = 10;

/**
 * The smoothing factor (alpha) for the Exponentially Weighted Moving Average (EWMA).
 * An alpha of 0.15 gives an effective window of roughly 15–20 recent games
 * (newValue = 0.85 * oldValue + 0.15 * gameValue).
 */
export const EWMA_ALPHA = 0.15;

/** The current state of a user's time management aggregate. */
export interface TimeManagementRating {
    /** The current aggregate rating. */
    currentRating: number;
    /** The number of games included in the aggregate. */
    numGames: number;
    /** The EWMA signed clock area. Positive means too fast, negative means too slow. */
    area?: number;
}

/**
 * Incrementally updates the time management aggregate with a new game rating and area
 * using an Exponentially Weighted Moving Average (EWMA), returning the new aggregate.
 * The current aggregate is left unchanged.
 *
 * Uses a bias-corrected weight `Math.max(EWMA_ALPHA, 1 / newCount)` so the first few
 * games form an exact running average before seamlessly settling to `EWMA_ALPHA` (0.15).
 *
 * @param current The current aggregate, or undefined if this is the user's first game.
 * @param gameRating The time management rating from the new game.
 * @param gameArea The signed clock area from the new game.
 * @returns The new aggregate rating.
 */
export function newTimeManagementRating(
    current: TimeManagementRating | undefined,
    gameRating: number,
    gameArea = 0,
): TimeManagementRating {
    if (!current || current.numGames <= 0) {
        return { currentRating: gameRating, numGames: 1, area: gameArea };
    }

    const newCount = current.numGames + 1;
    const weight = Math.max(EWMA_ALPHA, 1 / newCount);
    const currentArea = current.area ?? 0;

    return {
        currentRating: Math.round(
            current.currentRating + weight * (gameRating - current.currentRating),
        ),
        numGames: newCount,
        area: currentArea + weight * (gameArea - currentArea),
    };
}
