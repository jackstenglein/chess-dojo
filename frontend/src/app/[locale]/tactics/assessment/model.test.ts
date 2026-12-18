import { describe, expect, it } from 'vitest';
import { closestCohort, cohortRows, placeAmongCohorts, TOP_COHORT_RATING } from './cohorts';
import {
    Area,
    AREA_ORDER,
    AREAS,
    AssessmentResponse,
    estimate,
    FAST_RANGE,
    FIRST_PUZZLE_RATING,
    MAX_REPORTED_RATING,
    MAX_STEP,
    MIN_REPORTED_RATING,
    nextPuzzleRating,
    PRIOR_MEAN,
    PUZZLES_PER_AREA,
    referenceSeconds,
    SLOW_RANGE,
    solveChance,
    solveSpeed,
    SPEED_RANGE,
    speedBonus,
    TOTAL_PUZZLES,
} from './model';
import pack from './pack.json';
import { AssessmentPack, pickPuzzle, toPuzzle } from './selection';

function answer(
    rating: number,
    solved: boolean,
    seconds: number,
    area: Area = 'themes',
    solverMoves = 1,
): AssessmentResponse {
    return { area, puzzleId: `p${rating}`, rating, solverMoves, solved, seconds };
}

/** A fixed sequence of numbers in [0, 1), so a simulated visitor is the same every run. */
function seeded(seed: number): () => number {
    let state = seed;
    return () => {
        state = (state * 1664525 + 1013904223) % 2 ** 32;
        return state / 2 ** 32;
    };
}

/**
 * Runs the whole test for a simulated visitor with the given true rating in each
 * area, who solves as the model expects and at the reference speed.
 */
function simulate(trueRatings: Record<Area, number>, seed: number): AssessmentResponse[] {
    const random = seeded(seed);
    const responses: AssessmentResponse[] = [];
    for (const area of AREA_ORDER) {
        const puzzle = pickPuzzle(
            pack as unknown as AssessmentPack,
            area,
            nextPuzzleRating(responses),
            responses.map((response) => response.puzzleId),
            random,
        );
        if (!puzzle) {
            throw new Error('The pack ran out of puzzles');
        }
        const solved = random() < solveChance(trueRatings[area], puzzle.rating);
        responses.push({
            area,
            puzzleId: puzzle.id,
            rating: puzzle.rating,
            solverMoves: puzzle.solverMoves,
            solved,
            seconds: puzzle.referenceSeconds,
            referenceSeconds: puzzle.referenceSeconds,
        });
    }
    return responses;
}

describe('test length', () => {
    it('gives six puzzles in each area, one area after another', () => {
        expect(TOTAL_PUZZLES).toBe(12);
        for (const area of AREAS) {
            expect(AREA_ORDER.filter((entry) => entry === area)).toHaveLength(PUZZLES_PER_AREA);
        }
        expect(AREA_ORDER.slice(0, 4)).toEqual(['themes', 'mates', 'themes', 'mates']);
    });
});

describe('speedBonus', () => {
    it('adds the full range at twice the reference speed and takes it off at half', () => {
        expect(speedBonus(10, 20)).toBeCloseTo(SPEED_RANGE);
        expect(speedBonus(40, 20)).toBeCloseTo(-SPEED_RANGE);
        expect(speedBonus(20, 20)).toBeCloseTo(0);
    });

    it('keeps counting up to four times as fast, and stops at half as fast', () => {
        expect(speedBonus(5, 20)).toBeCloseTo(2 * SPEED_RANGE);
        expect(speedBonus(0, 20)).toBe(FAST_RANGE);
        expect(speedBonus(80, 20)).toBe(-SLOW_RANGE);
        expect(speedBonus(600, 20)).toBe(-SLOW_RANGE);
    });

    it("uses the Forger's own typical time until Dojoer times are in", () => {
        expect(referenceSeconds(1500, 1)).toBe(12);
        expect(referenceSeconds(1900, 2)).toBe(48);
        expect(referenceSeconds(1500, 1, { moveMs: 9000, doubleEvery: 500 })).toBe(9);
    });

    it('gives harder and longer puzzles more time', () => {
        expect(referenceSeconds(1800, 1)).toBeGreaterThan(referenceSeconds(800, 1));
        expect(referenceSeconds(800, 3)).toBeGreaterThan(referenceSeconds(800, 1));
    });
});

