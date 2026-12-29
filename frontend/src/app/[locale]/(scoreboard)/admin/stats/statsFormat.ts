import {
    ADMIN_ENGAGEMENT_DAY_BUCKETS,
    ADMIN_STATS_STARTER_LAUNCH,
    AdminEngagement,
    AdminEngagementPeriod,
    AdminEngagementRow,
    AdminEngagementTier,
    AdminStatsCustomPlanDay,
    AdminStatsDay,
    AdminStatsMonth,
    AdminStatsSnapshot,
    AdminStatsStarterWeek,
    AdminStatsWeek,
    AdminStatsYear,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';

/** How the page groups signups, usage and history. */
export type Period = 'day' | 'week' | 'month' | 'year';

/** The word for one period, for titles like "New accounts by week". */
export const PERIOD_UNITS: Record<Period, string> = {
    day: 'day',
    week: 'week',
    month: 'month',
    year: 'year',
};

/**
 * The signup counts of one period, keyed by YYYY-MM-DD (a day, or the Monday of a
 * week), YYYY-MM or YYYY.
 */
export type SignupRow = Required<Omit<AdminStatsMonth, 'month'>> & { key: string };

const DAY_MS = 24 * 60 * 60 * 1000;

/** Accounts from a signup period that ever paid: paying now or canceled since. */
export function convertedCount(row: Pick<AdminStatsMonth, 'paying' | 'churned'>): number {
    return row.paying + row.churned;
}

/** Returns part / whole as a percentage, or null when whole is 0. */
export function percent(part: number, whole: number): number | null {
    return whole > 0 ? (100 * part) / whole : null;
}

/** Formats a percentage to one decimal, or a dash for null. */
export function formatPercent(value: number | null): string {
    return value === null ? '–' : `${value.toFixed(1)}%`;
}

/** Formats YYYY-MM as e.g. "Nov 2026". */
export function formatMonth(month: string): string {
    const [year, m] = month.split('-').map(Number);
    return new Date(Date.UTC(year, m - 1, 1)).toLocaleDateString('en-US', {
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
    });
}

/** Formats a week's Monday (YYYY-MM-DD) as e.g. "Nov 23", or "Nov 23, 2026" with the year. */
export function formatWeek(week: string, withYear = false): string {
    return new Date(`${week}T00:00:00Z`).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: withYear ? 'numeric' : undefined,
        timeZone: 'UTC',
    });
}

/** Formats a period key (a day, a week's Monday, a month or a year). */
export function formatPeriod(key: string, period: Period, withYear = false): string {
    if (period === 'year') return key;
    return period === 'month' ? formatMonth(key) : formatWeek(key, withYear);
}

/** Formats a period key for a table row or a menu, e.g. "Week of Nov 23, 2026". */
export function formatPeriodLong(key: string, period: Period): string {
    return (period === 'week' ? 'Week of ' : '') + formatPeriod(key, period, true);
}

/** Returns the key of the period a date falls in. */
export function periodOf(date: Date, period: Period): string {
    const day = date.toISOString().slice(0, 10);
    if (period === 'week') return weekOf(date);
    if (period === 'month') return day.slice(0, 7);
    if (period === 'year') return day.slice(0, 4);
    return day;
}

/** Formats minutes as hours, e.g. "1,234.5". */
export function formatHours(minutes: number): string {
    return (minutes / 60).toLocaleString('en-US', {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
    });
}

/** Returns the Monday (UTC) starting the week of the given date, as YYYY-MM-DD. */
export function weekOf(date: Date): string {
    const day = (date.getUTCDay() + 6) % 7; // Monday = 0
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - day))
        .toISOString()
        .slice(0, 10);
}

/**
 * Returns the keys of the last count periods up to and including the current one,
 * oldest first. A count of 0 starts from first (or the current period without it).
 */
