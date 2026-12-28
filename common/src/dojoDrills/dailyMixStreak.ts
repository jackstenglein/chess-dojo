import { DAILY_MIX_START } from './dailyMix';

const DAY_MS = 86_400_000;

/**
 * The days up to this one could all be played until the end of it, as Daily Mix had only just
 * begun. After it, every day has to be played on the day itself.
 */
export const LAUNCH_END = '2027-01-02';

/** The zones where a day begins first and ends last. */
const FIRST_ZONE = 'Etc/GMT-14';
const LAST_ZONE = 'Etc/GMT+12';

/** A set that a member finished. */
export interface DailyMixCompletion {
    /** The day of the set (YYYY-MM-DD). */
    date: string;
    /** When the server saved the last answer, as an ISO time. */
    finishedAt: string;
    /** The member's time zone at that moment, e.g. Europe/Oslo. Unknown for the first sets. */
    timezone?: string;
}

export interface DailyMixStreak {
    /** Days in a row until now. Today only adds to it, and can't break it before it is over. */
    current: number;
    longest: number;
}

/** Returns the day (YYYY-MM-DD) that it is in a time zone. */
export function dateInTimezone(time: Date, timezone: string): string {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts(time);
    const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value;
    return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Returns the day by the end of which the sets of a day have to be finished to count. */
function lastDayFor(date: string): string {
    return date < LAUNCH_END ? LAUNCH_END : date;
}

/**
 * Whether a set was finished while its day was on for the member. If the time zone is not known,
 * it has to have been that day somewhere on Earth.
 */
export function isOnTime({ date, finishedAt, timezone }: DailyMixCompletion): boolean {
    const time = new Date(finishedAt);
    return (
        date >= DAILY_MIX_START &&
        date <= dateInTimezone(time, timezone ?? FIRST_ZONE) &&
        dateInTimezone(time, timezone ?? LAST_ZONE) <= lastDayFor(date)
    );
}

/**
 * Returns the days that count for the streak, oldest first. A day counts once, however many of its
 * sets were finished. Once a day has counted, the days that ended before it can't be filled in,
 * not even by moving to a time zone where it is still the day before.
 */
export function dailyMixStreakDays(completions: DailyMixCompletion[]): string[] {
    const days = new Set<string>();
    let latest = '';
    for (const completion of [...completions].sort(
        (a, b) => Date.parse(a.finishedAt) - Date.parse(b.finishedAt),
    )) {
        const { date } = completion;
        if (lastDayFor(date) < latest || !isOnTime(completion)) continue;
        days.add(date);
        if (date > latest) latest = date;
    }
    return [...days].sort();
}

/** Returns the number of a day, counted from 1970. */
const dayNumber = (date: string) => Date.parse(date) / DAY_MS;

/** Returns the day (YYYY-MM-DD) with a number. */
const dayAt = (number: number) => new Date(number * DAY_MS).toISOString().slice(0, 10);

/**
 * Returns the current and the longest streak. A missed day breaks the current streak only once it
 * can't be played for it any more.
 * @param days The days that count, from dailyMixStreakDays.
 * @param today The day it is for the member (YYYY-MM-DD).
 */
export function dailyMixStreak(days: string[], today: string): DailyMixStreak {
    let run = 0;
    let longest = 0;
    let last = -Infinity;
    for (const day of days.map(dayNumber)) {
        run = day === last + 1 ? run + 1 : 1;
        longest = Math.max(longest, run);
        last = day;
    }

    const played = new Set(days);
    let current = 0;
    for (let day = Math.max(last, dayNumber(today)); day >= dayNumber(DAILY_MIX_START); day--) {
        const date = dayAt(day);
        if (played.has(date)) current++;
        else if (lastDayFor(date) < today) break;
    }
    return { current, longest: Math.max(longest, current) };
}

/** How many days a week of a streak has. */
export const STREAK_WEEK = 7;

/** Returns which day of its week a streak is on, from 1 to 7, or 0 without a streak. */
export function streakWeekDay(current: number): number {
    return current && ((current - 1) % STREAK_WEEK) + 1;
}

/** Returns the days that still count if they are played today, oldest first. */
export function openStreakDays(today: string): string[] {
    const days: string[] = [];
    for (let day = dayNumber(today); day >= dayNumber(DAILY_MIX_START); day--) {
        if (lastDayFor(dayAt(day)) < today) break;
        days.unshift(dayAt(day));
    }
    return days;
}

/** Returns the day by the end of which today's sets, and any others still open, are due. */
export const streakDueDay = lastDayFor;
