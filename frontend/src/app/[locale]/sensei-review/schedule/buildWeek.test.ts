import { describe, expect, it } from 'vitest';
import { buildWeek, type CalendarEventInput } from './buildWeek';
import { PRODUCTION_CALENDAR } from './productionCalendar';

const weekly = (type: string, title: string, dtstart: string): CalendarEventInput => ({
    type,
    title,
    status: 'SCHEDULED',
    rrule: `DTSTART:${dtstart}\nRRULE:FREQ=WEEKLY`,
});
const peer = (team: string, dtstart: string) =>
    weekly('GAME_REVIEW_TIER', `Team ${team} Peer Review`, dtstart);
const sensei = (team: string, dtstart: string) =>
    weekly('GAME_REVIEW_TIER', `Team ${team} Sensei Review`, dtstart);

/** Monday 2026-12-07, 15:00 UTC. */
const NOW = new Date('2026-12-07T15:00:00Z');

const TEAMS = ['Morphy', 'Anderssen', 'Steinitz', 'Lasker', 'Capablanca', 'Alekhine'];
/** A calendar that knows all six teams, as production's does: one sensei review each. */
const sixTeams = (...own: CalendarEventInput[]) => [
    ...own,
    ...TEAMS.map((team) => sensei(team, '20270105T170000Z')),
];

type Built = ReturnType<typeof buildWeek>;

function entriesByDay(week: Built) {
    return Object.fromEntries(
        week.days.map((day) => [day.weekday, day.entries.map((e) => `${e.title} ${e.time}`)]),
    );
}

/** 'Morphy 0-800: peer Thursday 7:00 PM, sensei Monday 7:00 PM', one line per team. */
function teamTimes(week: Built) {
    const when = (call?: { weekdayLong: string; time: string }) =>
        call ? `${call.weekdayLong} ${call.time}` : 'none';
    return week.teams.map(
        (t) => `${t.name} ${t.band}: peer ${when(t.peerReview)}, sensei ${when(t.senseiReview)}`,
    );
}

describe('buildWeek', () => {
    it('groups the week Monday to Sunday by day in the given time zone', () => {
        const week = buildWeek(
            sixTeams(
                sensei('Morphy', '20261109T180000Z'),
                peer('Morphy', '20261112T180000Z'),
                sensei('Capablanca', '20261112T170000Z'),
            ),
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
            Mon: ['Team Morphy sensei review 1:00 PM'],
            Tue: [],
            Wed: [],
            Thu: ['Team Capablanca sensei review 12:00 PM', 'Team Morphy peer review 1:00 PM'],
            Fri: [],
            Sat: [],
            Sun: [],
        });
        expect(week.days.map((d) => d.isToday)).toEqual([true, ...Array<boolean>(6).fill(false)]);
        expect(week.isFallback).toBe(false);
    });

    it('moves a US evening call to the right day and hour in Europe and in Asia', () => {
        // Thursday 8:00 PM in New York.
        const events = sixTeams(sensei('Anderssen', '20261113T010000Z'));

        const europe = buildWeek(events, 'Europe/Sarajevo', NOW);
        expect(entriesByDay(europe).Fri).toEqual(['Team Anderssen sensei review 2:00 AM']);
        expect(entriesByDay(europe).Thu).toEqual([]);
        expect(europe.zoneLabel).toBe('GMT+1');

        const asia = buildWeek(events, 'Asia/Tokyo', NOW);
        expect(entriesByDay(asia).Fri).toEqual(['Team Anderssen sensei review 10:00 AM']);
        expect(asia.days[4].entries[0].weekdayLong).toBe('Friday');
        expect(asia.timeZone).toBe('Asia/Tokyo');
    });

    it('keeps the New York hour on both sides of a clock change, there and in Europe', () => {
        // Monday 1:00 PM in New York, set up in winter (EST).
        const events = sixTeams(sensei('Morphy', '20260105T180000Z'));
        const monday = (zone: string, now: string) =>
            entriesByDay(buildWeek(events, zone, new Date(now))).Mon;

        // New York moves its clocks on 2027-03-14: the call stays at 1:00 PM there.
        expect(monday('America/New_York', '2027-03-10T12:00:00Z')).toEqual([
            'Team Morphy sensei review 1:00 PM',
        ]);
        expect(monday('America/New_York', '2027-03-17T12:00:00Z')).toEqual([
            'Team Morphy sensei review 1:00 PM',
        ]);
        // Europe follows on 2027-03-28: an hour early for two weeks, then back to 7:00 PM.
        expect(monday('Europe/Sarajevo', '2027-03-10T12:00:00Z')).toEqual([
            'Team Morphy sensei review 7:00 PM',
        ]);
        expect(monday('Europe/Sarajevo', '2027-03-17T12:00:00Z')).toEqual([
            'Team Morphy sensei review 6:00 PM',
        ]);
        expect(monday('Europe/Sarajevo', '2027-03-31T12:00:00Z')).toEqual([
            'Team Morphy sensei review 7:00 PM',
        ]);
        // Autumn: Europe left summer time on 2026-10-25, New York only on 2026-11-01.
        expect(monday('Europe/Sarajevo', '2026-10-28T12:00:00Z')).toEqual([
            'Team Morphy sensei review 6:00 PM',
        ]);
        // A zone with no clock change sees the call move when New York's clocks do.
        expect(monday('Asia/Tokyo', '2027-03-10T12:00:00Z')).toEqual([]);
        expect(
            entriesByDay(buildWeek(events, 'Asia/Tokyo', new Date('2027-03-10T12:00:00Z'))).Tue,
        ).toEqual(['Team Morphy sensei review 3:00 AM']);
        expect(
            entriesByDay(buildWeek(events, 'Asia/Tokyo', new Date('2027-03-17T12:00:00Z'))).Tue,
        ).toEqual(['Team Morphy sensei review 2:00 AM']);
    });

    it('drops cancelled, cancelled-this-week and not-yet-started series, and repeats', () => {
        const week = buildWeek(
            sixTeams(
                sensei('Morphy', '20261109T180000Z'),
                { ...sensei('Lasker', '20261112T190000Z'), status: 'CANCELED' },
                {
                    ...sensei('Capablanca', '20261112T170000Z'),
                    rrule: 'DTSTART:20261112T170000Z\nRRULE:FREQ=WEEKLY\nEXDATE:20261210T170000Z',
                },
                { ...sensei('Morphy', '20261110T180000Z'), id: 'second-morphy' },
            ),
            'America/New_York',
            NOW,
        );

        expect(
            week.days.flatMap((d) => d.entries.map((e) => `${e.weekdayLong} ${e.title}`)),
        ).toEqual(['Monday Team Morphy sensei review']);
        // A call that is off for one week keeps its weekly time in the team's row.
        expect(teamTimes(week)[4]).toBe(
            'Capablanca 1600-2000: peer none, sensei Thursday 12:00 PM',
        );
        expect(week.isFallback).toBe(false);
    });
});

