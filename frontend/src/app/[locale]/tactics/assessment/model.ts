/**
 * The rating model behind the tactics test on /tactics.
 *
 * The test rates three areas. Each puzzle is scored on the Tactics Forger's own
 * scale, the Lichess puzzle rating, which comes from millions of Lichess solves.
 *
 * How a rating is found:
 *   - Each area has a rating, and the three areas share an overall rating. An area
 *     starts at the overall rating and is allowed to differ from it by about
 *     AREA_SD, so a few puzzles in one area are enough because the other areas
 *     inform it too. The overall rating starts at PRIOR_MEAN, give or take PRIOR_SD.
 *   - A puzzle is a game between the visitor and the puzzle, scored with the Elo
 *     curve. A solve counts as a solve of a harder puzzle when it was fast, and of an
 *     easier one when it was slow (see `speedBonus`), so two visitors who solve the
 *     same puzzle equally fast are rated the same way.
 *   - The ratings are worked out exactly on a grid of ratings (a Bayesian estimate),
 *     with no running state: the same answers always give the same result.
 *
 * How many puzzles: PUZZLES_PER_AREA (5) per area, 15 in all, about ten minutes.
 * After five puzzles an area's provisional rating is good to about ±155 points (one
 * standard deviation), against about ±200 after three, where one slip can move an area
 * a whole level. Eight would only bring it to about ±125 for nine more puzzles, six
 * more minutes, which is where a free test loses people. Five is where another puzzle
 * stops paying for itself.
 */

export const AREAS = ['opening', 'middlegame', 'endgame'] as const;
export type Area = (typeof AREAS)[number];

export const PUZZLES_PER_AREA = 5;
export const TOTAL_PUZZLES = PUZZLES_PER_AREA * AREAS.length;

/** The order of the areas: one of each in turn, so a slow start does not sink one area. */
export const AREA_ORDER: Area[] = Array.from(
    { length: TOTAL_PUZZLES },
    (_, index) => AREAS[index % AREAS.length],
);

/** Everyone starts with the same easy puzzle rating. */
export const FIRST_PUZZLE_RATING = 800;
/** The most the puzzle rating moves from one puzzle to the next. */
export const MAX_STEP = 250;
/** After a miss the next puzzle is at least this much easier; after a quick solve, harder. */
export const MIN_STEP = 50;
export const MIN_PUZZLE_RATING = 400;
export const MAX_PUZZLE_RATING = 2500;

export const PRIOR_MEAN = 1200;
export const PRIOR_SD = 400;
export const AREA_SD = 200;

/** The Elo curve's scale: 400 points is a factor of ten in the odds. */
const ELO_SCALE = 400 / Math.LN10;
/** A strong solver still slips on an easy puzzle now and then... */
const SLIP = 0.03;
/** ...and a weak one sometimes finds a move by luck. */
const LUCK = 0.03;

/** The most a fast or slow solve moves the puzzle's rating, in points. */
export const SPEED_RANGE = 150;

/** Wide and centred on PRIOR_MEAN, so the edges never pull the estimate. */
const GRID_MIN = -800;
const GRID_MAX = 3200;
const GRID_STEP = 10;
const GRID = Array.from(
    { length: (GRID_MAX - GRID_MIN) / GRID_STEP + 1 },
    (_, index) => GRID_MIN + index * GRID_STEP,
);

export interface AssessmentResponse {
    area: Area;
    puzzleId: string;
    /** The puzzle's rating. */
    rating: number;
    /** Moves the solver has to find. */
    solverMoves: number;
    solved: boolean;
    /** Seconds from the opponent's move to the solve or the miss. */
    seconds: number;
}

export interface Estimate {
    /** The rating, rounded to a whole point. */
    rating: number;
    /** One standard deviation of the estimate, in points. */
    sd: number;
}

export interface AssessmentEstimate {
    overall: Estimate;
    areas: Record<Area, Estimate>;
}

/**
 * How long a solver of the puzzle's own rating takes on it. A puzzle at the solver's
 * level takes longer the harder it is, and every extra move to find adds time.
 *
 * These norms are set by hand. The Forger records every player's first-try time on
 * each puzzle, so they can be replaced with real medians once those are gathered.
 */
export function referenceSeconds(rating: number, solverMoves: number): number {
    return 10 + 12 * Math.max(0, solverMoves - 1) + 0.02 * Math.max(0, rating - 400);
}

/**
 * Points added to the puzzle's rating for a solve: twice as fast as the reference
 * adds SPEED_RANGE, twice as slow takes it off, and nothing goes past that.
 */
export function speedBonus(seconds: number, referenceSecondsValue: number): number {
    const ratio = Math.max(seconds, 0.5) / referenceSecondsValue;
    const bonus = -SPEED_RANGE * Math.log2(ratio);
    return Math.max(-SPEED_RANGE, Math.min(SPEED_RANGE, bonus));
}