describe('solveSpeed', () => {
    const solved = (seconds: number) => ({ ...answer(1500, true, seconds), referenceSeconds: 20 });

    it('compares a solve with the puzzle average', () => {
        expect(solveSpeed(solved(8))).toMatchObject({
            averageSeconds: 20,
            ratio: 2.5,
            label: '2.5\u00d7 faster',
            fast: true,
        });
        expect(solveSpeed(solved(30))?.label).toBe('1.5\u00d7 slower');
        expect(solveSpeed(solved(21))?.label).toBe('about average');
    });

    it('has nothing to say about a miss', () => {
        expect(solveSpeed(answer(1500, false, 8))).toBeUndefined();
    });
});

describe('estimate', () => {
    it('starts every area at the prior with no answers', () => {
        const result = estimate([]);
        expect(result.overall.rating).toBe(PRIOR_MEAN);
        for (const area of AREAS) {
            expect(result.areas[area].rating).toBe(PRIOR_MEAN);
        }
    });

    it('rates two visitors with the same answers and times the same', () => {
        const a = [answer(800, true, 4, 'themes'), answer(1000, false, 30, 'mates')];
        const b = a.map((response) => ({ ...response, puzzleId: `${response.puzzleId}-other` }));
        expect(estimate(a)).toEqual(estimate(b));
    });

    it('rates a fast solve above a slow solve, and a slow solve above a miss', () => {
        const typical = referenceSeconds(800, 1);
        const rate = (solved: boolean, seconds: number) =>
            estimate([answer(800, solved, seconds)]).areas.themes.rating;
        expect(rate(true, typical / 2)).toBeGreaterThan(rate(true, typical));
        expect(rate(true, typical)).toBeGreaterThan(rate(true, typical * 2));
        expect(rate(true, typical * 2)).toBeGreaterThan(rate(false, typical));
    });

    it('measures speed against how long Dojoers took on the same puzzle', () => {
        // Dojoers took 30 seconds on this one, far more than the curve gives it.
        const slowPuzzle = { ...answer(800, true, 20), referenceSeconds: 30 };
        const curveOnly = answer(800, true, 20);
        expect(estimate([slowPuzzle]).areas.themes.rating).toBeGreaterThan(
            estimate([curveOnly]).areas.themes.rating,
        );
    });

    it('moves the area that was answered most, and the other a little with it', () => {
        const responses = [
            answer(1400, true, 10, 'mates'),
            answer(1600, true, 12, 'mates'),
            answer(1800, true, 15, 'mates'),
        ];
        const result = estimate(responses);
        expect(result.areas.mates.rating).toBeGreaterThan(result.areas.themes.rating);
        expect(result.areas.themes.rating).toBeGreaterThan(1200);
    });

    it('tells a strong mates player from a weak themes player', () => {
        const responses = [
            ...[900, 1000, 1100, 1200, 1300, 1400].map((rating) =>
                answer(rating, false, 40, 'themes'),
            ),
            ...[1500, 1600, 1700, 1800, 1900, 2000].map((rating) =>
                answer(rating, true, 20, 'mates'),
            ),
        ];
        const result = estimate(responses);
        expect(result.areas.mates.rating - result.areas.themes.rating).toBeGreaterThan(400);
        expect(result.overall.rating).toBeGreaterThan(result.areas.themes.rating);
        expect(result.overall.rating).toBeLessThan(result.areas.mates.rating);
    });

    it('narrows the estimate as answers come in', () => {
        const few = estimate([answer(1000, true, 20)]).areas.themes.sd;
        const many = estimate(
            [1000, 1100, 1200, 1300, 1400].map((rating) => answer(rating, true, 20)),
        ).areas.themes.sd;
        expect(many).toBeLessThan(few);
    });
});

