import type { OpeningRepertoire, OpeningRepertoireSummary } from '@/database/openings';
import { describe, expect, it, vi } from 'vitest';
import { createOpeningRepertoireCacheStore } from './openingRepertoireCache';

function summary(
    partial: Partial<OpeningRepertoireSummary> & Pick<OpeningRepertoireSummary, 'id'>,
): OpeningRepertoireSummary {
    return {
        owner: 'alice',
        name: partial.id,
        color: 'white',
        active: true,
        visibility: 'public',
        moveCount: 2,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        ...partial,
    };
}

function repertoire(
    partial: Partial<OpeningRepertoire> & Pick<OpeningRepertoire, 'id' | 'pgn'>,
): OpeningRepertoire {
    return {
        owner: 'alice',
        name: partial.id,
        color: 'white',
        active: true,
        visibility: 'public',
        moveCount: 2,
        access: {},
        ignoredGaps: [],
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        schemaVersion: 1,
        ...partial,
    };
}

describe('openingRepertoireCache', () => {
    it('fetches missing repertoires in parallel and reuses unchanged entries', async () => {
        const cache = createOpeningRepertoireCacheStore();
        const fetchOne = vi.fn((owner: string, id: string) =>
            Promise.resolve(
                repertoire({
                    owner,
                    id,
                    pgn: id === 'e4' ? '1. e4 e5 *' : '1. d4 d5 *',
                    updatedAt: '2026-01-01T00:00:00.000Z',
                }),
            ),
        );

        const first = await cache.syncActive(
            'alice',
            [summary({ id: 'e4' }), summary({ id: 'd4' })],
            fetchOne,
        );
        expect(fetchOne).toHaveBeenCalledTimes(2);
        expect(first.map((r) => r.id).sort()).toEqual(['d4', 'e4']);

        fetchOne.mockClear();
        const second = await cache.syncActive(
            'alice',
            [summary({ id: 'e4' }), summary({ id: 'd4' })],
            fetchOne,
        );
        expect(fetchOne).not.toHaveBeenCalled();
        expect(second[0]?.chess).toBe(first.find((r) => r.id === second[0]?.id)?.chess);
    });

    it('refetches when list updatedAt differs', async () => {
        const cache = createOpeningRepertoireCacheStore();
        const fetchOne = vi
            .fn()
            .mockResolvedValueOnce(
                repertoire({ id: 'e4', pgn: '1. e4 *', updatedAt: '2026-01-01T00:00:00.000Z' }),
            )
            .mockResolvedValueOnce(
                repertoire({
                    id: 'e4',
                    pgn: '1. e4 e5 *',
                    updatedAt: '2026-01-02T00:00:00.000Z',
                }),
            );

        await cache.syncActive('alice', [summary({ id: 'e4' })], fetchOne);
        const next = await cache.syncActive(
            'alice',
            [summary({ id: 'e4', updatedAt: '2026-01-02T00:00:00.000Z' })],
            fetchOne,
        );
        expect(fetchOne).toHaveBeenCalledTimes(2);
        expect(next[0]?.pgn).toBe('1. e4 e5 *');
        expect(next[0]?.updatedAt).toBe('2026-01-02T00:00:00.000Z');
    });

    it('drops deleted or deactivated repertoires for the listed color only', async () => {
        const cache = createOpeningRepertoireCacheStore();
        const fetchOne = vi.fn((_owner: string, id: string) =>
            Promise.resolve(
                repertoire({
                    id,
                    color: id === 'black-rep' ? 'black' : 'white',
                    pgn: '1. e4 *',
                }),
            ),
        );

        await cache.syncActive(
            'alice',
            [
                summary({ id: 'keep', color: 'white' }),
                summary({ id: 'drop', color: 'white' }),
                summary({ id: 'black-rep', color: 'black' }),
            ],
            fetchOne,
        );

        await cache.syncActive(
            'alice',
            [
                summary({ id: 'keep', color: 'white' }),
                summary({ id: 'drop', color: 'white', active: false }),
            ],
            fetchOne,
            { color: 'white' },
        );

        expect(cache.get('alice', 'alice', 'keep')).toBeDefined();
        expect(cache.get('alice', 'alice', 'drop')).toBeUndefined();
        // Color-scoped sync must not wipe the other color.
        expect(cache.get('alice', 'alice', 'black-rep')).toBeDefined();
    });

    it('upsert removes deactivated repertoires and put refreshes the tree', () => {
        const cache = createOpeningRepertoireCacheStore();
        cache.upsert(
            'alice',
            repertoire({ id: 'e4', pgn: '1. e4 *', updatedAt: '2026-01-01T00:00:00.000Z' }),
        );
        const before = cache.get('alice', 'alice', 'e4');
        expect(before?.pgn).toBe('1. e4 *');

        cache.upsert(
            'alice',
            repertoire({
                id: 'e4',
                pgn: '1. e4 e5 *',
                updatedAt: '2026-01-02T00:00:00.000Z',
            }),
        );
        const after = cache.get('alice', 'alice', 'e4');
        expect(after?.pgn).toBe('1. e4 e5 *');
        expect(after?.chess).not.toBe(before?.chess);

        cache.upsert('alice', repertoire({ id: 'e4', pgn: '1. e4 *', active: false }));
        expect(cache.get('alice', 'alice', 'e4')).toBeUndefined();
    });

    it('reuses the parsed tree when upserting the same pgn', () => {
        const cache = createOpeningRepertoireCacheStore();
        const first = cache.upsert('alice', repertoire({ id: 'e4', pgn: '1. e4 *' }));
        const second = cache.upsert(
            'alice',
            repertoire({ id: 'e4', pgn: '1. e4 *', name: 'Renamed' }),
        );
        expect(second?.chess).toBe(first?.chess);
        expect(second?.pgn).toBe('1. e4 *');
    });

    it('isolates cache entries per signed-in username', async () => {
        const cache = createOpeningRepertoireCacheStore();
        const fetchOne = vi.fn(() => Promise.resolve(repertoire({ id: 'e4', pgn: '1. e4 *' })));
        await cache.syncActive('alice', [summary({ id: 'e4' })], fetchOne);
        expect(cache.get('bob', 'alice', 'e4')).toBeUndefined();
        cache.clearUser('alice');
        expect(cache.get('alice', 'alice', 'e4')).toBeUndefined();
    });
});
