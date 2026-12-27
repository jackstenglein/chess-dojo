import { useCallback, useEffect, useRef, useState } from 'react';

const read = (key: string) => {
    try {
        return Number(localStorage.getItem(key)) || 0;
    } catch {
        return 0;
    }
};
const write = (key: string, ms: number) => {
    try {
        if (ms) localStorage.setItem(key, String(Math.round(ms)));
        else localStorage.removeItem(key);
    } catch {
        // Storage can be full or turned off. The time is then only kept while the page is open.
    }
};

/**
 * Times a puzzle while it is on screen. The clock stops while the page is hidden and goes on
 * where it was after a reload.
 * @param key What the time is saved under: one per member and puzzle.
 * @param running Whether the player is thinking.
 * @returns The time so far, and a function that returns it to the millisecond.
 */
export function useSolveTime(key: string, running: boolean) {
    const [shown, setShown] = useState(0);
    const saved = useRef(0);
    const since = useRef<number | null>(null);

    const now = useCallback(
        () => saved.current + (since.current === null ? 0 : performance.now() - since.current),
        [],
    );

    useEffect(() => {
        saved.current = read(key);
        since.current = null;
        if (!running) return;

        const stop = () => {
            saved.current = now();
            since.current = null;
            write(key, saved.current);
        };
        const start = () => {
            if (since.current === null && !document.hidden) since.current = performance.now();
        };
        const onVisibility = () => (document.hidden ? stop() : start());
        const tick = () => {
            write(key, now());
            setShown(now());
        };
        start();
        const first = setTimeout(tick);
        const timer = setInterval(tick, 1000);
        document.addEventListener('visibilitychange', onVisibility);
        return () => {
            clearTimeout(first);
            clearInterval(timer);
            document.removeEventListener('visibilitychange', onVisibility);
            stop();
        };
    }, [key, running, now]);

    /** Forgets the time once the answer is saved. */
    const clear = useCallback(() => {
        saved.current = 0;
        since.current = null;
        write(key, 0);
        setShown(0);
    }, [key]);

    return { shown, now, clear };
}
