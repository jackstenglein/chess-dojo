/**
 * The rating model behind the tactics test on /tactics.
 *
 * There are three tests, one per Tactics Forger tab: Openings, Middlegames and
 * Endgames. Middlegames rates two areas, the two halves of the Forger's Middlegames
 * tab: tactical themes and checkmates. Openings and Endgames are one area each.
 * Each puzzle is scored on the Forger's own scale, the Lichess puzzle rating, which
 * comes from millions of Lichess solves.
 *
 * How a rating is found:
 *   - Each area has a rating, and the two areas share an overall rating, the
 *     middlegame tactics rating. An area
 *     starts at the overall rating and is allowed to differ from it by about
 *     AREA_SD, so a few puzzles in one area are enough because the other areas
 *     inform it too. The overall rating starts at PRIOR_MEAN, give or take PRIOR_SD.
 *   - A puzzle is a game between the visitor and the puzzle, scored with the Elo
 *     curve. A solve counts as a solve of a harder puzzle when it was fast, and of an
 *     easier one when it was slow (see `speedBonus`), so two visitors who solve the
 *     same puzzle equally fast are rated the same way. Fast and slow are measured
 *     against how long Dojoers who solved the same puzzle in the Tactics Forger took.
 *   - The ratings are worked out exactly on a grid of ratings (a Bayesian estimate),
 *     with no running state: the same answers always give the same result.
 *
 * How many puzzles: PUZZLES_PER_AREA (6) per area, 12 in all, about eight minutes,
 * taken in turn. In simulated tests each area's provisional rating is good to about
 * ±170 points (one standard deviation) and the middlegame rating to about ±190,
 * which is wider because it allows for the two areas differing. Its actual error in
 * those simulations averages about 100 points. The starting guess is wide (PRIOR_SD)
 * and the first puzzle is at 1000, so strong solvers are not held down by the start;
 * every rating is capped at MAX_REPORTED_RATING.
 */

/** The three tests, one per Tactics Forger tab. Each gives its own rating. */
export const TESTS = ['openings', 'middlegames', 'endgames'] as const;
export type TestKind = (typeof TESTS)[number];

/** Every area of every test. Middlegames has two; Openings and Endgames are one each. */
export const AREAS = ['openings', 'themes', 'mates', 'endgames'] as const;
export type Area = (typeof AREAS)[number];

export const TEST_AREAS: Record<TestKind, readonly Area[]> = {
    openings: ['openings'],
    middlegames: ['themes', 'mates'],
    endgames: ['endgames'],
};

/** The test an area belongs to. */
export function testOfArea(area: Area): TestKind {
    return TESTS.find((test) => TEST_AREAS[test].includes(area)) ?? 'middlegames';
}

/** The test some answers came from: Middlegames when there are none. */
export function testOf(responses: AssessmentResponse[]): TestKind {
    return responses[0] ? testOfArea(responses[0].area) : 'middlegames';
}

/** Puzzles in each test. */
export const TOTAL_PUZZLES = 12;
/** Puzzles per area in the Middlegames test. */
export const PUZZLES_PER_AREA = TOTAL_PUZZLES / TEST_AREAS.middlegames.length;

/** The order of a test's areas: one of each in turn, so a slow start does not sink one. */
export function areaOrder(test: TestKind): Area[] {
    const areas = TEST_AREAS[test];
    return Array.from({ length: TOTAL_PUZZLES }, (_, index) => areas[index % areas.length]);
}

/** The Middlegames test's order: themes and mates in turn. */
export const AREA_ORDER: Area[] = areaOrder('middlegames');

/** Everyone starts with the same easy puzzle rating. */
export const FIRST_PUZZLE_RATING = 1000;
/**
 * The most the puzzle rating moves from one puzzle to the next. A fast solve lets it
 * climb further, by the solve's speed bonus (see `nextPuzzleRating`), up to
 * MAX_STEP + FAST_RANGE.
 */
export const MAX_STEP = 250;
/** After a miss the next puzzle is at least this much easier; after a quick solve, harder. */
export const MIN_STEP = 50;
export const MIN_PUZZLE_RATING = 400;
export const MAX_PUZZLE_RATING = 2500;
/**
 * The lowest rating the test reports. Missing everything drives the estimate below zero,
 * which reads as broken and which the lead service rejects.
 */
export const MIN_REPORTED_RATING = 100;
/**
 * The highest rating the test reports. The hardest puzzles are about MAX_PUZZLE_RATING,
 * so solving them all says the visitor is at least this strong but not how much more;
 * a perfect run, fast or not, lands here.
 */
