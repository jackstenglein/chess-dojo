import { describe, expect, it } from 'vitest';
import {
    firstTries,
    fitTimeCurve,
    ForgerAttempt,
    MAX_THINK_MS,
    PuzzleStatsCollector,
} from './puzzleStatsCore';

function attempt(
    id: string,
    ok: number,
    total: number,
    extra: Partial<NonNullable<ForgerAttempt[5]>> = {},
    rating = 1500,
): ForgerAttempt {
    return ['fork', rating, ok, total, id, { total, n: 1, ...extra }];
}

describe('firstTries', () => {
    it('keeps only the first meeting with each puzzle, across sessions', () => {
        const tries = firstTries({
            sessions: [
                { attempts: [attempt('a', 0, 20000), attempt('b', 1, 8000)] },
                { attempts: [attempt('a', 1, 5000)] },
            ],
        });
        expect(tries.map((t) => [t.id, t.solved])).toEqual([
            ['a', false],
            ['b', true],
        ]);
    });

    it('takes hidden-page time off and drops walk-aways', () => {
        const tries = firstTries({
            sessions: [
                {
                    attempts: [
                        attempt('a', 1, 70000, { idle: 60000 }),
                        attempt('b', 1, MAX_THINK_MS + 1),
                    ],
                },
            ],
        });
        expect(tries).toEqual([{ id: 'a', rating: 1500, solved: true, ms: 10000, moves: 1 }]);
    });

    it('counts a solve after looking at the solution as a miss', () => {
        const [only] = firstTries({
            sessions: [{ attempts: [attempt('a', 1, 9000, { sol: 1 })] }],
        });
        expect(only.solved).toBe(false);
    });

    it('reads old attempts without detail from their ms', () => {
        const [only] = firstTries({
            sessions: [{ attempts: [['fork', 900, 1, 7000, 'a', null]] }],
        });
        expect(only).toEqual({ id: 'a', rating: 900, solved: true, ms: 7000, moves: undefined });
    });
});

describe('PuzzleStatsCollector', () => {
    it('gives each puzzle its players, first-try solves and median solve time', () => {
        const collector = new PuzzleStatsCollector();
        collector.add({ sessions: [{ attempts: [attempt('a', 1, 10000)] }] });
        collector.add({ sessions: [{ attempts: [attempt('a', 1, 20000)] }] });
        collector.add({ sessions: [{ attempts: [attempt('a', 0, 5000)] }] });
        collector.add({ sessions: [] });
        expect(collector.players).toBe(3);
        expect(collector.puzzles()).toEqual({ a: [3, 2, 15000] });
        expect(collector.puzzles(4)).toEqual({});
    });
});

describe('fitTimeCurve', () => {
    it('recovers the doubling from band medians', () => {
        const bands = [700, 1100, 1500, 1900].map((rating) => ({
            rating,
            msPerMove: 8000 * 2 ** ((rating - 1500) / 500),
            solves: 100,
        }));
        expect(fitTimeCurve(bands)).toEqual({ moveMs: 8000, doubleEvery: 500 });
    });

    it('gives up with too few bands or times that do not grow', () => {
        expect(fitTimeCurve([])).toBeUndefined();
        const flat = [800, 1200, 1600].map((rating) => ({ rating, msPerMove: 9000, solves: 50 }));
        expect(fitTimeCurve(flat)).toBeUndefined();
    });
});
