'use client';

import { useApi } from '@/api/Api';
import { normalizeFen } from '@/database/explorer';
import { lichessBracketsForCohort } from '@/database/openings';
import type { CoverageExplorerMove } from '@jackstenglein/chess-dojo-common/src/openings/coverage';
import { AxiosError } from 'axios';
import { useCallback, useMemo, useRef } from 'react';

const DEFAULT_BACKOFF_MS = 2_000;
const MAX_BACKOFF_MS = 30_000;
/** In-flight Lichess explorer requests during a coverage scan. */
export const COVERAGE_EXPLORER_CONCURRENCY = 4;

/** Tries per position: the first request plus retries after a 429 or an unavailable explorer. */
const MAX_ATTEMPTS = 3;
const UNAVAILABLE_RETRY_MS = 750;

type CacheEntry = CoverageExplorerMove[];

/** The explorer could not return data for a position (as opposed to having no games). */
export class ExplorerUnavailableError extends Error {
    constructor() {
        super('The Lichess explorer is unavailable. Try again in a moment.');
        this.name = 'ExplorerUnavailableError';
    }
}

function sleep(ms: number) {
    return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

function retryAfterMs(err: AxiosError): number {
    const headers = err.response?.headers;
    if (!headers) {
        return DEFAULT_BACKOFF_MS;
    }
    const rawHeader: unknown = Reflect.get(headers, 'retry-after');
    if (typeof rawHeader === 'string') {
        const seconds = Number(rawHeader);
        if (Number.isFinite(seconds) && seconds >= 0) {
            return Math.min(MAX_BACKOFF_MS, seconds * 1000);
        }
    }
    return DEFAULT_BACKOFF_MS;
}

/**
 * Builds a cached, rate-limit-aware `fetchExplorerMoves` for CoveragePanel.
 * Reuses the analysis explorer `getPosition` client with the caller's cohort
 * Lichess rating brackets.
 */
export function useCoverageExplorerFetch(cohort: string | undefined) {
    const api = useApi();
    const ratings = useMemo(() => lichessBracketsForCohort(cohort), [cohort]);
    const cacheRef = useRef(new Map<string, CacheEntry>());
    const inflightRef = useRef(new Map<string, Promise<CacheEntry>>());
    const backoffUntilRef = useRef(0);
    const backoffMsRef = useRef(DEFAULT_BACKOFF_MS);
    const activeFetchesRef = useRef(0);
    const fetchQueueRef = useRef<(() => void)[]>([]);

    const acquireFetchSlot = useCallback(async () => {
        if (activeFetchesRef.current < COVERAGE_EXPLORER_CONCURRENCY) {
            activeFetchesRef.current += 1;
            return;
        }
        await new Promise<void>((resolve) => {
            fetchQueueRef.current.push(resolve);
        });
    }, []);

    const releaseFetchSlot = useCallback(() => {
        const next = fetchQueueRef.current.shift();
        if (next) {
            next();
            return;
        }
        activeFetchesRef.current -= 1;
    }, []);

    const fetchExplorerMoves = useCallback(
        async (fen: string): Promise<CoverageExplorerMove[]> => {
            const normalized = normalizeFen(fen);
            const key = `${normalized}|${ratings.join(',')}`;

            const cached = cacheRef.current.get(key);
            if (cached) {
                return cached;
            }

            const inflight = inflightRef.current.get(key);
            if (inflight) {
                return inflight;
            }

            const run = (async () => {
                try {
                    for (let attempt = 0; ; attempt++) {
                        const wait = backoffUntilRef.current - Date.now();
                        if (wait > 0) {
                            await sleep(wait);
                        }

                        await acquireFetchSlot();
                        try {
                            const resp = await api.getPosition(normalized, {
                                ratings: [...ratings],
                            });
                            // The Lambda answers `lichess: null` when Lichess timed out or
                            // failed. That is not "no games here", so it is never cached.
                            if (!resp.data.lichess) {
                                throw new ExplorerUnavailableError();
                            }
                            const moves: CoverageExplorerMove[] = resp.data.lichess.moves.map(
                                (m) => ({
                                    san: m.san,
                                    white: m.white,
                                    black: m.black,
                                    draws: m.draws,
                                }),
                            );
                            cacheRef.current.set(key, moves);
                            backoffMsRef.current = DEFAULT_BACKOFF_MS;
                            return moves;
                        } catch (err) {
                            if (attempt >= MAX_ATTEMPTS - 1) {
                                throw err;
                            }
                            if (err instanceof AxiosError && err.response?.status === 429) {
                                const delay = Math.min(
                                    MAX_BACKOFF_MS,
                                    Math.max(retryAfterMs(err), backoffMsRef.current),
                                );
                                backoffUntilRef.current = Date.now() + delay;
                                backoffMsRef.current = Math.min(MAX_BACKOFF_MS, delay * 2);
                            } else if (err instanceof ExplorerUnavailableError) {
                                await sleep(UNAVAILABLE_RETRY_MS);
                            } else {
                                throw err;
                            }
                        } finally {
                            releaseFetchSlot();
                        }
                    }
                } finally {
                    inflightRef.current.delete(key);
                }
            })();

            inflightRef.current.set(key, run);
            return run;
        },
        [api, ratings, acquireFetchSlot, releaseFetchSlot],
    );

    return fetchExplorerMoves;
}
