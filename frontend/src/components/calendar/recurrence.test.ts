import { Event, EventStatus, EventType, getEventDurationMs } from '@/database/event';
import { RRule, RRuleSet, rrulestr } from 'rrule';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    getProcessedRecurrence,
    getSeriesTimes,
    haveTimesChanged,
    isRecurringEvent,
    moveAllOccurrences,
    moveSingleOccurrence,
    parseStoredRRule,
} from './recurrence';

vi.mock('./displayDate', () => ({
    toRRuleDate: (date: Date) =>
        new Date(
            Date.UTC(
                date.getFullYear(),
                date.getMonth(),
                date.getDate(),
                date.getHours(),
                date.getMinutes(),
            ),
        ),
}));

function baseEvent(overrides: Partial<Event> = {}): Event {
    return {
        id: 'event-1',
        type: EventType.Dojo,
        owner: 'admin',
        ownerDisplayName: 'Admin',
        ownerCohort: '1500-1600',
        title: 'Weekly Class',
        durationMs: 3600000,
        status: EventStatus.Scheduled,
        location: 'Discord',
        description: 'Desc',
        cohorts: ['1500-1600'],
        participants: {},
        maxParticipants: 0,
        rrule: 'DTSTART:20260801T150000Z\nRRULE:FREQ=WEEKLY;COUNT=4',
        ...overrides,
    };
}

describe('recurrence helpers', () => {
    it('haveTimesChanged detects start or end changes', () => {
        const start = new Date('2026-08-01T15:00:00.000Z');
        const end = new Date('2026-08-01T16:00:00.000Z');
        expect(haveTimesChanged(start, end, start, end)).toBe(false);
        expect(haveTimesChanged(start, end, new Date('2026-08-01T17:00:00.000Z'), end)).toBe(true);
    });

    it('isRecurringEvent requires an RRULE line', () => {
        expect(isRecurringEvent(baseEvent())).toBe(true);
        expect(isRecurringEvent(baseEvent({ rrule: 'DTSTART:20260801T150000Z' }))).toBe(false);
    });

    it('parseStoredRRule accepts RDATE lines that RRule.fromString rejects', () => {
        const rrule = 'RDATE:20261109T130000Z,20261116T130000Z,20261123T130000Z';
        expect(() => RRule.fromString(rrule)).toThrow(/Unsupported RFC prop RDATE/);

        const parsed = parseStoredRRule(rrule);
        expect(parsed).toBeInstanceOf(RRuleSet);
        expect(parsed.rdates().map((date) => date.toISOString())).toEqual([
            '2026-11-09T13:00:00.000Z',
            '2026-11-16T13:00:00.000Z',
            '2026-11-23T13:00:00.000Z',
        ]);
    });

    it('moveSingleOccurrence excludes the original day and adds the new time', () => {
        const event = baseEvent();
        const original = new Date('2026-08-08T15:00:00Z');
        const moved = new Date('2026-08-08T17:00:00Z');

        const rrule = moveSingleOccurrence(event, original, moved);
        const set = rrulestr(rrule, { forceset: true }) as RRuleSet;

        expect(set).toBeInstanceOf(RRuleSet);
        expect(set.exdates()).toHaveLength(1);
        expect(set.rdates()).toHaveLength(1);
        expect(set.rdates()[0].getUTCHours()).toBe(17);
        expect(set.exdates()[0].getUTCHours()).toBe(15);
    });

    it('moveAllOccurrences updates dtstart and drops exceptions', () => {
        const withException = moveSingleOccurrence(
            baseEvent(),
            new Date('2026-08-08T15:00:00Z'),
            new Date('2026-08-08T17:00:00Z'),
        );
        const moved = moveAllOccurrences(withException, new Date('2026-08-01T18:00:00.000Z'));
        const parsed = rrulestr(moved, { forceset: true }) as RRuleSet;

        expect(parsed.exdates()).toHaveLength(0);
        expect(parsed.rdates()).toHaveLength(0);
        expect(parsed.rrules()[0]?.options.dtstart?.toISOString()).toContain('18:00:00');
    });

    it('getProcessedRecurrence preserves EXDATE and RDATE', () => {
        const event = baseEvent({
            rrule: moveSingleOccurrence(
                baseEvent(),
                new Date('2026-08-08T15:00:00Z'),
                new Date('2026-08-08T17:00:00Z'),
            ),
        });

        const recurring = getProcessedRecurrence(event);
        expect(recurring).toBeInstanceOf(RRuleSet);
        expect((recurring as RRuleSet).exdates()).toHaveLength(1);
        expect((recurring as RRuleSet).rdates()).toHaveLength(1);
    });

    it('getProcessedRecurrence returns undefined for DTSTART-only events', () => {
        expect(
            getProcessedRecurrence(baseEvent({ rrule: 'DTSTART:20260801T150000Z' })),
        ).toBeUndefined();
    });

    it('getSeriesTimes uses durationMs when start/end are omitted', () => {
        const { start, end } = getSeriesTimes(baseEvent());
        expect(start.toISOString()).toBe('2026-08-01T15:00:00.000Z');
        expect(end.toISOString()).toBe('2026-08-01T16:00:00.000Z');
        expect(getEventDurationMs(baseEvent())).toBe(3600000);
    });
});

