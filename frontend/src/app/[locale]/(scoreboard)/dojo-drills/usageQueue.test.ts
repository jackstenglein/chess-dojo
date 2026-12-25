import { DojoDrillsEvent } from '@jackstenglein/chess-dojo-common/src/dojoDrills/api';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UsageQueue } from './usageQueue';

describe('UsageQueue', () => {
    beforeEach(() => localStorage.clear());

    it('sends what was added once', async () => {
        const send = vi.fn((_: DojoDrillsEvent[]) => Promise.resolve());
        const queue = new UsageQueue('a', send);
        queue.add({ type: 'open' });
        queue.add({ type: 'puzzle', drill: 'puzzles', level: 2, result: 'solved', ms: 900 });
        await queue.flush();
        await queue.flush();
        expect(send).toHaveBeenCalledTimes(1);
        expect(send.mock.calls[0][0].map((e) => e.type)).toEqual(['open', 'puzzle']);
        expect(queue.size).toBe(0);
    });

    it('ignores what is not an event', () => {
        const queue = new UsageQueue('a', () => Promise.resolve());
        for (const bad of [undefined, null, 'open', { type: 'other' }, { type: 'puzzle', ms: -1 }])
            queue.add(bad);
        expect(queue.size).toBe(0);
    });

    it('keeps what could not be sent for the next visit of the same member', async () => {
        const queue = new UsageQueue('a', () => Promise.reject(new Error('offline')));
        queue.add({ type: 'open' });
        await queue.flush();
        expect(queue.size).toBe(1);

        const other = new UsageQueue('b', () => Promise.resolve());
        expect(other.size).toBe(0);
        const send = vi.fn((_: DojoDrillsEvent[]) => Promise.resolve());
        await new UsageQueue('a', send).flush();
        expect(send).toHaveBeenCalledTimes(1);
        expect(queue.size).toBe(0);
    });

    it('sends many events in batches and keeps those added meanwhile', async () => {
        const sizes: number[] = [];
        const queue: UsageQueue = new UsageQueue('a', (events) => {
            if (sizes.length === 0) queue.add({ type: 'listen' });
            sizes.push(events.length);
            return Promise.resolve();
        });
        for (let i = 0; i < 30; i++) queue.add({ type: 'drill', drill: 'resource' });
        await queue.flush();
        expect(sizes).toEqual([25, 6]);
        expect(queue.size).toBe(0);
    });
});