export function periodKeys(period: Period, count: number, now: Date, first?: string): string[] {
    const keys: string[] = [];
    if (period === 'week' || period === 'day') {
        const step = (period === 'week' ? 7 : 1) * DAY_MS;
        const end = Date.parse(`${periodOf(now, period)}T00:00:00Z`);
        let start = end - (count - 1) * step;
        if (count <= 0) start = first ? Date.parse(`${first}T00:00:00Z`) : end;
        for (let t = start; t <= end; t += step) {
            keys.push(new Date(t).toISOString().slice(0, 10));
        }
        return keys;
    }
    if (period === 'year') {
        const end = now.getUTCFullYear();
        const start = count <= 0 ? Number(first ?? end) : end - count + 1;
        for (let year = start; year <= end; year++) {
            keys.push(String(year));
        }
        return keys;
    }

    const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    let start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - count + 1, 1));
    if (count <= 0) {
        const [year, m] = (first ?? end.toISOString().slice(0, 7)).split('-').map(Number);
        start = new Date(Date.UTC(year, m - 1, 1));
    }
    for (
        let d = start;
        d <= end;
        d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))
    ) {
        keys.push(d.toISOString().slice(0, 7));
    }
    return keys;
}

const emptyRow = (key: string): SignupRow => ({
    key,
    signups: 0,
    free: 0,
    paying: 0,
    churned: 0,
    complimentary: 0,
    onboarded: 0,
    active30: 0,
    starterStarted: 0,
    starterFinished: 0,
    profileCreated: 0,
    sources: {},
});

/** The signup periods the stats hold. Days only go back a few months. */
export interface SignupPeriods {
    months: AdminStatsMonth[];
    weeks?: AdminStatsWeek[];
    days?: AdminStatsDay[];
    years?: AdminStatsYear[];
}

/**
 * Returns the signup rows of the last count periods up to and including the current
 * one, filling periods without signups with zeros, oldest first. A count of 0
 * returns every period from the first signup.
 */
export function signupRows(
    { months, weeks, days, years }: SignupPeriods,
    period: Period,
    count: number,
    now: Date,
): SignupRow[] {
    let rows: SignupRow[];
    if (period === 'week') {
        rows = (weeks ?? []).map(({ week, ...row }) => ({ ...emptyRow(week), ...row }));
    } else if (period === 'day') {
        rows = (days ?? []).map(({ day, ...row }) => ({ ...emptyRow(day), ...row }));
    } else if (period === 'year') {
        rows = (years ?? []).map(({ year, ...row }) => ({ ...emptyRow(year), ...row }));
    } else {
        rows = months.map(({ month, ...row }) => ({ ...emptyRow(month), ...row }));
    }
    const byKey = new Map(rows.map((row) => [row.key, row]));
    return periodKeys(period, count, now, rows[0]?.key).map(
        (key) => byKey.get(key) ?? emptyRow(key),
    );
}

/** The order sources are stacked in a chart; anything else follows by name. */
const SOURCE_ORDER = [
    'YouTube',
    'Twitch',
    'Google',
    'Reddit',
    'Discord',
    'Twitter',
    'Facebook',
    'Friend/Word of Mouth',
    'Other',
    'Not answered',
];

/** Returns one chart series per signup source: its signups in each row. */
export function sourceSeries(rows: SignupRow[]): { source: string; data: number[] }[] {
    const sources = new Set(rows.flatMap((row) => Object.keys(row.sources)));
    const rank = (source: string) => {
        const index = SOURCE_ORDER.indexOf(source);
        return index < 0 ? SOURCE_ORDER.length : index;
    };
    return [...sources]
        .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
        .map((source) => ({ source, data: rows.map((row) => row.sources[source] ?? 0) }));
}

/**
 * The day new sign-ups on the live site began starting on the Dojo Starter Plan.
 * Starter Plan history starts here; anything earlier is testing.
 */
export const STARTER_PLAN_LAUNCH_DAY = ADMIN_STATS_STARTER_LAUNCH.slice(0, 10);

/** Returns the starter task weeks of the last count weeks, filling empty weeks with zeros. */
export function starterRows(
    weeks: AdminStatsStarterWeek[],
    count: number,
    now: Date,
    first: string | undefined = weeks[0]?.week,
): AdminStatsStarterWeek[] {
    const byWeek = new Map(weeks.map((w) => [w.week, w]));
    return periodKeys('week', count, now, first).map(
        (week) => byWeek.get(week) ?? { week, free: 0, paying: 0 },
    );
}

