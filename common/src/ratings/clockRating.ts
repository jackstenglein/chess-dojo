import { TimeControl } from '@jackstenglein/chess';

/** Minimal clock datum needed for time management calculation. */
export interface ClockDatum {
    /** The number of seconds remaining on the clock at this move. */
    seconds: number;
}

/** The earliest move number that clock data begins calculating from. */
export const MIN_MOVE = 5;
/** The latest move number that clock data can begin calculating from. */
export const MAX_START_MOVE = 15;
/** The minimum seconds spent on a single move by either player to start the curve. */
export const OPENING_THINK_THRESHOLD = 90;
/** The final move of the initial curve and the length of each later curve. */
export const MAX_MOVE = 50;
/** The minimum initial time in seconds that the clock must start with to have a clock rating. */
export const MIN_TIME_CONTROL = 30 * 60; // 30 minutes

const PERFECT_TIME_AT_MAX_MOVE = 120; // Expected to have 2 minutes at the end of each curve
const MAX_RATING = 3000; // The rating given if the player has zero area

/**
 * Returns the final move covered by the time management curve.
 * @param timeControls The time controls of the game.
 * @returns Move 50, or 50 moves after the last reachable time control begins.
 */
export function getTimeRatingMaxMove(timeControls: TimeControl[]): number {
    let moveCount = 0;
    for (let i = 1; i < timeControls.length; i++) {
        const moves = timeControls[i - 1].moves;
        if (!moves) break;
        moveCount += moves;
    }
    return moveCount + MAX_MOVE;
}

function getMoveTimeSpent(
    dataset: ClockDatum[],
    move: number,
    additionalTime: number,
    bonus: number,
): number {
    if (move >= dataset.length) {
        return 0;
    }
    return dataset[move - 1].seconds - dataset[move].seconds + additionalTime + bonus;
}

/**
 * Returns the move number where the time management curve should begin, anchored to
 * the first move (at or after MIN_MOVE) where either player spends at least
 * OPENING_THINK_THRESHOLD seconds, capped at MAX_START_MOVE.
 * @param timeControls The time controls of the game.
 * @param whiteDataset White's clock at each move (index 0 is initial clock).
 * @param blackDataset Optional Black's clock at each move (index 0 is initial clock).
 * @returns The starting move number between MIN_MOVE and MAX_START_MOVE.
 */
export function getTimeRatingStartMove(
    timeControls: TimeControl[],
    whiteDataset: ClockDatum[],
    blackDataset?: ClockDatum[],
): number {
    const maxMove = Math.min(
        MAX_START_MOVE,
        Math.max(whiteDataset.length, blackDataset?.length ?? 0) - 1,
    );
    if (maxMove < MIN_MOVE) {
        return MIN_MOVE;
    }

    let timeControlIdx = 0;
    let timeControl = timeControls[0] ?? {};
    let movesSinceTimeControl = 0;

    for (let move = 1; move <= maxMove; move++) {
        const bonus = Math.max(0, timeControl.increment || timeControl.delay || 0);
        let additionalTime = 0;

        if (timeControl.moves && movesSinceTimeControl === timeControl.moves - 1) {
            if (timeControlIdx + 1 < timeControls.length) {
                timeControlIdx++;
            }
            timeControl = timeControls[timeControlIdx] ?? {};
            additionalTime = Math.max(0, timeControl.seconds ?? 0);
            movesSinceTimeControl = 0;
        } else {
            movesSinceTimeControl++;
        }

        if (move < MIN_MOVE) {
            continue;
        }

        const whiteSpent = getMoveTimeSpent(whiteDataset, move, additionalTime, bonus);
        const blackSpent = blackDataset
            ? getMoveTimeSpent(blackDataset, move, additionalTime, bonus)
            : 0;

        if (whiteSpent >= OPENING_THINK_THRESHOLD || blackSpent >= OPENING_THINK_THRESHOLD) {
            return move;
        }
    }

    return MAX_START_MOVE;
}

function getCurveSeconds(seconds: number, startMove: number, endMove: number, move: number) {
    const coefficient = (seconds - PERFECT_TIME_AT_MAX_MOVE) / (endMove - startMove) ** 2;
    const remainingMoves = endMove - Math.min(endMove, Math.max(startMove, move));
    return coefficient * remainingMoves ** 2 + PERFECT_TIME_AT_MAX_MOVE;
}

