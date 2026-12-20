import { describe, expect, it } from 'vitest';
import { cohortRatings, MIN_COHORT_PLAYERS } from './cohortRatings';

function row(cohort: string | undefined, tactics: number | null, endgames: number | null = null) {
    const track = (rating: number | null) => ({ solved: 0, rating, rank: '' });
    return {
        cohort,
        tracks: { tactics: track(tactics), openings: track(null), endgames: track(endgames) },
    };
}

describe('cohortRatings', () => {
    it('gives the median of each tab per cohort, in cohort order', () => {
        const rows = [
            ...[1500, 1400, 1300, 1200, 1100].map((rating) => row('1200-1300', rating, 900)),
            ...[900, 1000, 1100, 1200, 1300, 1400].map((rating) => row('800-900', rating)),
        ];
        const result = cohortRatings(rows);
        expect(result.map((entry) => entry.cohort)).toEqual(['800-900', '1200-1300']);
        expect(result[0]).toEqual({
            cohort: '800-900',
            players: 6,
            median: { tactics: 1150, openings: null, endgames: null },
        });
        expect(result[1].median).toEqual({ tactics: 1300, openings: null, endgames: 900 });
    });

    it('leaves out cohorts with too few rated players and rows without a cohort', () => {
        const rows = [
            ...Array.from({ length: MIN_COHORT_PLAYERS - 1 }, () => row('1000-1100', 1200)),
            row('1000-1100', null),
            ...Array.from({ length: 10 }, () => row(undefined, 1200)),
        ];
        expect(cohortRatings(rows)).toEqual([]);
    });
});
