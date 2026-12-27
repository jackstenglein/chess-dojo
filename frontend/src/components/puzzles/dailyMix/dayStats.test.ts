import { describe, expect, it } from 'vitest';
import { dayStats } from './dayStats';

const leader = (correct: number, total: number, ms: number) => ({
    username: ms > 500_000 ? 'slow' : 'fast',
    displayName: '',
    cohort: '',
    points: 0,
    rating: 0,
    correct,
    total,
    ms,
});

describe('dayStats', () => {
    it('averages over sets, not players', () => {
        expect(dayStats([leader(20, 24, 900_000), leader(4, 8, 300_000)])).toEqual({
            players: 2,
            sets: 4,
            solved: 24,
            score: 6,
            ms: 300_000,
        });
    });

    it('is all zero without players', () => {
        expect(dayStats([])).toEqual({ players: 0, sets: 0, solved: 0, score: 0, ms: 0 });
    });
});
