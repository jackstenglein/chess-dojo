import { describe, expect, it, vi } from 'vitest';

// The service keeps its data in memory in these tests, as it does locally.
vi.hoisted(() => {
    process.env.WC_LIVE_STORE = 'memory';
});

import { getPlayed, recordPlayed } from './database';

describe('recordPlayed', () => {
    it('records a long game in one go', async () => {
        // Game 3 of the match ran past 130 plies. Written as one update, that
        // went over DynamoDB's 4 KB limit on update expressions.
        await recordPlayed('long-game', 1, 200, '2026-12-01T12:00:00.000Z');
        const played = await getPlayed('long-game');
        expect(Object.keys(played)).toHaveLength(200);
        expect(played[200]).toBe('2026-12-01T12:00:00.000Z');
    });

    it('keeps the time a move was first seen', async () => {
        await recordPlayed('kept', 1, 2, '2026-12-01T12:00:00.000Z');
        await recordPlayed('kept', 1, 3, '2026-12-01T13:00:00.000Z');
        const played = await getPlayed('kept');
        expect(played[2]).toBe('2026-12-01T12:00:00.000Z');
        expect(played[3]).toBe('2026-12-01T13:00:00.000Z');
    });
});
