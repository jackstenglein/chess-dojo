import {
    EDIT_TIME_IDLE_CUTOFF_SECONDS,
    EditTimeTracker,
} from '@/components/openings/editTimeTracker';
import { useEffect, useEffectEvent } from 'react';

const INPUT_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const;
const REPORT_INTERVAL_MS = 5_000;

/**
 * Measures the time the user is active on the page: the tab is visible and they are giving
 * input (see EditTimeTracker).
 * @param enabled Whether to measure.
 * @param onTime Called every few seconds with the milliseconds since the last call, and with
 * the rest when the tab is hidden or closed or measuring stops.
 */
export function useActiveTime(enabled: boolean, onTime: (ms: number) => void) {
    const report = useEffectEvent(onTime);

    useEffect(() => {
        if (!enabled) {
            return;
        }

        const tracker = new EditTimeTracker(Date.now(), EDIT_TIME_IDLE_CUTOFF_SECONDS * 1000);
        const flush = () => {
            const ms = tracker.takeMs();
            if (ms > 0) {
                report(ms);
            }
        };
        const onInput = () => {
            if (document.visibilityState === 'visible') {
                tracker.activity(Date.now());
            }
        };
        const onVisibilityChange = () => {
            if (document.visibilityState === 'hidden') {
                tracker.pause();
                flush();
            }
        };

        INPUT_EVENTS.forEach((type) =>
            window.addEventListener(type, onInput, { passive: true, capture: true }),
        );
        // Captured, so that the time is reported before anything else reacts to the tab hiding.
        document.addEventListener('visibilitychange', onVisibilityChange, true);
        window.addEventListener('pagehide', flush, true);
        const interval = setInterval(flush, REPORT_INTERVAL_MS);

        return () => {
            INPUT_EVENTS.forEach((type) => window.removeEventListener(type, onInput, true));
            document.removeEventListener('visibilitychange', onVisibilityChange, true);
            window.removeEventListener('pagehide', flush, true);
            clearInterval(interval);
            flush();
        };
    }, [enabled]);
}