const WORKSHOPS = [
    ['Attacking 101', 'IM Tatev Abrahamyan', '1000-1500', 'Monday 7:00 PM'],
    ['Calculation', 'IM Kostya Kavutskiy', '1000+', 'Saturday 7:00 PM'],
    ['Checkmate Patterns', 'GM Josh Friedel', '0-1200', 'Wednesday 7:00 PM'],
    ['Tactics Bootcamp', 'GM Jesse Kraai', '0-1200', 'Friday 6:00 PM'],
    ['The London System', 'GM Eugene Perelshteyn', '1200+', 'Wednesday 6:00 PM'],
    ['Typical Pawn Structures', 'IM Kostya Kavutskiy', '1200+', 'Saturday 8:05 PM'],
];
/** Production's review calls for the week of 2026-12-07, in Sarajevo (GMT+1). */
const TEAM_TIMES = [
    'Morphy 0-800: peer Thursday 7:00 PM, sensei Monday 7:00 PM',
    'Anderssen 800-1300: peer Wednesday 2:00 AM, sensei Friday 2:00 AM',
    'Steinitz 800-1300: peer Thursday 7:15 PM, sensei Tuesday 7:05 PM',
    'Lasker 1300-1600: peer Tuesday 6:00 PM, sensei Thursday 8:00 PM',
    'Capablanca 1600-2000: peer Tuesday 5:30 PM, sensei Thursday 6:00 PM',
    'Alekhine 2000+: peer Friday 6:00 PM, sensei Tuesday 6:00 PM',
];

/** Checks that the week holds every workshop and every team's two review calls, once each. */
function expectFullWeek(week: Built) {
    const entries = week.days.flatMap((d) => d.entries);
    const calls = entries.filter((e) => e.kind !== 'workshop');
    const workshops = entries.filter((e) => e.kind === 'workshop');

    expect(teamTimes(week)).toEqual(TEAM_TIMES);
    // The week's own entries say the same as the team rows: no call is dropped or doubled.
    expect(calls.map((e) => `${e.title} ${e.weekdayLong} ${e.time}`).sort()).toEqual(
        week.teams
            .flatMap((t) => [
                `Team ${t.name} peer review ${t.peerReview?.weekdayLong} ${t.peerReview?.time}`,
                `Team ${t.name} sensei review ${t.senseiReview?.weekdayLong} ${t.senseiReview?.time}`,
            ])
            .sort(),
    );
    expect(
        workshops
            .map((w) => [w.title, w.sensei, w.level, `${w.weekdayLong} ${w.time}`])
            .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
    ).toEqual(WORKSHOPS);
}

describe('buildWeek shows every workshop and every team’s peer and sensei review once', () => {
    it('from the production calendar, the six teams in rating order', () => {
        const week = buildWeek(PRODUCTION_CALENDAR, 'Europe/Sarajevo', NOW);

        expectFullWeek(week);
        expect(week.isFallback).toBe(false);
    });

    it('from the recorded production week, flagged, when the calendar is empty or unusable', () => {
        for (const events of [[], [{ type: 'LECTURE_TIER', title: 'No schedule' }]]) {
            const week = buildWeek(events, 'Europe/Sarajevo', NOW);

            expectFullWeek(week);
            expect(week.isFallback).toBe(true);
        }
    });

    it('from the recorded production week, flagged, on a stage whose calendar lacks teams', () => {
        // The dev stage on 2026-12-08: Team Steinitz only, at times production does not have.
        const devStage = [
            sensei('Steinitz', '20261209T130000Z'),
            peer('Steinitz', '20261213T130500Z'),
        ];
        const week = buildWeek(devStage, 'Europe/Sarajevo', NOW);

        expectFullWeek(week);
        expect(week.isFallback).toBe(true);
    });

    it('gives a workshop the /class calendar lacks its sensei and rating range', () => {
        const week = buildWeek(
            sixTeams(
                weekly(
                    'LECTURE_TIER',
                    'Rook Endings 1400+ with GM Jesse Kraai',
                    '20261109T180000Z',
                ),
            ),
            'America/New_York',
            NOW,
        );

        expect(week.days[0].entries).toMatchObject([
            { kind: 'workshop', title: 'Rook Endings', sensei: 'GM Jesse Kraai', level: '1400+' },
        ]);
    });
});
