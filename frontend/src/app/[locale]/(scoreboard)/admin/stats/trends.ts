import {
    ADMIN_STARTER_GROUPS,
    AdminStarterGroup,
    AdminStatsSnapshot,
    AdminUsageMetrics,
    AdminUsagePeriodRow,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import {
    historyByPeriod,
    Period,
    PERIOD_UNITS,
    periodOf,
    SignupPeriods,
    signupRows,
} from './statsFormat';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The colours of the charts, in the order they are given to series. */
export const SERIES_COLORS = [
    '#338ced',
    '#e76624',
    '#00a888',
    '#d28e05',
    '#e24d8b',
    '#0aac23',
    '#9887ef',
    '#eb6263',
];
/** What does not deserve a colour of its own, such as "Other". */
export const NEUTRAL_COLOR = '#8a8f98';

export const FREE_SERIES = { label: 'Free', color: SERIES_COLORS[0] };
export const PAID_SERIES = { label: 'Paid', color: SERIES_COLORS[1] };

/** How far back the charts go, and what one bar or point covers. */
export interface TrendRange {
    label: string;
    period: Period;
    /** How many periods are shown. 0 goes back to the start. */
    count: number;
}

export const TREND_RANGES: TrendRange[] = [
    { label: '1M', period: 'day', count: 30 },
    { label: '3M', period: 'week', count: 13 },
    { label: '6M', period: 'week', count: 26 },
    { label: '1Y', period: 'month', count: 12 },
    { label: '2Y', period: 'month', count: 24 },
    { label: 'All', period: 'month', count: 0 },
];

/** Whose numbers are shown. */
export type Who = 'everyone' | 'free' | 'paid';

/** The kinds of member every split has: subscribed now, and everyone else. */
export type TierKey = 'free' | 'paid';

/** Returns the kinds of member that are shown. */
export const tiersOf = (who: Who): TierKey[] => (who === 'everyone' ? ['free', 'paid'] : [who]);

/** Returns part / whole as a percentage, or null when there is no whole. */
export const shareOf = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : null);

/**
 * Returns shareOf, or null when the part is larger than the whole. The accounts of past
 * periods are worked back from today's, so they can come out lower than the members active then.
 */
export const shareOfAccounts = (members: number, accounts: number) =>
    members > accounts ? null : shareOf(members, accounts);

/** Returns e.g. "in the last 13 weeks", or "since the start". */
export function rangeName({ period, count }: TrendRange): string {
    return count > 0 ? `in the last ${count} ${PERIOD_UNITS[period]}s` : 'since the start';
}