describe('nextPuzzleRating', () => {
    it('gives everyone the same easy first puzzle', () => {
        expect(nextPuzzleRating([])).toBe(FIRST_PUZZLE_RATING);
    });

    it('steps up after a fast solve and down after a miss, never by more than the step limits', () => {
        const up = nextPuzzleRating([answer(800, true, 2, 'themes')]);
        const down = nextPuzzleRating([answer(800, false, 20, 'themes')]);
        expect(up).toBeGreaterThan(800);
        expect(up).toBeLessThanOrEqual(800 + MAX_STEP + FAST_RANGE);
        expect(down).toBeLessThan(800);
        expect(down).toBeGreaterThanOrEqual(800 - MAX_STEP);
    });

    it('gives a faster solver a harder next puzzle than a slower one', () => {
        const fast = nextPuzzleRating([answer(1800, true, 8, 'themes')]);
        const slow = nextPuzzleRating([answer(1800, true, 60, 'themes')]);
        expect(fast).toBeGreaterThan(slow);
    });

    it('climbs further after a very fast solve, up to MAX_STEP plus the speed bonus', () => {
        // Reference for a 1-move puzzle at 1200: 12 * 2^(-300/400) ≈ 7.1 s.
        const typical = nextPuzzleRating([answer(1200, true, 7.1, 'themes')]);
        const twice = nextPuzzleRating([answer(1200, true, 3.55, 'themes')]);
        const fourTimes = nextPuzzleRating([answer(1200, true, 1.78, 'themes')]);
        expect(twice).toBeGreaterThan(typical);
        expect(fourTimes).toBeGreaterThan(twice);
        expect(twice - 1200).toBeGreaterThanOrEqual(50 + SPEED_RANGE - 1);
        expect(fourTimes - 1200).toBeLessThanOrEqual(MAX_STEP + FAST_RANGE);
    });
});

describe('a whole test', () => {
    it('lands close to the true ratings of simulated visitors', () => {
        const errors: number[] = [];
        for (const level of [700, 1200, 1700, 2200]) {
            for (let seed = 1; seed <= 12; seed++) {
                const result = estimate(simulate({ themes: level, mates: level }, seed));
                errors.push(Math.abs(result.overall.rating - level));
            }
        }
        const mean = errors.reduce((sum, error) => sum + error, 0) / errors.length;
        expect(mean).toBeLessThan(150);
    });

    it('gives a middlegame rating good to about ±180 after the twelve puzzles', () => {
        const sds = [700, 1200, 1700, 2200].flatMap((level) =>
            [1, 2, 3, 4, 5, 6].map(
                (seed) => estimate(simulate({ themes: level, mates: level }, seed)).overall.sd,
            ),
        );
        const mean = sds.reduce((sum, sd) => sum + sd, 0) / sds.length;
        expect(mean).toBeGreaterThan(140);
        expect(mean).toBeLessThan(210);
    });

    it('never moves the puzzle rating by more than MAX_STEP', () => {
        const responses = simulate({ themes: 2300, mates: 2300 }, 7);
        expect(responses[0].rating).toBeLessThan(FIRST_PUZZLE_RATING + 60);
        for (let i = 1; i < responses.length; i++) {
            // The pack has gaps, so the puzzle given may sit up to 50 points off the target.
            expect(Math.abs(responses[i].rating - responses[i - 1].rating)).toBeLessThanOrEqual(
                MAX_STEP + 100,
            );
        }
        expect(responses[responses.length - 1].rating).toBeGreaterThan(1500);
    });
});

describe('the puzzle pack', () => {
    const typed = pack as unknown as AssessmentPack;

    it('takes only middlegame puzzles: move 15 on, more than six pieces', () => {
        for (const area of AREAS) {
            for (const entry of typed[area]) {
                const [board, side, , , , fullmove] = entry[1].split(' ');
                const solverMove = side === 'w' ? Number(fullmove) : Number(fullmove) + 1;
                expect(solverMove).toBeGreaterThanOrEqual(15);
                expect((board.match(/[nbrqNBRQ]/g) ?? []).length).toBeGreaterThan(6);
            }
        }
    });

    it('has puzzles across the whole rating range in every area, three moves at most', () => {
        for (const area of AREAS) {
            const ratings = typed[area].map((entry) => entry[3]);
            expect(Math.min(...ratings)).toBeLessThan(500);
            expect(Math.max(...ratings)).toBeGreaterThan(2400);
            for (const entry of typed[area]) {
                expect(toPuzzle(area, entry).solverMoves).toBeLessThanOrEqual(3);
            }
        }
    });

    it('never gives the same puzzle twice', () => {
        const ids = AREAS.flatMap((area) => typed[area].map((entry) => entry[0]));
        expect(new Set(ids).size).toBe(ids.length);
        const first = pickPuzzle(typed, 'themes', 800, [], () => 0);
        const second = pickPuzzle(typed, 'themes', 800, [first?.id ?? ''], () => 0);
        expect(first).toBeDefined();
        expect(second?.id).not.toBe(first?.id);
    });

    it('gives a puzzle its Dojoer median time, or the pack curve without one', () => {
        const [id, fen, moves, rating] = typed.themes[0];
        expect(toPuzzle('themes', [id, fen, moves, rating, 17.5]).referenceSeconds).toBe(17.5);
        const fromCurve = toPuzzle('themes', [id, fen, moves, rating], {
            moveMs: 6000,
            doubleEvery: 400,
        });
        expect(fromCurve.referenceSeconds).toBeCloseTo(
            6 * fromCurve.solverMoves * 2 ** ((fromCurve.rating - 1500) / 400),
        );
    });
});

