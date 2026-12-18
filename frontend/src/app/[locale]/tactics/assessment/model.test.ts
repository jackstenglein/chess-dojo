import { describe, expect, it } from 'vitest';
import { closestCohort, cohortRows, placeAmongCohorts } from './cohorts';
import {
    Area,
    AREA_ORDER,
    AREAS,
    AssessmentResponse,
    estimate,
    FIRST_PUZZLE_RATING,
    MAX_STEP,
    MIN_REPORTED_RATING,
    nextPuzzleRating,
    PUZZLES_PER_AREA,
    referenceSeconds,
    solveChance,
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
    area: Area = 'middlegame',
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
    it('gives five puzzles in each area, one area after another', () => {
        expect(TOTAL_PUZZLES).toBe(15);
        for (const area of AREAS) {
            expect(AREA_ORDER.filter((entry) => entry === area)).toHaveLength(PUZZLES_PER_AREA);
        }
        expect(AREA_ORDER.slice(0, 3)).toEqual(['opening', 'middlegame', 'endgame']);
    });
});

describe('speedBonus', () => {
    it('adds the full range at twice the reference speed and takes it off at half', () => {
        expect(speedBonus(10, 20)).toBeCloseTo(SPEED_RANGE);
        expect(speedBonus(40, 20)).toBeCloseTo(-SPEED_RANGE);
        expect(speedBonus(20, 20)).toBeCloseTo(0);
    });

    it('stops at the range however fast or slow', () => {
        expect(speedBonus(0, 20)).toBe(SPEED_RANGE);
        expect(speedBonus(600, 20)).toBe(-SPEED_RANGE);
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

describe('estimate', () => {
    it('starts every area at the prior with no answers', () => {
        const result = estimate([]);
        expect(result.overall.rating).toBe(1200);
        for (const area of AREAS) {
            expect(result.areas[area].rating).toBe(1200);
        }
    });

    it('rates two visitors with the same answers and times the same', () => {
        const a = [answer(800, true, 4, 'opening'), answer(1000, false, 30, 'middlegame')];
        const b = a.map((response) => ({ ...response, puzzleId: `${response.puzzleId}-other` }));
        expect(estimate(a)).toEqual(estimate(b));
    });

    it('rates a fast solve above a slow solve, and a slow solve above a miss', () => {
        const typical = referenceSeconds(800, 1);
        const rate = (solved: boolean, seconds: number) =>
            estimate([answer(800, solved, seconds)]).areas.middlegame.rating;
        expect(rate(true, typical / 2)).toBeGreaterThan(rate(true, typical));
        expect(rate(true, typical)).toBeGreaterThan(rate(true, typical * 2));
        expect(rate(true, typical * 2)).toBeGreaterThan(rate(false, typical));
    });

    it('measures speed against how long Dojoers took on the same puzzle', () => {
        // Dojoers took 30 seconds on this one, far more than the curve gives it.
        const slowPuzzle = { ...answer(800, true, 20), referenceSeconds: 30 };
        const curveOnly = answer(800, true, 20);
        expect(estimate([slowPuzzle]).areas.middlegame.rating).toBeGreaterThan(
            estimate([curveOnly]).areas.middlegame.rating,
        );
    });

    it('moves the area that was answered most, and the others a little with it', () => {
        const responses = [
            answer(1400, true, 10, 'endgame'),
            answer(1600, true, 12, 'endgame'),
            answer(1800, true, 15, 'endgame'),
        ];
        const result = estimate(responses);
        expect(result.areas.endgame.rating).toBeGreaterThan(result.areas.opening.rating);
        expect(result.areas.opening.rating).toBeGreaterThan(1200);
        expect(result.areas.opening.rating).toEqual(result.areas.middlegame.rating);
    });

    it('tells a strong endgame player from a weak opening player', () => {
        const responses = [
            ...[900, 1000, 1100, 1200, 1300].map((rating) => answer(rating, false, 40, 'opening')),
            ...[1500, 1600, 1700, 1800, 1900].map((rating) => answer(rating, true, 20, 'endgame')),
        ];
        const result = estimate(responses);
        expect(result.areas.endgame.rating - result.areas.opening.rating).toBeGreaterThan(400);
        expect(result.overall.rating).toBeGreaterThan(result.areas.opening.rating);
        expect(result.overall.rating).toBeLessThan(result.areas.endgame.rating);
    });

    it('narrows the estimate as answers come in', () => {
        const few = estimate([answer(1000, true, 20)]).areas.middlegame.sd;
        const many = estimate(
            [1000, 1100, 1200, 1300, 1400].map((rating) => answer(rating, true, 20)),
        ).areas.middlegame.sd;
        expect(many).toBeLessThan(few);
    });
});

describe('nextPuzzleRating', () => {
    it('gives everyone the same easy first puzzle', () => {
        expect(nextPuzzleRating([])).toBe(FIRST_PUZZLE_RATING);
    });

    it('steps up after a fast solve and down after a miss, never by more than MAX_STEP', () => {
        const up = nextPuzzleRating([answer(800, true, 2, 'opening')]);
        const down = nextPuzzleRating([answer(800, false, 20, 'opening')]);
        expect(up).toBeGreaterThan(800);
        expect(up).toBeLessThanOrEqual(800 + MAX_STEP);
        expect(down).toBeLessThan(800);
        expect(down).toBeGreaterThanOrEqual(800 - MAX_STEP);
    });

    it('gives a faster solver a harder next puzzle than a slower one', () => {
        const fast = nextPuzzleRating([answer(1200, true, 8, 'opening')]);
        const slow = nextPuzzleRating([answer(1200, true, 60, 'opening')]);
        expect(fast).toBeGreaterThan(slow);
    });
});

describe('a whole test', () => {
    it('lands close to the true ratings of simulated visitors', () => {
        const errors: number[] = [];
        for (const level of [700, 1200, 1700, 2200]) {
            for (let seed = 1; seed <= 12; seed++) {
                const result = estimate(
                    simulate({ opening: level, middlegame: level, endgame: level }, seed),
                );
                errors.push(Math.abs(result.overall.rating - level));
            }
        }
        const mean = errors.reduce((sum, error) => sum + error, 0) / errors.length;
        expect(mean).toBeLessThan(150);
    });

    it('never moves the puzzle rating by more than MAX_STEP', () => {
        const responses = simulate({ opening: 2300, middlegame: 2300, endgame: 2300 }, 7);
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

    it('takes opening puzzles only from before move 15 of the game', () => {
        for (const entry of typed.opening) {
            const [, side, , , , fullmove] = entry[1].split(' ');
            const solverMove = side === 'w' ? Number(fullmove) : Number(fullmove) + 1;
            expect(solverMove).toBeLessThan(15);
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
        const first = pickPuzzle(typed, 'opening', 800, [], () => 0);
        const second = pickPuzzle(typed, 'opening', 800, [first?.id ?? ''], () => 0);
        expect(first).toBeDefined();
        expect(second?.id).not.toBe(first?.id);
    });

    it('gives a puzzle its Dojoer median time, or the pack curve without one', () => {
        const [id, fen, moves, rating] = typed.opening[0];
        expect(toPuzzle('opening', [id, fen, moves, rating, 17.5]).referenceSeconds).toBe(17.5);
        const fromCurve = toPuzzle('opening', [id, fen, moves, rating], {
            moveMs: 6000,
            doubleEvery: 400,
        });
        expect(fromCurve.referenceSeconds).toBeCloseTo(
            6 * fromCurve.solverMoves * 2 ** ((fromCurve.rating - 1500) / 400),
        );
    });
});

describe('reported ratings', () => {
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
    it('finds the cohort whose Forger medians are closest', () => {
        const rows = cohortRows([
            {
                cohort: '800-900',
                players: 20,
                median: { tactics: 1100, openings: 1000, endgames: null },
            },
            {
                cohort: '1400-1500',
                players: 12,
                median: { tactics: 1600, openings: 1500, endgames: 1550 },
            },
        ]);
        expect(rows[0].overall).toBe(1050);
        expect(rows[0].medians.middlegame).toBe(1100);
        expect(closestCohort(rows, 1450)?.cohort).toBe('1400-1500');
        expect(closestCohort([], 1450)).toBeUndefined();
    });

    // The prod cohorts when the test went to beta, with 3 or more Forger players.
    const prod = cohortRows([
        {
            cohort: '500-600',
            players: 7,
            median: { tactics: 1412, openings: 1482, endgames: 1134 },
        },
        {
            cohort: '900-1000',
            players: 4,
            median: { tactics: 1718, openings: 1643, endgames: 1484 },
        },
        {
            cohort: '1200-1300',
            players: 4,
            median: { tactics: 2042, openings: 1892, endgames: 1788 },
        },
        {
            cohort: '1400-1500',
            players: 3,
            median: { tactics: 2068, openings: null, endgames: null },
        },
        {
            cohort: '1500-1600',
            players: 5,
            median: { tactics: 1690, openings: null, endgames: 1885 },
        },
        {
            cohort: '1800-1900',
            players: 3,
            median: { tactics: null, openings: 2522, endgames: null },
        },
    ]);

    it('compares a cohort only when it has medians in two areas', () => {
        expect(prod.map((row) => row.overall)).toEqual([1343, 1615, 1907, null, 1788, null]);
        // A single opening median of 2522 once made a 2300 player "closest" to 1800-1900.
        expect(closestCohort(prod, 2300)?.cohort).toBe('1200-1300');
    });

    it('places a rating between cohorts, or above or below them all', () => {
        const between = placeAmongCohorts(prod, 1700);
        expect(between.below?.cohort).toBe('900-1000');
        expect(between.above?.cohort).toBe('1500-1600');
        const top = placeAmongCohorts(prod, 2300);
        expect(top.below?.cohort).toBe('1200-1300');
        expect(top.above).toBeUndefined();
        const bottom = placeAmongCohorts(prod, 900);
        expect(bottom.below).toBeUndefined();
        expect(bottom.above?.cohort).toBe('500-600');
    });
});