/** Returns the last full day (UTC) before a time, as YYYY-MM-DD. */
export function lastFullDay(time: string | Date): string {
    const day = Math.floor(new Date(time).getTime() / DAY_MS) - 1;
    return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/** Whether every day of a period has passed by the end of endDay. */
export function isComplete(key: string, period: Period, endDay: string): boolean {
    const next = new Date(Date.parse(`${endDay}T00:00:00Z`) + DAY_MS);
    return key < periodOf(next, period);
}

/** The rows a range shows, and the same number of rows before them to compare with. */
export interface TrendWindow<T> {
    rows: T[];
    /** Missing when the data does not go back that far. */
    before?: T[];
}

/**
 * Picks the rows of a range. A day, week or month that is still running is left
 * out, since it always looks like a drop.
 * @param rows Every row there is, oldest first, without gaps.
 */
export function trendWindow<T extends { key: string }>(
    rows: T[],
    { period, count }: Pick<TrendRange, 'period' | 'count'>,
    endDay: string,
): TrendWindow<T> {
    const complete = rows.filter((row) => isComplete(row.key, period, endDay));
    if (count <= 0) return { rows: complete };
    const from = complete.length - count;
    return {
        rows: complete.slice(Math.max(0, from)),
        before: from >= count ? complete.slice(from - count, from) : undefined,
    };
}

export const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
export const average = (values: number[]) => (values.length ? sum(values) / values.length : 0);

/** How a number moved: by how much of what it was, or in percentage points. */
export interface Trend {
    direction: 'up' | 'down' | 'flat';
    /** E.g. "8%" or "2.1 pts"; empty when there was nothing before. */
    size: string;
}

/**
 * Compares a number with the one before it.
 * @param points Whether the numbers are percentages, which differ by points.
 */
export function trendOf(
    current: number | null,
    before: number | null | undefined,
    points = false,
): Trend | undefined {
    if (current === null || before === null || before === undefined) return undefined;
    const change = points ? current - before : before > 0 ? (current / before - 1) * 100 : 0;
    const rounded = Math.abs(change) >= 10 ? Math.round(change) : Math.round(change * 10) / 10;
    if (!points && before === 0 && current > 0) return { direction: 'up', size: '' };
    const direction = rounded > 0 ? 'up' : rounded < 0 ? 'down' : 'flat';
    const size = Math.abs(rounded).toLocaleString('en-US');
    return { direction, size: direction === 'flat' ? '' : `${size}${points ? ' pts' : '%'}` };
}

const METRICS = ['members', 'updates', 'completed', 'minutes', 'points'] as const;

/** One period of training activity, split into free and paid members. */
export interface ActivityRow {
    key: string;
    free: AdminUsageMetrics;
    paid: AdminUsageMetrics;
}

/**
 * Splits training activity into paid members and everyone else.
 * @param all The activity of every member.
 * @param paying The activity of the members subscribed now.
 */
export function activityRows(
    all: AdminUsagePeriodRow[],
    paying: AdminUsagePeriodRow[],
): ActivityRow[] {
    const paid = new Map(paying.map((row) => [row.key, row.all]));
    return all.map((row) => {
        const mine = paid.get(row.key);
        const free = {} as AdminUsageMetrics;
        const pays = {} as AdminUsageMetrics;
        for (const metric of METRICS) {
            pays[metric] = mine?.[metric] ?? 0;
            free[metric] = Math.max(0, row.all[metric] - pays[metric]);
        }
        return { key: row.key, free, paid: pays };
    });
}

/** One period of numbers that are saved per day. */
export interface DailyRow {
    key: string;
    /** The indexes of the first and last day of the period, both included. */
    from: number;
    to: number;
}

/**
 * Splits daily numbers into the periods of a range. Numbers that only began
 * recently are split into shorter periods, so there is a line to look at.
 */
export function dailyWindow(
    firstDay: string,
    length: number,
    range: TrendRange,
): TrendWindow<DailyRow> & { period: Period } {
    const first = Date.parse(`${firstDay}T00:00:00Z`);
    // The last day is the one the numbers were built on, which had only just begun.
    const days = length - 1;
    const endDay = new Date(first + (days - 1) * DAY_MS).toISOString().slice(0, 10);
    const finer: Partial<Record<Period, Period>> = { year: 'month', month: 'week', week: 'day' };

    let period = range.period;
    let count = range.count;
    for (;;) {
        const rows: DailyRow[] = [];
        for (let i = 0; i < days; i++) {
            const key = periodOf(new Date(first + i * DAY_MS), period);
            const row = rows[rows.length - 1];
            if (row?.key === key) row.to = i;
            else rows.push({ key, from: i, to: i });
        }
        const window = trendWindow(rows, { period, count }, endDay);
        const next = finer[period];
        if (window.rows.length >= 4 || !next) return { ...window, period };
        period = next;
        // There are too few days for the range, so all of them fit in it.
        count = 0;
    }
}

/** Adds up the daily numbers of every group of training cohorts. */
export function addGroups<S extends { [K in keyof S]: number[] }>(
    series: Record<AdminStarterGroup, S>,
): S {
    const groups = ADMIN_STARTER_GROUPS.map((group) => series[group]);
    return Object.fromEntries(
        (Object.keys(groups[0]) as (keyof S)[]).map((field) => [
            field,
            groups[0][field].map((_, i) => sum(groups.map((group) => group[field][i]))),
        ]),
    ) as S;
}

/**
 * Returns the last nightly snapshot of each period of a range, or of shorter
 * periods while there are too few of them to draw a line.
 */
export function snapshotRows(
    history: AdminStatsSnapshot[],
    range: TrendRange,
): { rows: (AdminStatsSnapshot & { key: string })[]; period: Period } {
    const rows = historyByPeriod(history, range.period);
    if (rows.length >= 4) return { rows: rows.slice(-range.count), period: range.period };
    const weeks = historyByPeriod(history, 'week');
    if (range.period === 'month' && weeks.length >= 4) return { rows: weeks, period: 'week' };
    return { rows: historyByPeriod(history, 'day'), period: 'day' };
}

/** How many accounts there were, split by whether they pay now. */
export type Accounts = Record<TierKey, number>;

/**
 * Returns how many accounts there were at the end of each period, oldest
 * first: the totals now, less everyone who signed up later. Free and paid are
 * what the account is now.
 */
export function accountsByPeriod(
    stats: SignupPeriods,
    period: Period,
    now: Date,
    accounts: Accounts,
): (Accounts & { key: string })[] {
    const rows = signupRows(stats, period, 0, now);
    const result: (Accounts & { key: string })[] = [];
    let { free, paid } = accounts;
    for (let i = rows.length - 1; i >= 0; i--) {
        result.push({ key: rows[i].key, free, paid });
        free -= rows[i].signups - rows[i].paying;
        paid -= rows[i].paying;
    }
    return result.reverse();
}

/**
 * Puts a chart's tooltip above the plot, in line with the bar or point. At the pointer, where
 * it goes otherwise, a finger covers it on a phone.
 */
export const TOOLTIP_ABOVE = { tooltip: { anchor: 'chart', position: 'top' } } as const;