export const MAX_REPORTED_RATING = 2600;
/**
 * How much each miss lowers the highest rating the test reports. Near the top the
 * test runs out of harder puzzles, so fast solves there would otherwise outweigh
 * the misses: three misses could still reach MAX_REPORTED_RATING. With this, the
 * top is only for a clean run, and three misses in a test report at most 2450.
 */
export const MISS_CEILING_STEP = 50;

/**
 * The highest rating these answers can report. A part of a test with two parts
 * (themes or mates) has half the puzzles, so each of its misses counts double:
 * the parts' limits then average to the test's.
 * @param answers The answers the rating is from.
 * @param parts How many parts share the test's puzzles: 1 for a whole test.
 */
export function ratingCeiling(answers: AssessmentResponse[], parts = 1): number {
    const misses = answers.filter((answer) => !answer.solved).length;
    return MAX_REPORTED_RATING - MISS_CEILING_STEP * parts * misses;
}

/** The average of the parts' ratings: the test's rating when it has more than one part. */
export function averageRating(parts: Estimate[]): number {
    return Math.round(parts.reduce((sum, part) => sum + part.rating, 0) / parts.length);
}

export const PRIOR_MEAN = 1500;
export const PRIOR_SD = 600;
export const AREA_SD = 200;

/** The Elo curve's scale: 400 points is a factor of ten in the odds. */
const ELO_SCALE = 400 / Math.LN10;
/** A strong solver still slips on an easy puzzle now and then... */
const SLIP = 0.03;
/** ...and a weak one sometimes finds a move by luck. */
const LUCK = 0.03;

/** Points a solve's rating moves for each doubling of speed, faster or slower. */
export const SPEED_RANGE = 150;
/** The most a fast solve adds: four times as fast as the reference, or quicker. */
export const FAST_RANGE = 2 * SPEED_RANGE;
/** The most a slow solve takes off: half as fast, or slower. A slow solve is still a solve. */
export const SLOW_RANGE = SPEED_RANGE;

/** Wide and centred on PRIOR_MEAN, so the edges never pull the estimate. */
const GRID_MIN = -1500;
const GRID_MAX = 4500;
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
    /**
     * How long Dojoers who solved this puzzle took (median), or the time curve's
     * figure for it. Missing in results saved before it was recorded.
     */
    referenceSeconds?: number;
}

export interface Estimate {
    /** The rating, rounded to a whole point. */
    rating: number;
    /** One standard deviation of the estimate, in points. */
    sd: number;
}

export interface AssessmentEstimate {
    /** The test's rating. In a one-area test it is that area's rating. */
    overall: Estimate;
    /** The rating of each of the test's areas. */
    areas: Partial<Record<Area, Estimate>>;
}

export interface TimeCurve {
    /** Typical solve time per move at puzzle rating 1500, in ms. */
    moveMs: number;
    /** Rating points over which the typical time doubles. */
    doubleEvery: number;
}

/**
 * The Tactics Forger's own typical-time rule (SCORING in the Forger app): 12 seconds
 * per move at 1500, doubling every 400 points. Used until Dojoers' real solve times
 * are in the pack.
 */
export const FORGER_TIME_CURVE: TimeCurve = { moveMs: 12000, doubleEvery: 400 };

/**
 * How long a solve of this puzzle typically takes, from a time curve: the fitted
 * curve of Dojoers' solves when the pack has one, else the Forger's own rule. A
 * puzzle enough Dojoers solved carries its own median instead (see selection.ts).
 */
export function referenceSeconds(
    rating: number,
    solverMoves: number,
    curve: TimeCurve = FORGER_TIME_CURVE,
): number {
    return (
        (curve.moveMs / 1000) *
        Math.max(1, solverMoves) *
        2 ** ((rating - 1500) / curve.doubleEvery)
    );
}

/** The response's reference time: the puzzle's own when it has one. */
function responseReference(response: AssessmentResponse): number {
    return response.referenceSeconds ?? referenceSeconds(response.rating, response.solverMoves);
}

/**
 * Points added to the puzzle's rating for a solve: SPEED_RANGE for each doubling of
 * speed against the reference, up to FAST_RANGE (four times as fast) and down to
 * -SLOW_RANGE (twice as slow).
 */
export function speedBonus(seconds: number, referenceSecondsValue: number): number {
    const ratio = Math.max(seconds, 0.5) / referenceSecondsValue;
    const bonus = -SPEED_RANGE * Math.log2(ratio);
    return Math.max(-SLOW_RANGE, Math.min(FAST_RANGE, bonus));
}

/** A solve's time against the puzzle's average (the time it is scored against). */
export interface SolveSpeed {
    /** The puzzle's average solve time, in seconds. */
    averageSeconds: number;
    /** How many times faster than average: 2 is twice as fast, 0.5 twice as slow. */
    ratio: number;
    /** "2.5× faster", "1.4× slower" or "about average". */
    label: string;
    fast: boolean;
}

