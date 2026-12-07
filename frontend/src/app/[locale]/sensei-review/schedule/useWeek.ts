'use client';

import { listEvents } from '@/api/eventApi';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { buildWeek, type CalendarEventInput, type Week } from './buildWeek';

const subscribe = () => () => undefined;

function browserZone(): string {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York';
    } catch {
        return 'America/New_York';
    }
}

/**
 * The week on the page: the production calendar (GET /public/calendar, no login) laid out in
 * the visitor's own time zone. Null until mounted and the request settles, so the server and
 * hydration markup match.
 * A failed request gives the static week; the section never breaks.
 */
export function useWeek(): Week | null {
    const mounted = useSyncExternalStore(
        subscribe,
        () => true,
        () => false,
    );
    const [events, setEvents] = useState<CalendarEventInput[] | null>(null);

    useEffect(() => {
        let live = true;
        listEvents('')
            .then((result) => live && setEvents(result as CalendarEventInput[]))
            .catch(() => live && setEvents([]));
        return () => {
            live = false;
        };
    }, []);

    return useMemo(
        () => (mounted && events ? buildWeek(events, browserZone(), new Date()) : null),
        [mounted, events],
    );
}
