import { Event, getEventDurationMs, getEventStart } from '@/database/event';
import { getRRuleDtStart } from '@jackstenglein/chess-dojo-common/src/database/eventTimes';
import { EventRecurrence } from '@jackstenglein/react-scheduler/types';
import { RRule, RRuleSet, rrulestr } from 'rrule';
import { toRRuleDate } from './displayDate';

export type RecurrenceEditScope = 'this' | 'all';

/**
 * True when the event's rrule includes an RRULE option.
 */
export function isRecurringEvent(event: Event): boolean {
    return Boolean(event.rrule?.includes('RRULE:'));
}

/**
 * Parses a stored event rrule, including EXDATE and RDATE lines.
 * `RRule.fromString` and `RRule.parseString` reject those lines.
 */
export function parseStoredRRule(rrule: string): RRuleSet {
    const parsed = rrulestr(rrule, { forceset: true });
    if (parsed instanceof RRuleSet) {
        return parsed;
    }

    const set = new RRuleSet();
    set.rrule(parsed);
    return set;
}

/**
 * Builds the ProcessedEvent.recurring value for a stored event, preserving
 * EXDATE/RDATE entries when the rrule string is an RRuleSet.
 * Returns undefined for non-repeating events (DTSTART-only).
 */
export function getProcessedRecurrence(event: Event): EventRecurrence | undefined {
    if (!isRecurringEvent(event) || !event.rrule) {
        return undefined;
    }

    // Prefer legacy startTime when set; otherwise use rrule DTSTART.
    const seriesStart = getEventStart(event);
    const dtstart = toRRuleDate(seriesStart);
    const parsed = rrulestr(event.rrule, { forceset: true });

    if (!(parsed instanceof RRuleSet)) {
        return new RRule({ ...parsed.origOptions, dtstart });
    }

    const set = new RRuleSet();
    const rules = parsed.rrules().map((rule) => new RRule({ ...rule.origOptions, dtstart }));
    for (const rule of rules) {
        set.rrule(rule);
    }
    for (const date of parsed.exdates()) {
        set.exdate(findOccurrence(rules, toRRuleDate(date)) ?? toRRuleDate(date));
    }
    for (const date of parsed.rdates()) {
        set.rdate(toRRuleDate(date));
    }
    return set;
}

const ONE_HOUR_MS = 60 * 60 * 1000;

/**
 * Returns the occurrence of the rules at the given date, allowing for the hour that
 * daylight saving time can put between a date and the rule's occurrence.
 */
function findOccurrence(rules: RRule[], date: Date): Date | undefined {
    for (const rule of rules) {
        const [occurrence] = rule.between(
            new Date(date.getTime() - ONE_HOUR_MS),
            new Date(date.getTime() + ONE_HOUR_MS),
            true,
        );
        if (occurrence) {
            return occurrence;
        }
    }
    return undefined;
}

/**
 * Updates a recurring event's rrule so only one occurrence moves to a new start time.
 * Uses EXDATE for the original occurrence and RDATE for the new time. Like DTSTART, both
 * are saved in UTC, so the move is the same for viewers in every time zone.
 */
export function moveSingleOccurrence(
    event: Event,
    originalOccurrenceStart: Date,
    newStart: Date,
): string {
    if (!event.rrule) {
        throw new Error('moveSingleOccurrence requires an event with an rrule');
    }

    const seriesStart = getEventStart(event);
    const parsed = parseStoredRRule(event.rrule);
    const rules = parsed
        .rrules()
        .map((rule) => new RRule({ ...rule.origOptions, dtstart: seriesStart }));
    const localRules = parsed
        .rrules()
        .map((rule) => new RRule({ ...rule.origOptions, dtstart: toRRuleDate(seriesStart) }));

    const isSameTime = (a: Date, b?: Date) => a.getTime() === b?.getTime();
    const original = findOccurrence(rules, originalOccurrenceStart) ?? originalOccurrenceStart;
    const target = findOccurrence(rules, newStart) ?? newStart;
    const localNewStart = toRRuleDate(newStart);
    const isRegularTime = isSameTime(localNewStart, findOccurrence(localRules, localNewStart));

    let exdates = parsed.exdates();
    let rdates = parsed.rdates();

    if (rdates.some((date) => isSameTime(date, originalOccurrenceStart))) {
        // The occurrence was already moved once, so its regular time is already excluded.
        rdates = rdates.filter((date) => !isSameTime(date, originalOccurrenceStart));
    } else {
        // An EXDATE equal to the new time would also remove the moved occurrence.
        exdates.push(isSameTime(original, newStart) ? originalOccurrenceStart : original);
    }

    if (isRegularTime) {
        exdates = exdates.filter(
            (date) => !isSameTime(findOccurrence(rules, date) ?? date, target),
        );
    } else {
        exdates = exdates.filter((date) => !isSameTime(date, newStart));
        rdates.push(newStart);
    }

    const set = new RRuleSet();
    rules.forEach((rule) => set.rrule(rule));
    exdates.forEach((date) => set.exdate(date));
    rdates.forEach((date) => set.rdate(date));
    return set.toString();
}

/**
 * Rebuilds the recurrence rule for an all-occurrences time change.
 * Drops any prior EXDATE/RDATE exceptions. Always includes DTSTART.
 */
export function moveAllOccurrences(rrule: string, newStart: Date): string {
    if (!rrule.trim()) {
        return RRule.optionsToString({ dtstart: newStart });
    }

    const parsed = rrulestr(rrule, { forceset: true });
    const baseRule = parsed instanceof RRuleSet ? parsed.rrules()[0] : parsed;
    if (!baseRule) {
        return RRule.optionsToString({ dtstart: newStart });
    }

    return RRule.optionsToString({
        ...baseRule.origOptions,
        dtstart: newStart,
    });
}

/**
 * True when the editor/drag times differ from the occurrence that was opened.
 */
export function haveTimesChanged(
    originalStart: Date,
    originalEnd: Date,
    newStart: Date,
    newEnd: Date,
): boolean {
    return (
        originalStart.getTime() !== newStart.getTime() || originalEnd.getTime() !== newEnd.getTime()
    );
}

/**
 * Returns series start/end Dates for calendar display.
 */
export function getSeriesTimes(event: Event): { start: Date; end: Date } {
    const start = getEventStart(event);
    const end = new Date(start.getTime() + getEventDurationMs(event));
    return { start, end };
}

export { getRRuleDtStart };
