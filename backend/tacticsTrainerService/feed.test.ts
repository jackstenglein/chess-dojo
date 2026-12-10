import { TacticsForgerSummary } from '@jackstenglein/chess-dojo-common/src/tacticsTrainer/api';
import { describe, expect, it } from 'vitest';
import { feedEvents, milestoneEvents } from './feed';

const track = (rank: string) => ({ solved: 0, rating: null, rank });
const summary = (
    setsCleared: number,
    ranks: [string, string, string],
    recentClears: TacticsForgerSummary['recentClears'] = [],
): TacticsForgerSummary => ({
    solved: 0,
    setsCleared,
    stars: 0,
    attempts: 0,
    accuracy: null,
    avgMs: null,
    xp: 0,
    tracks: { tactics: track(ranks[0]), openings: track(ranks[1]), endgames: track(ranks[2]) },
    recentClears,
});
const G = 'Grasshopper';
const clear = (set: number, at: number) => ({
    name: 'Forks',
    track: 'tactics' as const,
    set,
    stars: 2,
    accuracy: 0.9,
    at,
});
const T0 = Date.parse('2026-12-09T12:00:00.000Z');

describe('feedEvents', () => {
    it('posts new set clears and rank-ups since the last save', () => {
        const before = summary(3, [G, G, G], [clear(3, T0 - 1000)]);
        const after = summary(
            5,
            ['Jester', G, G],
            [clear(3, T0 - 1000), clear(4, T0 + 10), clear(5, T0 + 20)],
        );
        expect(feedEvents(before, after, new Date(T0).toISOString(), T0 + 30)).toEqual([
            { type: 'set', name: 'Forks', track: 'tactics', set: 4, stars: 2, accuracy: 0.9 },
            { type: 'set', name: 'Forks', track: 'tactics', set: 5, stars: 2, accuracy: 0.9 },
            { type: 'rank', track: 'tactics', rank: 'Jester' },
        ]);
    });

    it('posts nothing when the numbers did not change', () => {
        const s = summary(4, [G, G, G], [clear(4, T0 + 10)]);
        expect(feedEvents(s, s, new Date(T0 + 50).toISOString(), T0 + 60)).toEqual([]);
    });

    it('on a first save, posts only recent clears and no ranks', () => {
        const after = summary(40, ['Monk', G, G], [clear(1, T0 - 864e5), clear(40, T0 - 1000)]);
        expect(feedEvents(undefined, after, undefined, T0)).toEqual([
            { type: 'set', name: 'Forks', track: 'tactics', set: 40, stars: 2, accuracy: 0.9 },
        ]);
    });
});

describe('milestoneEvents', () => {
    it('posts a tier once both its puzzles and sets are reached', () => {
        expect(
            milestoneEvents(
                { solved: 19000, setsCleared: 4900 },
                { solved: 52000, setsCleared: 5100 },
            ),
        ).toEqual([
            { type: 'milestone', stat: 'both', tier: 'Pebble', value: 20000 },
            { type: 'milestone', stat: 'both', tier: 'Wood', value: 50000 },
        ]);
    });

    it('waits for the other total', () => {
        expect(
            milestoneEvents(
                { solved: 19000, setsCleared: 1500 },
                { solved: 21000, setsCleared: 1900 },
            ),
        ).toEqual([]);
        expect(
            milestoneEvents(
                { solved: 21000, setsCleared: 1900 },
                { solved: 21000, setsCleared: 2000 },
            ),
        ).toEqual([{ type: 'milestone', stat: 'both', tier: 'Pebble', value: 20000 }]);
    });

    it('posts nothing going down or staying put', () => {
        expect(
            milestoneEvents(
                { solved: 21000, setsCleared: 3000 },
                { solved: 19000, setsCleared: 3000 },
            ),
        ).toEqual([]);
    });
});
