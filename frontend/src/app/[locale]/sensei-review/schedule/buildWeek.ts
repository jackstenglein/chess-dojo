// The schedule module: the visible week of workshops and review calls, in the visitor's zone.
// Pure. Calendar series keep their America/New_York wall-clock hour all year (the hour of their
// DTSTART on its own date), so DST is handled by luxon in both zones.

import { DateTime } from 'luxon';

/** The fields of a /public/calendar event this module reads. Everything else is ignored. */
export interface CalendarEventInput {
    id?: string;
    type?: string;
    title?: string;
    status?: string;
    rrule?: string;
}

export interface WeekEntry {
    id: string;
    kind: 'review' | 'workshop';
    /** 'Team Morphy review call' or the workshop topic. */
    label: string;
    /** The review team, for a review call. */
    team?: string;
    /** The workshop topic, for a workshop. */
    topic?: string;
    /** The workshop's rating level ('1200+', '0-1200'), when its title gives one. */
    level?: string;
    /** Visitor-zone start time, for example '1:00 PM'. */
    time: string;
    /** Visitor-zone weekday name, for example 'Monday'. */
    weekdayLong: string;
    startMs: number;
}

export interface WeekDay {
    /** 'yyyy-MM-dd' in the visitor's zone. */
    date: string;
    /** 'Mon' ... 'Sun'. */
    weekday: string;
    dayOfMonth: number;
    isToday: boolean;
    entries: WeekEntry[];
}

export interface Week {
    /** The zone used (America/New_York when the requested one is unknown). */
    timeZone: string;
    /** Short offset label, for example 'GMT+1' or 'EST'. */
    zoneLabel: string;
    /** 'static' when the calendar gave nothing usable and the fixed week is shown. */
    source: 'live' | 'static';
    days: WeekDay[];
}

const HOME_ZONE = 'America/New_York';

const weekly = (dtstart: string) => `DTSTART:${dtstart}
RRULE:FREQ=WEEKLY`;

/**
 * The fixed week shown when the live calendar fails or is empty: the review calls and workshops
 * of the production calendar (GET /public/calendar), read 2026-12-07.
 */
export const STATIC_EVENTS: readonly CalendarEventInput[] = [
    ['GAME_REVIEW_TIER', 'Team Morphy Sensei Review', '20261109T180000Z'],
    ['GAME_REVIEW_TIER', 'Team Anderssen Sensei Review', '20261113T010000Z'],
    ['GAME_REVIEW_TIER', 'Team Steinitz Sensei Review', '20261110T180500Z'],
    ['GAME_REVIEW_TIER', 'Team Lasker Sensei Review', '20261112T190000Z'],
    ['GAME_REVIEW_TIER', 'Team Capablanca Sensei Review', '20261112T170000Z'],
    ['GAME_REVIEW_TIER', 'Team Alekhine Sensei Review', '20261110T170000Z'],
    ['LECTURE_TIER', 'Attacking 101', '20261109T180000Z'],
    ['LECTURE_TIER', 'Checkmate Patterns 0-1200', '20261028T170000Z'],
    ['LECTURE_TIER', 'The London System 1200+', '20261111T170000Z'],
    ['LECTURE_TIER', 'Tactics Bootcamp', '20261113T170000Z'],
    ['LECTURE_TIER', 'Calculation 1000+', '20261114T180000Z'],
    ['LECTURE_TIER', 'Typical Pawn Structures 1200+', '20261114T190500Z'],
].map(([type, title, dtstart]) => ({ type, title, status: 'SCHEDULED', rrule: weekly(dtstart) }));
const REVIEW_TITLE = /^Team (\w+) Sensei Review$/i;

interface Rule {
    /** DTSTART as an ET wall time: the hour it has on its own date, kept all year. */
    start: DateTime;
    /** Cancelled dates, 'yyyy-MM-dd' in America/New_York. */
    exdates: string[];
    until: DateTime | null;
    count: number | null;
}

interface Series extends Rule {
    entry: Omit<WeekEntry, 'time' | 'weekdayLong' | 'startMs'>;
}

function parseIcsUtc(value: string): DateTime | null {
    const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z?$/.exec(value.trim());
    if (!m) return null;
    const dt = DateTime.fromObject(
        { year: +m[1], month: +m[2], day: +m[3], hour: +m[4], minute: +m[5], second: +m[6] },
        { zone: 'utc' },
    );
    return dt.isValid ? dt : null;
}

function readRule(rrule: string | undefined): Rule | null {
    if (typeof rrule !== 'string') return null;
    let start: DateTime | null = null;
    let weekly = false;
    let until: DateTime | null = null;
    let count: number | null = null;
    const exdates: string[] = [];
    for (const line of rrule.split(/\r?\n/)) {
        const idx = line.indexOf(':');
        if (idx < 0) continue;
        const name = line.slice(0, idx).split(';')[0].trim().toUpperCase();
        const value = line.slice(idx + 1);
        if (name === 'DTSTART') start = parseIcsUtc(value);
        if (name === 'RRULE') {
            weekly = /(^|;)FREQ=WEEKLY(;|$)/i.test(value) && !/INTERVAL=(?!1(;|$))/i.test(value);
            const untilValue = /UNTIL=([0-9TZ]+)/i.exec(value)?.[1];
            if (untilValue) until = parseIcsUtc(untilValue) ?? parseIcsUtc(`${untilValue}T235959Z`);
            const countValue = /COUNT=(\d+)/i.exec(value)?.[1];
            if (countValue) count = Number(countValue);
        }
        if (name === 'EXDATE') {
            for (const stamp of value.split(',')) {
                const date = parseIcsUtc(stamp)?.setZone(HOME_ZONE).toFormat('yyyy-MM-dd');
                if (date) exdates.push(date);
            }
        }
    }
    return start && weekly ? { start: start.setZone(HOME_ZONE), exdates, until, count } : null;
}

