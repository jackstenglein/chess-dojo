import { describe, expect, it } from 'vitest';
import { toRow } from './events';
import { buildStats, EventRow, lastDays } from './statsCore';

const NOW = new Date('2026-12-25T12:00:00.000Z');
const row = (username: string, day: string, event: Partial<EventRow>): EventRow => ({
    username,
    day,
    at: `${day}T10:00:00.000Z`,
    type: 'open',
    ...event,
});
const puzzle = (username: string, day: string, event: Partial<EventRow>) =>
    row(username, day, { type: 'puzzle', drill: 'puzzles', level: 1, puzzleId: 'p1', ...event });

describe('lastDays', () => {
    it('ends today, across a year', () => {
        expect(lastDays(3, new Date('2027-01-01T00:30:00Z'))).toEqual([
            '2026-12-30',
            '2026-12-31',
            '2027-01-01',
        ]);
    });
});

describe('buildStats', () => {
    it('adds up players, puzzles, sets and time', () => {
        const stats = buildStats(
            [
                row('a', '2026-12-24', {}),
                row('a', '2026-12-25', { type: 'time', drill: 'puzzles', ms: 90_000 }),
                row('b', '2026-12-25', { type: 'time', drill: 'puzzles', ms: 30_000 }),
                puzzle('a', '2026-12-24', { result: 'solved', ms: 3000, misses: 0, hint: false }),
                puzzle('a', '2026-12-25', { result: 'solved', ms: 9000, peeks: 1 }),
                puzzle('b', '2026-12-25', { result: 'skipped', ms: 100 }),
                puzzle('b', '2026-12-25', { drill: 'resource', level: 6, result: 'missed' }),
                row('a', '2026-12-25', { type: 'setStart', drill: 'puzzles' }),
                row('a', '2026-12-25', { type: 'setEnd', drill: 'puzzles', cleared: true }),
                row('a', '2026-12-25', { type: 'analyze', drill: 'resource' }),
            ],
            7,
            NOW,
        );
        expect(stats).toMatchObject({ players: 2, returning: 1, puzzles: 4, minutes: 2 });
        expect(stats.daily).toHaveLength(7);
        expect(stats.daily[5]).toEqual({
            date: '2026-12-24',
            players: 1,
            puzzles: 1,
            minutes: 0,
        });
        expect(stats.daily[6]).toMatchObject({ players: 2, puzzles: 3, minutes: 2 });
        const [blindfold, resource] = stats.drills;
        expect(blindfold).toMatchObject({
            players: 2,
            puzzles: 3,
            solved: 2,
            clean: 1,
            skipped: 1,
            medianMs: 9000,
            setsStarted: 1,
            setsCleared: 1,
        });
        expect(blindfold.levels[0].puzzles).toBe(3);
        expect(resource).toMatchObject({ players: 2, puzzles: 1, solved: 0, analyzed: 1 });
        expect(resource.levels[5].puzzles).toBe(1);
    });

    it('lists the puzzles missed most, once they have enough tries', () => {
        const tries = (puzzleId: string, failed: number, solved: number) => [
            ...Array.from({ length: failed }, () =>
                puzzle('a', '2026-12-25', { puzzleId, result: 'missed', rating: 900 }),
            ),
            ...Array.from({ length: solved }, () =>
                puzzle('a', '2026-12-25', { puzzleId, result: 'solved', rating: 900 }),
            ),
        ];
        const stats = buildStats(
            [
                ...tries('half', 2, 2),
                ...tries('all', 3, 0),
                ...tries('few', 2, 0),
                ...tries('ok', 0, 5),
            ],
            7,
            NOW,
        );
        expect(stats.hardest.map((p) => p.puzzleId)).toEqual(['all', 'half']);
        expect(stats.hardest[1]).toMatchObject({ tries: 4, failed: 2, rating: 900 });
    });

    it('is empty without events', () => {
        const stats = buildStats([], 30, NOW);
        expect(stats).toMatchObject({ players: 0, puzzles: 0, minutes: 0, hardest: [] });
        expect(stats.drills[0].medianMs).toBe(0);
    });
});

describe('toRow', () => {
    const event = { id: '6f0c8a3e-1111-4222-8333-444455556666', type: 'open' as const };
    it('files an event under the day it happened', () => {
        expect(toRow({ ...event, at: '2026-12-24T23:59:00Z' }, 'a', NOW)).toEqual({
            type: 'open',
            at: '2026-12-24T23:59:00.000Z',
            username: 'a',
            day: '2026-12-24',
            sk: `a#${event.id}`,
        });
    });
    it.each(['2027-06-01T00:00:00Z', '2020-01-01T00:00:00Z'])('does not trust %s', (at) => {
        expect(toRow({ ...event, at }, 'a', NOW).day).toBe('2026-12-25');
    });
});
