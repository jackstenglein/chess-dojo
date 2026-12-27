import {
    createDailyMixCommentSchema,
    DailyMixComment,
    reactToDailyMixCommentSchema,
    sortDailyMixComments,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMixComments';
import { expect, it } from 'vitest';

const set = { date: '2026-12-27', level: 'easy' };

function comment(id: string, day: number, upvotes: number): DailyMixComment {
    const reaction = (i: number) => ({ displayName: '', upvoted: i < upvotes, types: ['👍'] });
    return {
        id,
        username: 'a',
        displayName: 'A',
        cohort: '',
        text: id,
        createdAt: `2026-12-${day}T00:00:00.000Z`,
        // Someone who only reacted does not count as an upvote.
        reactions: Object.fromEntries([0, 1, 2, 3].map((i) => [`u${i}`, reaction(i)])),
    };
}

it('puts the most upvoted comments first, then the newest', () => {
    const list = [comment('old', 27, 0), comment('top', 27, 3), comment('new', 29, 0)];
    expect(sortDailyMixComments([...list, comment('good', 28, 1)]).map((c) => c.id)).toEqual([
        'top',
        'good',
        'new',
        'old',
    ]);
});

it('does not take empty or very long comments', () => {
    const ok = (text: string) => createDailyMixCommentSchema.safeParse({ ...set, text }).success;
    expect([ok('Nice!'), ok('  \n '), ok('x'.repeat(2000)), ok('x'.repeat(2001))]).toEqual([
        true,
        false,
        true,
        false,
    ]);
});

it('only takes reactions from the list', () => {
    const id = '7b1f3c0e-2a55-4c7e-9d0a-1f2e3d4c5b6a';
    const ok = (type: string) =>
        reactToDailyMixCommentSchema.safeParse({ ...set, id, upvoted: true, types: [type] })
            .success;
    expect([ok('👍'), ok(':Mate:'), ok('any text')]).toEqual([true, true, false]);
});