function toSeries(event: CalendarEventInput): Series | null {
    const rule = readRule(event.rrule);
    if (!rule || typeof event.title !== 'string' || event.status === 'CANCELED') return null;
    const team = REVIEW_TITLE.exec(event.title.trim())?.[1];
    if (event.type === 'GAME_REVIEW_TIER' && team) {
        const name = team[0].toUpperCase() + team.slice(1).toLowerCase();
        return {
            ...rule,
            entry: {
                id: `review-${name}`,
                kind: 'review',
                label: `Team ${name} review call`,
                team: name,
            },
        };
    }
    if (event.type === 'LECTURE_TIER') {
        const { topic, level } = parseWorkshopTitle(event.title);
        return {
            ...rule,
            entry: {
                id: `workshop-${event.id ?? topic}`,
                kind: 'workshop',
                label: topic,
                topic,
                level,
            },
        };
    }
    return null;
}

/** 'Calculation 1000+ with IM Kostya Kavutskiy' or 'Name 0-1200 | GM X' → topic and level. */
function parseWorkshopTitle(title: string): { topic: string; level?: string } {
    const name = title
        .split('|')[0]
        .split(/\s+with\s+/i)[0]
        .trim();
    const level = /\b(\d{1,4}\s*-\s*\d{1,4}|\d{1,4}\+)/.exec(name)?.[1];
    const topic = level
        ? name
              .replace(level, '')
              .replace(/\s{2,}/g, ' ')
              .trim()
        : name;
    return { topic: topic || name, level: level?.replace(/\s+/g, '') };
}

/** Whether the series meets at this ET moment: started, not ended, not cancelled that day. */
function occurs(series: Series, et: DateTime): boolean {
    if (et < series.start) return false;
    if (series.until && et > series.until) return false;
    if (series.count !== null) {
        const weeks = Math.round(
            et.startOf('day').diff(series.start.startOf('day'), 'days').days / 7,
        );
        if (weeks >= series.count) return false;
    }
    return !series.exdates.includes(et.toFormat('yyyy-MM-dd'));
}

/**
 * The visible week (Monday to Sunday of `now` in `timeZone`), grouped by day, with each team's
 * review call and each workshop at its local time.
 */
export function buildWeek(
    events: readonly CalendarEventInput[],
    timeZone: string,
    now: Date,
): Week {
    let nowLocal = DateTime.fromJSDate(now).setZone(timeZone);
    if (!nowLocal.isValid) nowLocal = DateTime.fromJSDate(now).setZone(HOME_ZONE);
    const zone = nowLocal.zoneName ?? HOME_ZONE;
    const weekStart = nowLocal.startOf('week');
    const weekEnd = weekStart.plus({ days: 7 });

    const live = events.map(toSeries).filter((s): s is Series => s !== null);
    const source = live.length ? 'live' : 'static';
    const series = live.length
        ? live
        : STATIC_EVENTS.map(toSeries).filter((s): s is Series => s !== null);
    const entries: WeekEntry[] = [];
    for (const s of series) {
        // ET dates around the visitor's week that fall on the series weekday.
        for (let offset = -1; offset <= 7; offset++) {
            const et = weekStart
                .setZone(HOME_ZONE)
                .plus({ days: offset })
                .set({ hour: s.start.hour, minute: s.start.minute, second: 0, millisecond: 0 });
            if (et.weekday !== s.start.weekday || et < weekStart || et >= weekEnd) continue;
            if (!occurs(s, et) || entries.some((e) => e.id === s.entry.id)) continue;
            const local = et.setZone(zone).setLocale('en-US');
            entries.push({
                ...s.entry,
                time: local.toFormat('h:mm a'),
                weekdayLong: local.toFormat('cccc'),
                startMs: et.toMillis(),
            });
        }
    }
    entries.sort((a, b) => a.startMs - b.startMs);

    const today = nowLocal.toFormat('yyyy-MM-dd');
    const days: WeekDay[] = Array.from({ length: 7 }, (_, index) => {
        const day = weekStart.plus({ days: index }).setLocale('en-US');
        const date = day.toFormat('yyyy-MM-dd');
        return {
            date,
            weekday: day.toFormat('ccc'),
            dayOfMonth: day.day,
            isToday: date === today,
            entries: entries.filter(
                (e) => DateTime.fromMillis(e.startMs, { zone }).toFormat('yyyy-MM-dd') === date,
            ),
        };
    });

    return {
        timeZone: zone,
        zoneLabel: nowLocal.setLocale('en-US').toFormat('ZZZZ'),
        source,
        days,
    };
}