/** How this solve's time compares with the puzzle's average, or undefined for a miss. */
export function solveSpeed(response: AssessmentResponse): SolveSpeed | undefined {
    if (!response.solved) {
        return undefined;
    }
    const averageSeconds = responseReference(response);
    const ratio = averageSeconds / Math.max(response.seconds, 0.5);
    const label =
        ratio >= 1.15
            ? `${ratio.toFixed(1)}× faster`
            : ratio <= 1 / 1.15
              ? `${(1 / ratio).toFixed(1)}× slower`
              : 'about average';
    return { averageSeconds, ratio, label, fast: ratio >= 1.15 };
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
    const bonus = speedBonus(response.seconds, responseReference(response));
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

function summarize(weights: number[], ceiling = MAX_REPORTED_RATING): Estimate {
    const p = normalize(weights);
    const mean = p.reduce((sum, weight, index) => sum + weight * GRID[index], 0);
    const variance = p.reduce((sum, weight, index) => sum + weight * (GRID[index] - mean) ** 2, 0);
    return {
        rating: Math.min(ceiling, Math.max(MIN_REPORTED_RATING, Math.round(mean))),
        sd: Math.round(Math.sqrt(variance)),
    };
}

/** KERNEL[i][j]: how likely an area rating of GRID[j] is when the overall is GRID[i]. */
let kernel: number[][] | undefined;
function getKernel(): number[][] {
    kernel ??= GRID.map((overall) =>
        normalize(GRID.map((rating) => normal(rating, overall, AREA_SD))),
    );
    return kernel;
}

/** The test's rating and each of its areas' ratings after the given answers. */
export function estimate(
    responses: AssessmentResponse[],
    test: TestKind = testOf(responses),
): AssessmentEstimate {
    const K = getKernel();
    const prior = GRID.map((overall) => normal(overall, PRIOR_MEAN, PRIOR_SD));
    const testAreas = TEST_AREAS[test];

    // How likely each area's answers are at each area rating.
    const likelihoods = testAreas.map((area) => {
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
        testAreas.map((area, a) => {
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
            const answers = responses.filter((response) => response.area === area);
            return [area, summarize(weights, ratingCeiling(answers, testAreas.length))];
        }),
    ) as Partial<Record<Area, Estimate>>;

    // One part: its rating is the test's.
    const only = testAreas.length === 1 ? areas[testAreas[0]] : undefined;
    if (only) {
        return { overall: only, areas };
    }
    // More parts: the test's rating is their average, so it always sits between them.
    // Its spread is the overall estimate's, which allows for the parts being related.
    const parts = testAreas.map((area) => areas[area]).filter((part) => part !== undefined);
    return {
        overall: { rating: averageRating(parts), sd: summarize(overall).sd },
        areas,
    };
}

function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
}

/**
 * The rating of the next puzzle to give: the current estimate of its area, but never
 * more than MAX_STEP from the last puzzle, so the test gets harder or easier gradually,
 * and always in the direction of the last answer. A fast solve escalates more: the
 * step up is at least MIN_STEP plus the solve's speed bonus, and may reach MAX_STEP
 * plus it, so a quick solver gets to hard puzzles in fewer moves.
 * The first puzzle is the same easy one for everyone.
 */
export function nextPuzzleRating(
    responses: AssessmentResponse[],
    test: TestKind = testOf(responses),
): number {
    const last = responses.at(-1);
    if (!last) {
        return FIRST_PUZZLE_RATING;
    }
    const area = areaOrder(test)[responses.length] ?? TEST_AREAS[test][0];
    const current = estimate(responses, test);
    let target = (current.areas[area] ?? current.overall).rating;
    // The estimate can lag behind early on, while it still leans on the starting
    // guess. The visitor should still feel the test answer them: easier after a miss,
    // harder after a solve that was not slow.
    const bonus = last.solved ? speedBonus(last.seconds, responseReference(last)) : 0;
    const fast = Math.max(0, bonus);
    if (!last.solved) {
        target = Math.min(target, last.rating - MIN_STEP);
    } else if (bonus >= 0) {
        target = Math.max(target, last.rating + MIN_STEP + fast);
    }
    return Math.round(
        clamp(
            clamp(target, last.rating - MAX_STEP, last.rating + MAX_STEP + fast),
            MIN_PUZZLE_RATING,
            MAX_PUZZLE_RATING,
        ),
    );
}

/** The area of the next puzzle, or undefined once the test is done. */
export function nextArea(
    responses: AssessmentResponse[],
    test: TestKind = testOf(responses),
): Area | undefined {
    return areaOrder(test)[responses.length];
}
