'use client';

import { listRecordings } from '@/api/liveClassesApi';
import { Request, useRequest } from '@/api/Request';
import { AuthStatus, useAuth } from '@/auth/Auth';
import { LiveClass } from '@jackstenglein/chess-dojo-common/src/liveClasses/api';
import { useEffect, useMemo, useSyncExternalStore } from 'react';

/** How long a fetched list is reused without asking the server again. */
const FRESH_MS = 5 * 60 * 1000;

/** The localStorage key holding the last list, so a new visit can show it at once. */
const STORAGE_KEY = 'liveClasses.recordings';

interface CacheEntry {
    /** Whose list it is: recording links are only included for some subscriptions. */
    key: string;
    /** When the list was fetched, in ms since the epoch. */
    fetchedAt: number;
    classes: LiveClass[];
}

/** The fetch in flight or last finished, shared by every live classes page. */
let inFlight: { key: string; startedAt: number; promise: Promise<LiveClass[]> } | undefined;

/** Returns the stored entry, if it belongs to the given key. */
function parseStored(raw: string | null, key: string): CacheEntry | undefined {
    try {
        const entry = JSON.parse(raw ?? 'null') as CacheEntry | null;
        return entry?.key === key && Array.isArray(entry.classes) ? entry : undefined;
    } catch {
        return undefined;
    }
}

function writeStored(entry: CacheEntry) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(entry));
    } catch {
        // Storage may be full or blocked; the list is just fetched again next time.
    }
}

/**
 * Fetches the live classes, sharing one request between pages and reusing its result
 * for a few minutes.
 */
function fetchLiveClasses(key: string): Promise<LiveClass[]> {
    if (inFlight?.key === key && Date.now() - inFlight.startedAt < FRESH_MS) {
        return inFlight.promise;
    }
    const startedAt = Date.now();
    const promise = listRecordings().then((resp) => {
        const classes = resp.data.classes ?? [];
        writeStored({ key, fetchedAt: startedAt, classes });
        return classes;
    });
    inFlight = { key, startedAt, promise };
    // A failed request is not reused.
    promise.catch(() => {
        if (inFlight?.promise === promise) {
            inFlight = undefined;
        }
    });
    return promise;
}

/**
 * Returns the live classes and their recordings. The list from the member's last visit
 * shows at once while a fresh one loads.
 * @returns The classes, undefined until there is a list to show, and the request for
 * the fresh list, for its error.
 */
export function useLiveClasses(): { classes?: LiveClass[]; request: Request<LiveClass[]> } {
    const { user, status } = useAuth();
    const request = useRequest<LiveClass[]>();
    // The raw string is read on the client only, so the server render matches.
    const storedRaw = useSyncExternalStore(
        () => () => undefined,
        () => localStorage.getItem(STORAGE_KEY),
        () => null,
    );
    const key =
        status === AuthStatus.Authenticated && user
            ? `${user.username}:${user.subscriptionTier ?? ''}:${user.subscriptionStatus ?? ''}`
            : 'public';
    const stored = useMemo(() => parseStored(storedRaw, key)?.classes, [storedRaw, key]);

    useEffect(() => {
        if (status === AuthStatus.Loading || request.isSent()) {
            return;
        }
        request.onStart();
        fetchLiveClasses(key)
            .then((classes) => request.onSuccess(classes))
            .catch((err: unknown) => request.onFailure(err));
    }, [status, key, request]);

    return { classes: request.data ?? stored, request };
}
