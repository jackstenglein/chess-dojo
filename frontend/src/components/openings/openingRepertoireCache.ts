import { OpeningColor, OpeningRepertoire, OpeningRepertoireSummary } from '@/database/openings';
import { Chess } from '@jackstenglein/chess';
import { parseOpeningTree } from '@jackstenglein/chess-dojo-common/src/openings/pgnStats';

/** Session-cache entry for leave-book / first-deviation lookups. */
export interface CachedOpeningRepertoire {
    owner: string;
    id: string;
    color: OpeningColor;
    active: boolean;
    pgn: string;
    updatedAt: string;
    /** Parsed PGN tree; reused across game views without re-parsing. */
    chess: Chess;
}

export type FetchOpeningRepertoire = (owner: string, id: string) => Promise<OpeningRepertoire>;

export function openingRepertoireCacheKey(owner: string, id: string): string {
    return `${owner}/${id}`;
}

function toCached(repertoire: OpeningRepertoire, chess?: Chess): CachedOpeningRepertoire {
    return {
        owner: repertoire.owner,
        id: repertoire.id,
        color: repertoire.color,
        active: repertoire.active,
        pgn: repertoire.pgn,
        updatedAt: repertoire.updatedAt,
        chess: chess ?? parseOpeningTree(repertoire.pgn),
    };
}

/**
 * In-memory opening repertoire cache for the browser session.
 * Keyed by signed-in username, then `owner/id`. Not persisted (no IndexedDB).
 */
export function createOpeningRepertoireCacheStore() {
    const byUser = new Map<string, Map<string, CachedOpeningRepertoire>>();

    const userMap = (username: string) => {
        let map = byUser.get(username);
        if (!map) {
            map = new Map();
            byUser.set(username, map);
        }
        return map;
    };

    const get = (username: string, owner: string, id: string) =>
        byUser.get(username)?.get(openingRepertoireCacheKey(owner, id));

    const list = (username: string) => [...(byUser.get(username)?.values() ?? [])];

    const remove = (username: string, owner: string, id: string) => {
        byUser.get(username)?.delete(openingRepertoireCacheKey(owner, id));
    };

    const clearUser = (username: string) => {
        byUser.delete(username);
    };

    const clearAll = () => {
        byUser.clear();
    };

    /**
     * Upserts a full repertoire after save / import / create / from-game.
     * Deactivated repertoires are removed so leave-book only sees actives.
     */
    const upsert = (
        username: string,
        repertoire: OpeningRepertoire,
        chess?: Chess,
    ): CachedOpeningRepertoire | null => {
        if (!repertoire.active) {
            remove(username, repertoire.owner, repertoire.id);
            return null;
        }
        const key = openingRepertoireCacheKey(repertoire.owner, repertoire.id);
        const existing = userMap(username).get(key);
        const tree = chess ?? (existing?.pgn === repertoire.pgn ? existing.chess : undefined);
        const entry = toCached(repertoire, tree);
        userMap(username).set(key, entry);
        return entry;
    };

    /**
     * Diffs `listOpenings` summaries against the cache, fetches only new/stale
     * repertoires in parallel, and drops deleted or deactivated entries in scope.
     *
     * When `color` is set, pruning only affects that color so a color-filtered
     * list cannot wipe the other color's cache.
     */
    const syncActive = async (
        username: string,
        summaries: OpeningRepertoireSummary[],
        fetchOne: FetchOpeningRepertoire,
        options?: { color?: OpeningColor },
    ): Promise<CachedOpeningRepertoire[]> => {
        const color = options?.color;
        const map = userMap(username);
        const active = summaries.filter(
            (s) => s.active && (color === undefined || s.color === color),
        );
        const activeKeys = new Set(active.map((s) => openingRepertoireCacheKey(s.owner, s.id)));

        for (const [key, entry] of [...map.entries()]) {
            if (color != null && entry.color !== color) {
                continue;
            }
            if (!activeKeys.has(key)) {
                map.delete(key);
            }
        }

        const stale = active.filter((s) => {
            const hit = map.get(openingRepertoireCacheKey(s.owner, s.id));
            return hit?.updatedAt !== s.updatedAt;
        });

        await Promise.all(
            stale.map(async (s) => {
                const full = await fetchOne(s.owner, s.id);
                upsert(username, full);
            }),
        );

        return active
            .map((s) => map.get(openingRepertoireCacheKey(s.owner, s.id)))
            .filter((entry): entry is CachedOpeningRepertoire => entry != null);
    };

    return {
        get,
        list,
        upsert,
        remove,
        clearUser,
        clearAll,
        syncActive,
    };
}

/** App-wide session store (module singleton; no React Query/SWR in this app). */
export const openingRepertoireCache = createOpeningRepertoireCacheStore();

export const syncActiveOpeningRepertoires = openingRepertoireCache.syncActive;
export const upsertCachedOpeningRepertoire = openingRepertoireCache.upsert;
export const removeCachedOpeningRepertoire = openingRepertoireCache.remove;
export const clearCachedOpeningRepertoiresForUser = openingRepertoireCache.clearUser;
