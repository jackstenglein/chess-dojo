'use client';

import { useMemo, useSyncExternalStore } from 'react';

const IS_DEV = process.env.NODE_ENV !== 'production';
const PREVIEW_KEY = 'january.previewAt';
const TICK_MS = 30_000;

let cachedNow = 0;

/** Parses ?at=2026-12-27 as noon US Pacific on that day, or a full ISO 8601 timestamp. */
export function parsePreviewAt(value: string | null | undefined): number | undefined {
    if (!value) {
        return undefined;
    }
    const time = Date.parse(value.length === 10 ? `${value}T20:00:00.000Z` : value);
    return isNaN(time) ? undefined : time;
}

/**
 * On a dev server, ?at=2026-12-27 shows the site as of that date on every page until
 * the tab closes, and ?at=now goes back to today. Production ignores it.
 */
function readPreviewAt(): number | undefined {
    if (!IS_DEV) {
        return undefined;
    }
    try {
        const param = new URLSearchParams(window.location.search).get('at');
        if (param === 'now') {
            window.sessionStorage.removeItem(PREVIEW_KEY);
            return undefined;
        }
        const fromUrl = parsePreviewAt(param);
        if (fromUrl) {
            window.sessionStorage.setItem(PREVIEW_KEY, String(fromUrl));
            return fromUrl;
        }
        return Number(window.sessionStorage.getItem(PREVIEW_KEY)) || undefined;
    } catch {
        return undefined;
    }
}

function getSnapshot(): number {
    const preview = readPreviewAt();
    if (preview) {
        return preview;
    }
    const now = Date.now();
    if (now - cachedNow >= TICK_MS) {
        cachedNow = now;
    }
    return cachedNow;
}

function subscribe(onChange: () => void) {
    const id = window.setInterval(onChange, TICK_MS);
    return () => window.clearInterval(id);
}

/**
 * The current time, for deciding what of the January promotion to show.
 * @param serverNow When the server rendered the page. Without it the time is unknown
 * until the page hydrates, and nothing of the promotion is shown before that.
 * @param serverAt The ?at= value the server saw, so a dev preview renders the same
 * on the server and in the browser.
 */
export function useJanuaryNow(serverNow = 0, serverAt?: string): Date | undefined {
    const time = useSyncExternalStore(
        subscribe,
        getSnapshot,
        () => (IS_DEV && parsePreviewAt(serverAt)) || serverNow,
    );
    return useMemo(() => (time ? new Date(time) : undefined), [time]);
}

/** Whether the time shown is a dev preview date rather than the real one. */
export function useIsJanuaryPreview(): boolean {
    return useSyncExternalStore(
        subscribe,
        () => readPreviewAt() !== undefined,
        () => false,
    );
}
