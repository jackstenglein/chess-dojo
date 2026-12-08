// What the schedule takes from the /class calendar (DOJO_CALENDAR): workshop senseis and rating
// ranges, for a workshop whose calendar title has none. Imported, never edited.

import { DOJO_CALENDAR, type CalendarSession } from '../../class/content';

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/** 'Calculation 1000+' or 'Checkmate Patterns 0-1200' → the topic and its rating range. */
export function splitWorkshopName(name: string): { topic: string; level?: string } {
    const level = /\b(\d{1,4}\s*-\s*\d{1,4}|\d{1,4}\+)/.exec(name)?.[1];
    const topic = level
        ? name
              .replace(level, '')
              .replace(/\s{2,}/g, ' ')
              .trim()
        : name.trim();
    return { topic: topic || name.trim(), level: level?.replace(/\s+/g, '') };
}

/** The /class calendar session of a workshop topic, when it has one. */
export function classSessionFor(topic: string): CalendarSession | undefined {
    return DOJO_CALENDAR.find(
        (s) => s.kind === 'workshop' && norm(splitWorkshopName(s.title).topic) === norm(topic),
    );
}
