import { describe, expect, it } from 'vitest';
import { BY_RANK, LeaderSort, nextSort, RankedLeader, sortLeaders } from './leaderSort';

const leader = (rank: number, fields: Partial<RankedLeader>): RankedLeader => ({
    username: `u${rank}`,
    displayName: `u${rank}`,
    cohort: '1500-1600',
    rating: 2000,
    points: 0,
    correct: 6,
    total: 8,
    ms: 60_000,
    finished: '2026-12-28',
    rank,
    ...fields,
});

const leaders = [
    leader(1, { displayName: 'jesse', cohort: '900-1000', rating: 2200, correct: 7, ms: 90_000 }),
    leader(2, { displayName: 'DeepRuiz', cohort: '2400+', ms: 30_000, finished: undefined }),
    leader(3, { displayName: 'HelloKostya', cohort: '1800-1900', finished: '2026-12-29' }),
    leader(4, { displayName: 'Castle', rating: 1500, correct: 8, ms: 40_000 }),
];

const order = (sort: LeaderSort) => sortLeaders(leaders, sort).map(({ rank }) => rank);

describe('sortLeaders', () => {
    it.each<[LeaderSort['column'], number[], number[]]>([
        ['name', [4, 2, 3, 1], [1, 3, 2, 4]],
        ['cohort', [1, 4, 3, 2], [2, 3, 4, 1]],
        ['score', [2, 3, 1, 4], [4, 1, 2, 3]],
        ['time', [2, 4, 3, 1], [1, 3, 4, 2]],
        ['date', [1, 4, 3, 2], [3, 1, 4, 2]],
        ['rating', [4, 2, 3, 1], [1, 2, 3, 4]],
    ])('sorts by %s', (column, up, down) => {
        expect(order({ column, descending: false })).toEqual(up);
        expect(order({ column, descending: true })).toEqual(down);
    });

    it('sorts all days by the number solved and by the share', () => {
        const lifetime = [
            leader(1, { correct: 23, total: 24 }),
            leader(2, { correct: 60, total: 80 }),
            leader(3, { correct: 24, total: 40 }),
        ];
        const by = (column: LeaderSort['column']) =>
            sortLeaders(lifetime, nextSort(BY_RANK, column)).map(({ rank }) => rank);
        expect(by('solved')).toEqual([2, 3, 1]);
        expect(by('percent')).toEqual([1, 2, 3]);
    });

    it('leaves the given list as it is', () => {
        order({ column: 'time', descending: false });
        expect(leaders.map(({ rank }) => rank)).toEqual([1, 2, 3, 4]);
    });
});

describe('nextSort', () => {
    it('shows the best of a new column first and turns around after that', () => {
        const score = nextSort(BY_RANK, 'score');
        expect(score).toEqual({ column: 'score', descending: true });
        expect(nextSort(score, 'score')).toEqual({ column: 'score', descending: false });
        expect(nextSort(score, 'time')).toEqual({ column: 'time', descending: false });
    });
});
