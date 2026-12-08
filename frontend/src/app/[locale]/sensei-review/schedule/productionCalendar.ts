// The production calendar (GET /public/calendar), read 2026-12-08 (18 events): raw events, ids
// replaced, only the fields buildWeek reads. buildWeek shows it, flagged, whenever the calendar it
// is given does not know all six review teams: a failed or empty read, or a stage (dev, preview)
// whose own calendar lacks teams. It is also the fixture of the tests. It goes stale when
// production changes: to refresh it, GET the calendar again and regenerate.
import type { CalendarEventInput } from './buildWeek';

export const PRODUCTION_CALENDAR: readonly CalendarEventInput[] = [
    {
        id: 'evt-1',
        type: 'GAME_REVIEW_TIER',
        title: 'Team Lasker Peer Review',
        status: 'SCHEDULED',
        rrule: 'DTSTART:20261110T170000Z\nRRULE:FREQ=WEEKLY',
    },
    {
        id: 'evt-2',
        type: 'GAME_REVIEW_TIER',
        title: 'Team Steinitz Sensei Review',
        status: 'SCHEDULED',
        rrule: 'DTSTART:20261110T180500Z\nRRULE:FREQ=WEEKLY',
    },
    {
        id: 'evt-3',
        type: 'LECTURE_TIER',
        title: 'Checkmate Patterns 0-1200 | GM Josh Friedel',
        status: 'SCHEDULED',
        rrule: 'DTSTART:20261028T170000Z\nRRULE:FREQ=WEEKLY\nRDATE:20261109T130000Z,20261116T130000Z,20261123T130000Z\nEXDATE:20261111T120000Z,20261118T120000Z,20261125T120000Z',
    },
    {
        id: 'evt-4',
        type: 'LECTURE_TIER',
        title: 'Tactics Bootcamp | GM Jesse Kraai',
        status: 'SCHEDULED',
        rrule: 'DTSTART:20261113T170000Z\nRRULE:FREQ=WEEKLY',
    },
    {
        id: 'evt-5',
        type: 'GAME_REVIEW_TIER',
        title: 'Team Anderssen Peer Review',
        status: 'SCHEDULED',
        rrule: 'DTSTART:20261111T010000Z\nRRULE:FREQ=WEEKLY',
    },
    {
        id: 'evt-6',
        type: 'GAME_REVIEW_TIER',
        title: 'Team Lasker Sensei Review',
        status: 'SCHEDULED',
        rrule: 'DTSTART:20261112T190000Z\nRRULE:FREQ=WEEKLY',
    },
    {
        id: 'evt-7',
        type: 'GAME_REVIEW_TIER',
        title: 'Team Capablanca Peer Review',
        status: 'SCHEDULED',
        rrule: 'DTSTART:20261110T163000Z\nRRULE:FREQ=WEEKLY',
    },
    {
        id: 'evt-8',
        type: 'LECTURE_TIER',
        title: 'Attacking 101 | IM Tatev Abrahamyan',
        status: 'SCHEDULED',
        rrule: 'DTSTART:20261109T180000Z\nRRULE:FREQ=WEEKLY',
    },
    {
        id: 'evt-9',
        type: 'GAME_REVIEW_TIER',
        title: 'Team Capablanca Sensei Review',
        status: 'SCHEDULED',
        rrule: 'DTSTART:20261112T170000Z\nRRULE:FREQ=WEEKLY',
    },
    {
        id: 'evt-10',
        type: 'GAME_REVIEW_TIER',
        title: 'Team Morphy Sensei Review',
        status: 'SCHEDULED',
        rrule: 'DTSTART:20261109T180000Z\nRRULE:FREQ=WEEKLY',
    },
    {
        id: 'evt-11',
        type: 'LECTURE_TIER',
        title: 'The London System 1200+ | GM Eugene Perelshteyn',
        status: 'SCHEDULED',
        rrule: 'DTSTART:20261111T170000Z\nRRULE:FREQ=WEEKLY',
    },
    {
        id: 'evt-12',
        type: 'LECTURE_TIER',
        title: 'Calculation 1000+ with IM Kostya Kavutskiy',
        status: 'SCHEDULED',
        rrule: 'DTSTART:20261114T180000Z\nRRULE:FREQ=WEEKLY',
    },
    {
        id: 'evt-13',
        type: 'GAME_REVIEW_TIER',
        title: 'Team Morphy Peer Review',
        status: 'SCHEDULED',
        rrule: 'DTSTART:20261112T180000Z\nRRULE:FREQ=WEEKLY',
    },
    {
        id: 'evt-14',
        type: 'GAME_REVIEW_TIER',
        title: 'Team Alekhine Peer Review',
        status: 'SCHEDULED',
        rrule: 'DTSTART:20261113T170000Z\nRRULE:FREQ=WEEKLY',
    },
    {
        id: 'evt-15',
        type: 'GAME_REVIEW_TIER',
        title: 'Team Steinitz Peer Review',
        status: 'SCHEDULED',
        rrule: 'DTSTART:20261203T181500Z\nRRULE:FREQ=WEEKLY',
    },
    {
        id: 'evt-16',
        type: 'GAME_REVIEW_TIER',
        title: 'Team Alekhine Sensei Review',
        status: 'SCHEDULED',
        rrule: 'DTSTART:20261110T170000Z\nRRULE:FREQ=WEEKLY',
    },
    {
        id: 'evt-17',
        type: 'GAME_REVIEW_TIER',
        title: 'Team Anderssen Sensei Review',
        status: 'SCHEDULED',
        rrule: 'DTSTART:20261113T010000Z\nRRULE:FREQ=WEEKLY',
    },
    {
        id: 'evt-18',
        type: 'LECTURE_TIER',
        title: 'Typical Pawn Structures 1200+ | IM Kostya Kavutskiy',
        status: 'SCHEDULED',
        rrule: 'DTSTART:20261114T190500Z\nRRULE:FREQ=WEEKLY',
    },
];
