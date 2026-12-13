import { EventType, trackEvent } from '@/analytics/events';
import { useEffect, useRef, useState } from 'react';
import { COUPON } from '../content';

const COPIED_MS = 2400;

/** Copies the code and says so for a moment, as on /rush. */
export function useCopyCode(placement: string) {
    const [copied, setCopied] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

    useEffect(() => () => clearTimeout(timer.current), []);

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(COUPON.code);
        } catch {
            // The code is on screen, so a blocked clipboard costs nothing.
            return;
        }
        trackEvent(EventType.TacticsTestCodeCopy, { placement });
        setCopied(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), COPIED_MS);
    };

    return { copied, copy: () => void copy() };
}