/** Returns the last snapshot of each period, oldest first, keyed by its period. */
export function historyByPeriod(
    history: AdminStatsSnapshot[],
    period: Period,
): (AdminStatsSnapshot & { key: string })[] {
    const byKey = new Map<string, AdminStatsSnapshot>();
    for (const snapshot of history) {
        const key = periodOf(new Date(`${snapshot.date}T00:00:00Z`), period);
        byKey.set(key, snapshot); // history is oldest first, so the last one wins
    }
    return [...byKey.entries()].map(([key, snapshot]) => ({ ...snapshot, key }));
}

/**
 * Returns the snapshot from a week before now: the latest one saved at least 7 days
 * ago, as long as it is no older than 10 days. Undefined until there is one.
 */
export function snapshotWeekAgo(
    history: AdminStatsSnapshot[],
    now: Date,
): AdminStatsSnapshot | undefined {
    const today = Date.parse(now.toISOString().slice(0, 10) + 'T00:00:00Z');
    let result: AdminStatsSnapshot | undefined;
    for (const snapshot of history) {
        const daysAgo = (today - Date.parse(`${snapshot.date}T00:00:00Z`)) / DAY_MS;
        if (daysAgo >= 7 && daysAgo <= 10) result = snapshot;
    }
    return result;
}

/**
 * Says whether the use of the Starter Plan went up or down: the tasks completed and the
 * members who started it in the last 7 days, against the 7 days before. Undefined until
 * there are two weeks to compare.
 * @param tasks The tasks completed each day.
 * @param started The members who had started the plan by the end of each day.
 */
export function starterTrend(
    tasks: number[],
    started: number[],
): { direction: 'up' | 'down' | 'flat'; title: string; detail: string } | undefined {
    const last = tasks.length - 1;
    if (last < 13) return undefined;
    const total = (from: number, to: number) =>
        tasks.slice(from, to + 1).reduce((sum, n) => sum + n, 0);
    const now = total(last - 6, last);
    const before = total(last - 13, last - 7);
    const startedNow = started[last] - started[last - 7];
    const startedBefore = started[last - 7] - (started[last - 14] ?? 0);

    const direction = now > before ? 'up' : now < before ? 'down' : 'flat';
    const size = before > 0 ? ` ${formatPercent((Math.abs(now - before) / before) * 100)}` : '';
    const count = (n: number) => n.toLocaleString('en-US');
    return {
        direction,
        title:
            direction === 'flat'
                ? 'Usage is unchanged from the week before'
                : `Usage is ${direction}${size} from the week before`,
        detail: `Last 7 days: ${count(now)} tasks completed, ${count(startedNow)} members started. The 7 days before: ${count(before)} tasks, ${count(startedBefore)} started.`,
    };
}

/** Formats a change as e.g. "+12 vs last week", or undefined without one. */
export function formatChange(now: number, before: number | undefined): string | undefined {
    if (before === undefined) return undefined;
    const change = now - before;
    return `${change > 0 ? '+' : ''}${change.toLocaleString('en-US')} vs last week`;
}

/** How many periods of custom plans the chart shows, counting back from now. */
const CUSTOM_PLAN_PERIODS: Record<Period, number> = { day: 30, week: 26, month: 24, year: 0 };

/**
 * Returns the custom plans made in each of the latest periods, oldest first,
 * with empty periods as zeros. Never starts before the first plan.
 */
export function customPlanRows(
    days: AdminStatsCustomPlanDay[],
    period: Period,
    now: Date,
): { key: string; plans: number; members: number }[] {
    if (days.length === 0) return [];
    const totals = new Map<string, { plans: number; members: number }>();
    for (const { day, plans, members } of days) {
        const key = periodOf(new Date(`${day}T00:00:00Z`), period);
        const row = totals.get(key) ?? { plans: 0, members: 0 };
        row.plans += plans;
        row.members += members;
        totals.set(key, row);
    }
    const first = [...totals.keys()].sort()[0];
    return periodKeys(period, CUSTOM_PLAN_PERIODS[period], now, first)
        .filter((key) => key >= first)
        .map((key) => ({ key, plans: 0, members: 0, ...totals.get(key) }));
}

