import { describe, expect, it } from 'vitest';
import { REMOVED_ROW, tallyVotes, VoteRow } from './votes';

const row = (puzzleId: string, username: string, vote: 1 | -1): VoteRow => ({
    puzzleId,
    username,
    vote,
    key: 'fork',
    rating: 1200,
    updatedAt: '2026-12-09T00:00:00.000Z',
});

describe('tallyVotes', () => {
    it('adds up votes per puzzle and picks out the caller’s own', () => {
        const out = tallyVotes(
            [row('a', 'x', 1), row('a', 'y', 1), row('a', 'z', -1), row('b', 'x', -1)],
            'x',
        );
        expect(out.puzzles).toEqual([
            { puzzleId: 'a', key: 'fork', rating: 1200, up: 2, down: 1 },
            { puzzleId: 'b', key: 'fork', rating: 1200, up: 0, down: 1 },
        ]);
        expect(out.mine).toEqual({ a: 1, b: -1 });
        expect(out.removed).toEqual([]);
    });

    it('lists removed puzzles and leaves them out of the totals', () => {
        const removal: VoteRow = {
            ...row('b', REMOVED_ROW, -1),
            vote: 0,
            removedBy: 'admin',
        };
        const out = tallyVotes([row('a', 'x', 1), row('b', 'x', -1), removal], 'x');
        expect(out.puzzles).toEqual([{ puzzleId: 'a', key: 'fork', rating: 1200, up: 1, down: 0 }]);
        expect(out.mine).toEqual({ a: 1, b: -1 });
        expect(out.removed).toEqual([
            {
                puzzleId: 'b',
                key: 'fork',
                rating: 1200,
                removedAt: '2026-12-09T00:00:00.000Z',
                removedBy: 'admin',
            },
        ]);
    });

    it('returns nothing when there are no votes', () => {
        expect(tallyVotes([], 'x')).toEqual({ puzzles: [], mine: {}, removed: [] });
    });
});