describe('reported ratings', () => {
    it('never reports above the ceiling, however many hard puzzles are solved fast', () => {
        const responses: AssessmentResponse[] = AREA_ORDER.map((area, index) => ({
            area,
            puzzleId: `top-${index}`,
            rating: 2500,
            solverMoves: 2,
            solved: true,
            seconds: 1,
        }));
        const result = estimate(responses);
        expect(result.overall.rating).toBe(MAX_REPORTED_RATING);
        for (const area of AREAS) {
            expect(result.areas[area].rating).toBeLessThanOrEqual(MAX_REPORTED_RATING);
        }
    });

    it('never reports a rating below the floor, even after missing everything', () => {
        const responses: AssessmentResponse[] = AREA_ORDER.map((area, index) => ({
            area,
            puzzleId: `miss-${index}`,
            rating: 400,
            solverMoves: 1,
            solved: false,
            seconds: 5,
        }));
        const result = estimate(responses);
        expect(result.overall.rating).toBeGreaterThanOrEqual(MIN_REPORTED_RATING);
        for (const area of AREAS) {
            expect(result.areas[area].rating).toBeGreaterThanOrEqual(MIN_REPORTED_RATING);
        }
    });
});

describe('cohorts', () => {
    // The prod cohorts on Dec 18, 2026 (3 or more Forger players). The raw medians are
    // out of order: 1500-1600 sits below 1200-1300.
    const live: [string, number, number | null][] = [
        ['500-600', 7, 1427],
        ['600-700', 3, 1555],
        ['700-800', 4, 1860],
        ['900-1000', 3, 1694],
        ['1000-1100', 3, 1748],
        ['1100-1200', 4, 1897],
        ['1200-1300', 6, 2042],
        ['1400-1500', 3, 2068],
        ['1500-1600', 6, 1869],
        ['1700-1800', 4, 2346],
        ['1800-1900', 5, 2443],
        ['1900-2000', 3, null],
    ];
    const prod = cohortRows(
        live.map(([cohort, players, tactics]) => ({
            cohort,
            players,
            median: { tactics, openings: null, endgames: null },
        })),
    );
    const rating = (cohort: string) => prod.find((row) => row.cohort === cohort)?.overall;

    it('gives every Dojo cohort a rating on one rising line', () => {
        expect(prod[0].cohort).toBe('0-300');
        expect(prod.at(-1)?.cohort).toBe('2400+');
        const values = prod.map((row) => row.overall ?? 0);
        values.slice(1).forEach((value, i) => expect(value).toBeGreaterThan(values[i]));
        expect(rating('1500-1600')).toBeGreaterThan(rating('1200-1300') ?? Infinity);
        // A cohort with no Middlegames median still gets a rating, and its player count.
        expect(prod.find((row) => row.cohort === '1900-2000')?.players).toBe(3);
        expect(prod.find((row) => row.cohort === '2000-2100')?.players).toBe(0);
    });

    it("pins the top cohort at the test's best result", () => {
        expect(rating('2400+')).toBe(TOP_COHORT_RATING);
        expect(closestCohort(prod, 2600)?.cohort).toBe('2400+');
        expect(closestCohort(prod, 2000)?.cohort).toBe('1300-1400');
    });

    it('falls back to a default slope, and to no rows without data', () => {
        expect(cohortRows([])).toEqual([]);
        const one = cohortRows([
            {
                cohort: '1000-1100',
                players: 5,
                median: { tactics: 1800, openings: null, endgames: null },
            },
        ]);
        expect(one.at(-1)?.overall).toBe(TOP_COHORT_RATING);
        expect(one.find((row) => row.cohort === '1000-1100')?.overall).toBe(1816);
    });

    it('places a rating between cohorts, or above or below them all', () => {
        const between = placeAmongCohorts(prod, 2000);
        expect(between.below?.cohort).toBe('1300-1400');
        expect(between.above?.cohort).toBe('1400-1500');
        const top = placeAmongCohorts(prod, 2700);
        expect(top.below?.cohort).toBe('2400+');
        expect(top.above).toBeUndefined();
        const bottom = placeAmongCohorts(prod, 1000);
        expect(bottom.below).toBeUndefined();
        expect(bottom.above?.cohort).toBe('0-300');
    });
});
