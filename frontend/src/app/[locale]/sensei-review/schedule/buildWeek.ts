// The schedule module: the visible week of workshops and review calls, in the visitor's zone,
// and each review team's two weekly calls. Pure. Calendar series keep their America/New_York
// wall-clock hour all year (the hour of their DTSTART on its own date), so DST is handled by
// luxon in both zones.

import { DateTime } from 'luxon';
import { REVIEW_TEAMS, type TeamName } from '../content/shared';
import { classSessionFor, splitWorkshopName } from './classCalendar';
import { PRODUCTION_CALENDAR } from './productionCalendar';

/** The fields of a /public/calendar event this module reads. Everything else is ignored. */
export interface CalendarEventInput {
    id?: string;
    type?: string;
    title?: string;
    status?: string;
    rrule?: string;
}

export type WeekEntryKind = 'workshop' | 'peer-review' | 'sensei-review';

export const KIND_LABELS = {
    workshop: 'Workshop',
    'peer-review': 'Peer review',
    'sensei-review': 'Sensei review',
} as const satisfies Record<WeekEntryKind, string>;

export interface WeekEntry {
    id: string;
    kind: WeekEntryKind;
    /** 'Workshop', 'Peer review' or 'Sensei review'. */
    label: (typeof KIND_LABELS)[WeekEntryKind];
    /** 'Team Morphy peer review', or the workshop topic without its rating range. */
    title: string;
    /** The review team's name ('Morphy'), for a review call. */
    team?: string;
    /** The workshop's sensei with title ('IM Kostya Kavutskiy'), when known. */
    sensei?: string;
    /** The workshop's rating range ('1200+', '0-1200'), when known. */
    level?: string;
    /** Visitor-zone start time, for example '1:00 PM'. */
    time: string;
    /** Visitor-zone weekday name, for example 'Monday'. */
    weekdayLong: string;
    startMs: number;
}

/** When a weekly call meets, in the visitor's zone. */
export type CallTime = Pick<WeekEntry, 'time' | 'weekdayLong' | 'startMs'>;

/** A review team and its two weekly calls. A call the calendar does not have is undefined. */
export interface TeamWeek {
    name: TeamName;
    /** The team's rating range, for example '800-1300'. */
    band: string;
    peerReview?: CallTime;
    senseiReview?: CallTime;
}

export interface WeekDay {
    /** 'yyyy-MM-dd' in the visitor's zone. */
    date: string;
    /** 'Mon' ... 'Sun'. */
    weekday: string;
    dayOfMonth: number;
    isToday: boolean;
    /** Sorted by start time. */
    entries: WeekEntry[];
}

export interface Week {
    /** The zone used (America/New_York when the requested one is unknown). */
    timeZone: string;
    /** Short offset label, for example 'GMT+1' or 'EST'. */
    zoneLabel: string;
    /**
     * True when the week shown is the recorded production week, not the calendar that was
     * passed in: that one was empty, unusable, or a stage calendar without the six teams.
     */
    isFallback: boolean;
    /** Monday to Sunday. */
    days: WeekDay[];
    /** The six review teams, lowest rating first, each with this week's time of its calls. */
    teams: TeamWeek[];
}

const HOME_ZONE = 'America/New_York';

const REVIEW_TITLE = /^Team (\w+) (Peer|Sensei) Review$/i;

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
    const review = REVIEW_TITLE.exec(event.title.trim());
    if (event.type === 'GAME_REVIEW_TIER' && review) {
        const team = review[1][0].toUpperCase() + review[1].slice(1).toLowerCase();
        const kind = review[2].toLowerCase() === 'peer' ? 'peer-review' : 'sensei-review';
        const title = `Team ${team} ${KIND_LABELS[kind].toLowerCase()}`;
        return {
            ...rule,
            entry: {
                id: `${kind}-${team}`,
                kind,
                label: KIND_LABELS[kind],
                title,
                team,
            },
        };
    }
    if (event.type === 'LECTURE_TIER') {
        // 'Calculation 1000+ with IM Kostya Kavutskiy' or 'Checkmate Patterns 0-1200 | GM Josh Friedel'.
        const [name, sensei] = event.title.split(/\||\s+with\s+/i).map((part) => part.trim());
        const { topic: title, level } = splitWorkshopName(name);
        const session = classSessionFor(title);
        return {
            ...rule,
            entry: {
                id: `workshop-${event.id ?? title}`,
                kind: 'workshop',
                title,
                label: KIND_LABELS.workshop,
                sensei: sensei || session?.teacherName,
                level: level ?? session?.audience,
            },
        };
    }
    return null;
}

/** Whether the series runs at this ET moment: it has started and has not ended. */
function runs(series: Series, et: DateTime): boolean {
    if (et < series.start) return false;
    if (series.until && et > series.until) return false;
    if (series.count !== null) {
        const weeks = Math.round(
            et.startOf('day').diff(series.start.startOf('day'), 'days').days / 7,
        );
        if (weeks >= series.count) return false;
    }
    return true;
}

const toAllSeries = (events: readonly CalendarEventInput[]) =>
    events.map(toSeries).filter((s): s is Series => s !== null);

/**
 * The series to show. The calendar that was passed in is the source when it knows all six
 * review teams, as production's does. A calendar that lacks a team is a stage's own (the dev
 * stage has one team, at made-up times), and an empty one is a failed request: both give the
 * recorded production calendar instead, so every time on the page is a real one.
 */
function pickSeries(events: readonly CalendarEventInput[]) {
    const live = toAllSeries(events);
    const known = new Set(live.map((s) => s.entry.team));
    return REVIEW_TEAMS.every((team) => known.has(team.name))
        ? { series: live, isFallback: false }
        : { series: toAllSeries(PRODUCTION_CALENDAR), isFallback: true };
}

/**
 * The visible week (Monday to Sunday of `now` in `timeZone`), grouped by day: every workshop and
 * every review team's peer review and sensei review, each at its local time. `teams` lists the
 * six review teams by rating with the same calls. A call that is off for this one week (EXDATE)
 * leaves the days but keeps its weekly time in its team's row.
 *
 * The source is the calendar passed in, or the recorded production week with
 * `isFallback: true` when that calendar is empty or lacks a team (see `pickSeries`).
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

    const { series, isFallback } = pickSeries(events);
    const entries: WeekEntry[] = [];
    const teams: TeamWeek[] = REVIEW_TEAMS.map(({ name, band }) => ({ name, band }));
    for (const s of series) {
        // ET dates around the visitor's week that fall on the series weekday.
        for (let offset = -1; offset <= 7; offset++) {
            const et = weekStart
                .setZone(HOME_ZONE)
                .plus({ days: offset })
                .set({ hour: s.start.hour, minute: s.start.minute, second: 0, millisecond: 0 });
            if (et.weekday !== s.start.weekday || et < weekStart || et >= weekEnd) continue;
            if (!runs(s, et)) continue;
            const local = et.setZone(zone).setLocale('en-US');
            const when: CallTime = {
                time: local.toFormat('h:mm a'),
                weekdayLong: local.toFormat('cccc'),
                startMs: et.toMillis(),
            };
            const team = teams.find((t) => t.name === s.entry.team);
            if (team && s.entry.kind !== 'workshop') {
                team[s.entry.kind === 'peer-review' ? 'peerReview' : 'senseiReview'] ??= when;
            }
            const off = s.exdates.includes(et.toFormat('yyyy-MM-dd'));
            if (!off && !entries.some((e) => e.id === s.entry.id)) {
                entries.push({ ...s.entry, ...when });
            }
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
        isFallback,
        days,
        teams,
    };
}