/** The chance that a solver of `rating` solves a puzzle of `puzzleRating`. */
export function solveChance(rating: number, puzzleRating: number): number {
    const elo = 1 / (1 + Math.exp(-(rating - puzzleRating) / ELO_SCALE));
    return LUCK + (1 - LUCK - SLIP) * elo;
}

/** How likely this answer is from a solver of `rating`. */
export function answerLikelihood(rating: number, response: AssessmentResponse): number {
    if (!response.solved) {
        return 1 - solveChance(rating, response.rating);
    }
    const bonus = speedBonus(
        response.seconds,
        referenceSeconds(response.rating, response.solverMoves),
    );
    return solveChance(rating, response.rating + bonus);
}

function normal(x: number, mean: number, sd: number): number {
    const z = (x - mean) / sd;
    return Math.exp(-0.5 * z * z);
}

function normalize(values: number[]): number[] {
    const total = values.reduce((sum, value) => sum + value, 0);
    return values.map((value) => value / total);
}

function summarize(weights: number[]): Estimate {
    const p = normalize(weights);
    const mean = p.reduce((sum, weight, index) => sum + weight * GRID[index], 0);
    const variance = p.reduce((sum, weight, index) => sum + weight * (GRID[index] - mean) ** 2, 0);
    return { rating: Math.round(mean), sd: Math.round(Math.sqrt(variance)) };
}

/** KERNEL[i][j]: how likely an area rating of GRID[j] is when the overall is GRID[i]. */
let kernel: number[][] | undefined;
function getKernel(): number[][] {
    kernel ??= GRID.map((overall) =>
        normalize(GRID.map((rating) => normal(rating, overall, AREA_SD))),
    );
    return kernel;
}

/** The overall rating and each area's rating after the given answers. */
export function estimate(responses: AssessmentResponse[]): AssessmentEstimate {
    const K = getKernel();
    const prior = GRID.map((overall) => normal(overall, PRIOR_MEAN, PRIOR_SD));

    // How likely each area's answers are at each area rating.
    const likelihoods = AREAS.map((area) => {
        const answers = responses.filter((response) => response.area === area);
        // Scaled to a maximum of 1 so a long test cannot underflow.
        const values = GRID.map((rating) =>
            answers.reduce((product, answer) => product * answerLikelihood(rating, answer), 1),
        );
        const max = Math.max(...values);
        return values.map((value) => value / max);
    });

    // The same, seen from the overall rating: the area rating is averaged out.
    const fromOverall = likelihoods.map((likelihood) =>
        K.map((row) => row.reduce((sum, weight, j) => sum + weight * likelihood[j], 0)),
    );

    const overall = prior.map((weight, i) =>
        fromOverall.reduce((product, values) => product * values[i], weight),
    );

    const areas = Object.fromEntries(
        AREAS.map((area, a) => {
            // Everything known about the overall rating, except this area's own answers.
            const others = prior.map((weight, i) =>
                fromOverall.reduce(
                    (product, values, b) => (b === a ? product : product * values[i]),
                    weight,
                ),
            );
            const weights = GRID.map(
                (_, j) => likelihoods[a][j] * others.reduce((sum, w, i) => sum + w * K[i][j], 0),
            );
            return [area, summarize(weights)];
        }),
    ) as Record<Area, Estimate>;

    return { overall: summarize(overall), areas };
}

function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
}

/**
 * The rating of the next puzzle to give: the current estimate of its area, but never
 * more than MAX_STEP from the last puzzle, so the test gets harder or easier gradually,
 * and always in the direction of the last answer.
 * The first puzzle is the same easy one for everyone.
 */
export function nextPuzzleRating(responses: AssessmentResponse[]): number {
    const last = responses.at(-1);
    if (!last) {
        return FIRST_PUZZLE_RATING;
    }
    const area = AREA_ORDER[responses.length] ?? AREAS[0];
    let target = estimate(responses).areas[area].rating;
    // The estimate can lag behind early on, while it still leans on the starting
    // guess. The visitor should still feel the test answer them: easier after a miss,
    // harder after a solve that was not slow.
    if (!last.solved) {
        target = Math.min(target, last.rating - MIN_STEP);
    } else if (speedBonus(last.seconds, referenceSeconds(last.rating, last.solverMoves)) >= 0) {
        target = Math.max(target, last.rating + MIN_STEP);
    }
    return Math.round(
        clamp(
            clamp(target, last.rating - MAX_STEP, last.rating + MAX_STEP),
            MIN_PUZZLE_RATING,
            MAX_PUZZLE_RATING,
        ),
    );
}

/** The area of the next puzzle, or undefined once the test is done. */
export function nextArea(responses: AssessmentResponse[]): Area | undefined {
    return AREA_ORDER[responses.length];
}