describe('moving one class of a weekly series', () => {
    const PACIFIC = 'America/Los_Angeles';
    const savedTimezone = process.env.TZ;

    /** 10 AM Pacific every Saturday, starting in winter. */
    const weekly = baseEvent({ rrule: 'DTSTART:20261114T180000Z\nRRULE:FREQ=WEEKLY' });
    const saturday = new Date('2027-01-02T18:00:00Z');
    const sunday = new Date('2027-01-03T21:00:00Z');

    /** Moves an occurrence as an admin in the given time zone. */
    function move(event: Event, from: Date, to: Date, timezone = PACIFIC): Event {
        process.env.TZ = timezone;
        return { ...event, rrule: moveSingleOccurrence(event, from, to) };
    }

    /** The times a viewer in the time zone sees on the calendar, as UTC. */
    function seenFrom(timezone: string, event: Event, from: string, to: string): string[] {
        process.env.TZ = timezone;
        return (getProcessedRecurrence(event) as RRuleSet)
            .between(new Date(from), new Date(to))
            .map((d) =>
                new Date(
                    d.getUTCFullYear(),
                    d.getUTCMonth(),
                    d.getUTCDate(),
                    d.getUTCHours(),
                    d.getUTCMinutes(),
                ).toISOString(),
            );
    }

    beforeEach(() => {
        process.env.TZ = PACIFIC;
    });

    afterEach(() => {
        if (savedTimezone === undefined) {
            delete process.env.TZ;
        } else {
            process.env.TZ = savedTimezone;
        }
    });

    it('changes the time zone in these tests', () => {
        expect(saturday.getHours()).toBe(10);
        process.env.TZ = 'Europe/Berlin';
        expect(saturday.getHours()).toBe(19);
    });

    it('saves the move in UTC', () => {
        const { rrule } = move(weekly, saturday, sunday);
        expect(rrule).toContain('EXDATE:20270102T180000Z');
        expect(rrule).toContain('RDATE:20270103T210000Z');
    });

    it.each([
        PACIFIC,
        'America/Denver',
        'America/Chicago',
        'America/New_York',
        'Europe/London',
        'Europe/Berlin',
        'Asia/Kolkata',
        'Australia/Sydney',
    ])('shows only the new time to a viewer in %s', (timezone) => {
        const moved = move(weekly, saturday, sunday);
        expect(seenFrom(timezone, moved, '2027-01-01T00:00Z', '2027-01-06T00:00Z')).toEqual([
            '2027-01-03T21:00:00.000Z',
        ]);
    });

    it.each([PACIFIC, 'America/New_York', 'America/Phoenix', 'Europe/Berlin'])(
        'hides the regular time in summer from a viewer in %s',
        (timezone) => {
            // 10 AM Pacific is an hour earlier in UTC than when the series started.
            const moved = move(
                weekly,
                new Date('2027-07-10T17:00:00Z'),
                new Date('2027-07-11T20:00:00Z'),
            );
            expect(seenFrom(timezone, moved, '2027-07-09T00:00Z', '2027-07-14T00:00Z')).toEqual([
                '2027-07-11T20:00:00.000Z',
            ]);
            expect(
                parseStoredRRule(moved.rrule ?? '').between(
                    new Date('2027-07-09T00:00Z'),
                    new Date('2027-07-14T00:00Z'),
                ),
            ).toEqual([new Date('2027-07-11T20:00:00Z')]);
        },
    );

    it('keeps a class that moves by one hour in summer', () => {
        const moved = move(
            weekly,
            new Date('2027-07-10T17:00:00Z'),
            new Date('2027-07-10T18:00:00Z'),
        );
        expect(seenFrom(PACIFIC, moved, '2027-07-09T00:00Z', '2027-07-14T00:00Z')).toEqual([
            '2027-07-10T18:00:00.000Z',
        ]);
    });

    it('can move the same class twice', () => {
        const later = new Date('2027-01-04T20:00:00Z');
        const moved = move(move(weekly, saturday, sunday), sunday, later);
        expect(seenFrom('Europe/Berlin', moved, '2027-01-01T00:00Z', '2027-01-06T00:00Z')).toEqual([
            later.toISOString(),
        ]);
    });

    it('can move a class back to its regular time', () => {
        const moved = move(move(weekly, saturday, sunday), sunday, saturday);
        expect(moved.rrule).not.toContain('DATE:');
        expect(seenFrom('Europe/Berlin', moved, '2027-01-01T00:00Z', '2027-01-06T00:00Z')).toEqual([
            saturday.toISOString(),
        ]);
    });
});
