import { describe, expect, it } from 'vitest';
import { buildWeek, type CalendarEventInput } from './buildWeek';
import { PRODUCTION_CALENDAR } from './productionCalendar.fixture';

const review = (team: string, dtstart: string): CalendarEventInput => ({
    type: 'GAME_REVIEW_TIER',
    title: `Team ${team} Sensei Review`,
    status: 'SCHEDULED',
    rrule: `DTSTART:${dtstart}\nRRULE:FREQ=WEEKLY`,
});

/** Monday 2026-12-07, 15:00 UTC. */
const NOW = new Date('2026-12-07T15:00:00Z');

function entriesByDay(week: ReturnType<typeof buildWeek>) {
    return Object.fromEntries(
        week.days.map((day) => [day.weekday, day.entries.map((e) => `${e.label} ${e.time}`)]),
    );
}

describe('buildWeek', () => {
    it('groups the week Monday to Sunday by day in the given time zone', () => {
        const week = buildWeek(
            [review('Morphy', '20261109T180000Z'), review('Capablanca', '20261112T170000Z')],
            'America/New_York',
            NOW,
        );

        expect(week.days.map((d) => d.date)).toEqual([
            '2026-12-07',
            '2026-12-08',
            '2026-12-09',
            '2026-12-10',
            '2026-12-11',
            '2026-12-12',
            '2026-12-13',
        ]);
        expect(entriesByDay(week)).toEqual({
            Mon: ['Team Morphy review call 1:00 PM'],
            Tue: [],
            Wed: [],
            Thu: ['Team Capablanca review call 12:00 PM'],
            Fri: [],
            Sat: [],
            Sun: [],
        });
        expect(week.source).toBe('live');
    });

    it('moves a US evening call to the right day and hour in Europe and in Asia', () => {
        // Thursday 8:00 PM in New York.
        const events = [review('Anderssen', '20261113T010000Z')];

        const europe = buildWeek(events, 'Europe/Sarajevo', NOW);
        expect(entriesByDay(europe).Fri).toEqual(['Team Anderssen review call 2:00 AM']);
        expect(entriesByDay(europe).Thu).toEqual([]);
        expect(europe.zoneLabel).toBe('GMT+1');

        const asia = buildWeek(events, 'Asia/Tokyo', NOW);
        expect(entriesByDay(asia).Fri).toEqual(['Team Anderssen review call 10:00 AM']);
        expect(asia.timeZone).toBe('Asia/Tokyo');
    });

    it('keeps the New York hour through DST, and shifts it for Europe in the gap week', () => {
        // Monday 1:00 PM in New York, set up in winter (EST).
        const events = [review('Morphy', '20260105T180000Z')];

        const summer = buildWeek(events, 'America/New_York', new Date('2026-07-08T12:00:00Z'));
        expect(entriesByDay(summer).Mon).toEqual(['Team Morphy review call 1:00 PM']);

        // Europe left summer time on Oct 25, New York only on Nov 1.
        const gapWeek = buildWeek(events, 'Europe/Sarajevo', new Date('2026-10-28T12:00:00Z'));
        expect(entriesByDay(gapWeek).Mon).toEqual(['Team Morphy review call 6:00 PM']);
        const winter = buildWeek(events, 'Europe/Sarajevo', NOW);
        expect(entriesByDay(winter).Mon).toEqual(['Team Morphy review call 7:00 PM']);
    });

    it('falls back to the fixed static week when there are no events', () => {
        const week = buildWeek([], 'America/New_York', NOW);
        const entries = week.days.flatMap((d) => d.entries);

        expect(week.source).toBe('static');
        expect(entries.filter((e) => e.kind === 'review').map((e) => e.team)).toEqual(
            expect.arrayContaining(TEAMS),
        );
        expect(entries.filter((e) => e.kind === 'workshop').length).toBeGreaterThan(0);
    });
});

describe('buildWeek skips what will not happen this week', () => {
    it('drops cancelled, cancelled-this-week and not-yet-started series, and repeats', () => {
        const week = buildWeek(
            [
                review('Morphy', '20261109T180000Z'),
                { ...review('Lasker', '20261112T190000Z'), status: 'CANCELED' },
                {
                    ...review('Capablanca', '20261112T170000Z'),
                    rrule: 'DTSTART:20261112T170000Z\nRRULE:FREQ=WEEKLY\nEXDATE:20261210T170000Z',
                },
                review('Alekhine', '20270105T170000Z'),
                { ...review('Morphy', '20261110T180000Z'), id: 'second-morphy' },
            ],
            'America/New_York',
            NOW,
        );

        expect(
            week.days.flatMap((d) => d.entries.map((e) => `${e.weekdayLong} ${e.label}`)),
        ).toEqual(['Monday Team Morphy review call']);
    });
});

const TEAMS = ['Morphy', 'Anderssen', 'Steinitz', 'Lasker', 'Capablanca', 'Alekhine'];

describe('buildWeek with the production calendar', () => {
    it('shows every team’s review call and every workshop once, and no peer reviews', () => {
        const week = buildWeek(PRODUCTION_CALENDAR, 'Europe/Sarajevo', NOW);
        const labels = week.days.flatMap((d) => d.entries.map((e) => e.label));

        expect(labels.filter((l) => l.endsWith('review call')).sort()).toEqual(
            TEAMS.map((t) => `Team ${t} review call`).sort(),
        );
        expect(labels.filter((l) => !l.endsWith('review call')).sort()).toEqual([
            'Attacking 101',
            'Calculation',
            'Checkmate Patterns',
            'Tactics Bootcamp',
            'The London System',
            'Typical Pawn Structures',
        ]);
        expect(labels.join(' ')).not.toMatch(/Peer/);
    });

    it('gives each workshop its level and no teacher', () => {
        const week = buildWeek(PRODUCTION_CALENDAR, 'America/New_York', NOW);
        const workshops = week.days.flatMap((d) => d.entries.filter((e) => e.kind === 'workshop'));

        expect(Object.fromEntries(workshops.map((w) => [w.topic, w.level ?? null]))).toEqual({
            'Attacking 101': null,
            Calculation: '1000+',
            'Checkmate Patterns': '0-1200',
            'Tactics Bootcamp': null,
            'The London System': '1200+',
            'Typical Pawn Structures': '1200+',
        });
        expect(JSON.stringify(week)).not.toMatch(/GM |IM /);
    });
});