function getPerfectLineState(
    timeControls: TimeControl[],
    move: number,
    initialStartMove = MIN_MOVE,
) {
    let seconds = timeControls[0].seconds ?? 0;
    let availableSeconds = seconds;
    let startMove = initialStartMove;
    let endMove = MAX_MOVE;
    let moveCount = 0;

    for (let i = 1; i < timeControls.length; i++) {
        const moves = timeControls[i - 1].moves;
        if (!moves) break;
        moveCount += moves;
        if (move < moveCount) break;

        const addedSeconds = timeControls[i].seconds ?? 0;
        seconds = getCurveSeconds(seconds, startMove, endMove, moveCount) + addedSeconds;
        availableSeconds += addedSeconds;
        startMove = Math.max(moveCount, initialStartMove);
        endMove = startMove + MAX_MOVE;
    }

    return {
        seconds: Math.round(getCurveSeconds(seconds, startMove, endMove, move)),
        availableSeconds,
    };
}

/**
 * Returns the number of seconds the perfect line would have on the clock for the given
 * time control and move.
 * @param timeControls The time controls of the game.
 * @param move The move to calculate the number of seconds for.
 * @param startMove The move number where the initial curve begins (defaults to MIN_MOVE).
 * @returns The number of seconds the perfect line would have on the clock at the given move.
 */
export function getPerfectLineSeconds(
    timeControls: TimeControl[],
    move: number,
    startMove = MIN_MOVE,
): number {
    const clampedStartMove = Math.min(Math.max(startMove, MIN_MOVE), MAX_START_MOVE);
    if (move < clampedStartMove) {
        throw new Error(
            `Provided move ${move} must be greater than or equal to start move ${clampedStartMove}`,
        );
    }
    const maxMove = getTimeRatingMaxMove(timeControls);
    if (move > maxMove) {
        throw new Error(`Provided move ${move} must be less than or equal to max move ${maxMove}`);
    }

    return getPerfectLineState(timeControls, move, clampedStartMove).seconds;
}

/**
 * Calculates the approximate area between the player's clock graph and the perfect
 * clock graph. This function approximates the value ∫[a, b] |f(x) - g(x)| dx. The
 * approximation is calculated using the trapezoidal method, where each trapezoid has
 * a height of 1.
 * @param dataset The player's clock at each move.
 * @param timeControls The time controls for the game.
 * @param startMove The move number where the initial curve begins.
 * @returns The player's area and the zero rating area.
 */
function calculateAreas(
    dataset: ClockDatum[],
    timeControls: TimeControl[],
    startMove: number,
): { playerArea: number; absolutePlayerArea: number; zeroRatingArea: number } {
    let playerArea = 0;
    let absolutePlayerArea = 0;
    let zeroRatingArea = 0;

    const maxMove = getTimeRatingMaxMove(timeControls);

    for (let i = startMove; i < Math.min(dataset.length - 1, maxMove); i++) {
        const player1 = dataset[i].seconds;
        const player2 = dataset[i + 1].seconds;

        const state1 = getPerfectLineState(timeControls, i, startMove);
        const state2 = getPerfectLineState(timeControls, i + 1, startMove);
        const perfect1 = state1.seconds;
        const perfect2 = state2.seconds;

        const pointArea = (Math.abs(player1 - perfect1) + Math.abs(player2 - perfect2)) / 2;

        if (player1 > perfect1 || player2 > perfect2) {
            playerArea += pointArea;
        } else {
            playerArea -= pointArea;
        }

        absolutePlayerArea += pointArea;
        zeroRatingArea +=
            (state1.availableSeconds - perfect1 + (state2.availableSeconds - perfect2)) / 2;
    }

    return { playerArea, absolutePlayerArea, zeroRatingArea };
}

/**
 * Calculates the time management rating for the given dataset.
 * @param timeControls The time controls for the game.
 * @param dataset The player's clock at each move.
 * @param startMove The move number where the initial curve begins (defaults to MIN_MOVE).
 * @returns The time management rating and area for the given dataset, or undefined if it cannot be calculated.
 */
export function calculateTimeRating(
    timeControls: TimeControl[],
    dataset: ClockDatum[],
    startMove = MIN_MOVE,
): { rating: number; area: number } | undefined {
    const clampedStartMove = Math.min(Math.max(startMove, MIN_MOVE), MAX_START_MOVE);
    if (dataset.length < clampedStartMove + 2) {
        // We require at least startMove moves, plus 2 for both players to play one turn afterward.
        return;
    }
    if ((timeControls[0].seconds ?? 0) < MIN_TIME_CONTROL) {
        return;
    }

    // The player's rating is calculated as a point on the line between (0, MAX_RATING) and (zeroRatingArea, 0).
    const { playerArea, absolutePlayerArea, zeroRatingArea } = calculateAreas(
        dataset,
        timeControls,
        clampedStartMove,
    );
    if (zeroRatingArea <= 0) {
        return;
    }
    const playerRating = ((-1 * MAX_RATING) / zeroRatingArea) * absolutePlayerArea + MAX_RATING;
    return { rating: Math.round(Math.max(0, playerRating)), area: playerArea };
}
