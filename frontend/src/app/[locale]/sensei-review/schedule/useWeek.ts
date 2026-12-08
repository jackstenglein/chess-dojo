'use client';

import { listEvents } from '@/api/eventApi';
import { useEffect, useState } from 'react';
import { buildWeek, type CalendarEventInput, type Week } from './buildWeek';

/** How long the calendar request may take before the typical week is shown instead. */
export const CALENDAR_TIMEOUT_MS = 8000;

function browserZone(): string {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York';
    } catch {
        return 'America/New_York';
    }
}

/**
 * This week's workshops and review calls in the visitor's own time zone, from the public calendar
 * (one GET of /public/calendar, no login; nothing is ever posted).
 *
 * Null on the server and until the request settles, so the server and hydration markup match.
 * A failed, empty or slow request (CALENDAR_TIMEOUT_MS) gives the typical week with
 * `isFallback: true`; the first outcome is kept, so the week never swaps after it is shown.
 */
export function useWeek(): Week | null {
    const [week, setWeek] = useState<Week | null>(null);

    useEffect(() => {
        let settled = false;
        const settle = (events: readonly CalendarEventInput[]) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            setWeek(buildWeek(events, browserZone(), new Date()));
        };
        const timer = setTimeout(() => settle([]), CALENDAR_TIMEOUT_MS);
        listEvents('').then(settle, () => settle([]));
        return () => {
            settled = true;
            clearTimeout(timer);
        };
    }, []);

    return week;
}