/** How a key metric moved against the period before. */
export interface ScoreChange {
    /** E.g. "+12 (+8.3%)", "No change", or a dash when either side is unknown. */
    text: string;
    direction: 'up' | 'down' | 'same' | 'unknown';
}

/**
 * Describes the change of a key metric from the period before.
 * @param format Formats the size of the change, e.g. as hours.
 */
export function scoreChange(
    current: number | null | undefined,
    previous: number | null | undefined,
    format: (value: number) => string = (value) => value.toLocaleString('en-US'),
): ScoreChange {
    if (current === null || current === undefined || previous === null || previous === undefined) {
        return { text: '–', direction: 'unknown' };
    }
    const change = current - previous;
    if (change === 0) return { text: 'No change', direction: 'same' };
    const sign = change > 0 ? '+' : '−';
    const share =
        previous > 0 ? ` (${sign}${Math.abs((100 * change) / previous).toFixed(1)}%)` : '';
    return {
        text: `${sign}${format(Math.abs(change))}${share}`,
        direction: change > 0 ? 'up' : 'down',
    };
}

/** Formats a task name for a table: Dojo task names hold a {{count}} placeholder. */
export function formatTaskName(name: string): string {
    return name
        .replace(/\{\{count\}\}/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * Formats a saved time zone. The calendar saves a fixed offset as Etc/GMT+5,
 * whose sign is the reverse of the usual one: Etc/GMT+5 is UTC-5.
 */
export function formatTimezone(timezone: string): string {
    const match = /^Etc\/GMT([+-])(\d+)$/.exec(timezone);
    if (!match) return timezone === 'Etc/GMT' ? 'UTC' : timezone;
    if (match[2] === '0') return 'UTC';
    return `UTC${match[1] === '+' ? '-' : '+'}${match[2]}`;
}

const emptyEngagementTier = (buckets: number): AdminEngagementTier => ({
    active: 0,
    minutes: 0,
    medianMinutes: 0,
    fresh: 0,
    returning: 0,
    back: 0,
    lapsed: 0,
    days: new Array<number>(buckets).fill(0),
    activeDays: 0,
});

/**
 * Returns the engagement rows of the last count periods up to and including
 * the one the data ends in, filling periods without activity with zeros,
 * oldest first. A count of 0 returns every period from the first.
 */
export function engagementRows(
    engagement: AdminEngagement,
    period: AdminEngagementPeriod,
    count: number,
): AdminEngagementRow[] {
    const rows =
        period === 'day'
            ? engagement.days
            : period === 'week'
              ? engagement.weeks
              : period === 'year'
                ? (engagement.years ?? [])
                : engagement.months;
    const byKey = new Map(rows.map((row) => [row.key, row]));
    const buckets = ADMIN_ENGAGEMENT_DAY_BUCKETS[period].length;
    const end = new Date(`${engagement.endDay}T00:00:00Z`);
    return periodKeys(period, count, end, rows[0]?.key).map(
        (key) =>
            byKey.get(key) ?? {
                key,
                free: emptyEngagementTier(buckets),
                paid: emptyEngagementTier(buckets),
                medianMinutes: 0,
            },
    );
}

/** Names the "days active" buckets of a period, e.g. "1 day", "2–3 days", "4–7 days". */
export function dayBucketLabels(period: AdminEngagementPeriod): string[] {
    const buckets = ADMIN_ENGAGEMENT_DAY_BUCKETS[period];
    const most = period === 'week' ? 7 : period === 'day' ? 1 : 366;
    return buckets.map((from, i) => {
        const to = i + 1 < buckets.length ? buckets[i + 1] - 1 : most;
        if (i + 1 === buckets.length && most > 7) return `${from}+ days`;
        if (from === to) return `${from} day${from === 1 ? '' : 's'}`;
        return `${from}–${to} days`;
    });
}
