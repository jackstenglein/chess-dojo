'use client';

import { getYearReview } from '@/api/yearReviewApi';
import { isAxiosError } from 'axios';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { hasWrapped } from './share/buildStory';

export type WrappedStatus = 'ready' | 'none' | 'pending';

const NONE_TTL_MS = 60 * 60 * 1000;

export function wrappedCacheKey(username: string, year: string): string {
    return `dojo-wrapped:${username}:${year}`;
}

/** `ready` lasts for the browser session. `none` lasts one hour. */
export function readWrappedCache(
    storage: Storage,
    username: string,
    year: string,
    now: number,
): 'ready' | 'none' | null {
    let raw: string | null;
    try {
        raw = storage.getItem(wrappedCacheKey(username, year));
    } catch {
        return null;
    }
    if (!raw) {
        return null;
    }
    try {
        const parsed = JSON.parse(raw) as { status?: unknown; at?: unknown };
        if (parsed.status === 'ready') {
            return 'ready';
        }
        if (
            parsed.status === 'none' &&
            typeof parsed.at === 'number' &&
            now - parsed.at < NONE_TTL_MS
        ) {
            return 'none';
        }
    } catch {
        return null;
    }
    return null;
}

const cacheListeners = new Set<() => void>();

export function subscribeWrappedStore(listener: () => void): () => void {
    cacheListeners.add(listener);
    return () => {
        cacheListeners.delete(listener);
    };
}

function emitWrappedStore(): void {
    for (const listener of cacheListeners) {
        listener();
    }
}

export function writeWrappedCache(
    storage: Storage,
    username: string,
    year: string,
    status: 'ready' | 'none',
    now: number,
): boolean {
    const value = status === 'ready' ? { status } : { status, at: now };
    try {
        storage.setItem(wrappedCacheKey(username, year), JSON.stringify(value));
    } catch {
        return false;
    }
    emitWrappedStore();
    return true;
}

function storageOrNull(): Storage | null {
    if (typeof sessionStorage === 'undefined') {
        return null;
    }
    return sessionStorage;
}

/**
 * Whether this member has a Wrapped for the year.
 * Pending while the request is in flight. Ready and none are cached in sessionStorage.
 * The server snapshot is empty, so the first paint does not depend on sessionStorage.
 */
export function useWrappedStatus(
    username: string | undefined,
    year: number | undefined,
): WrappedStatus {
    const yearText = Number.isInteger(year) ? String(year) : '';
    const key = username && yearText ? `${username}:${yearText}` : '';
    const cached = useSyncExternalStore(
        subscribeWrappedStore,
        () => readClientCache(username, yearText),
        () => '',
    );
    const [answer, setAnswer] = useState<{ key: string; status: 'ready' | 'none' } | null>(null);

    useEffect(() => {
        if (!username || !yearText) {
            return;
        }
        const storage = storageOrNull();
        if (storage && readWrappedCache(storage, username, yearText, Date.now())) {
            return;
        }
        let cancelled = false;
        getYearReview(username, yearText)
            .then((response) => {
                if (cancelled) {
                    return;
                }
                const next = hasWrapped(response.data) ? 'ready' : 'none';
                const wrote = storage
                    ? writeWrappedCache(storage, username, yearText, next, Date.now())
                    : false;
                if (!wrote) {
                    setAnswer({ key, status: next });
                }
            })
            .catch((error: unknown) => {
                if (cancelled) {
                    return;
                }
                if (storage && isAxiosError(error) && error.response?.status === 404) {
                    const wrote = writeWrappedCache(
                        storage,
                        username,
                        yearText,
                        'none',
                        Date.now(),
                    );
                    if (!wrote) {
                        setAnswer({ key, status: 'none' });
                    }
                    return;
                }
                setAnswer({ key, status: 'none' });
            });
        return () => {
            cancelled = true;
        };
    }, [username, yearText, cached, key]);

    if (!key) {
        return 'none';
    }
    if (cached === 'ready' || cached === 'none') {
        return cached;
    }
    if (answer?.key === key) {
        return answer.status;
    }
    return 'pending';
}

function readClientCache(username: string | undefined, yearText: string): string {
    if (!username || !yearText) {
        return '';
    }
    const storage = storageOrNull();
    if (!storage) {
        return '';
    }
    return readWrappedCache(storage, username, yearText, Date.now()) ?? '';
}
