import {
    ADMIN_ENGAGEMENT_DAY_BUCKETS,
    ADMIN_RETENTION_WINDOWS,
    AdminEngagement,
    AdminEngagementPeriod,
    AdminEngagementRow,
    AdminEngagementTier,
    AdminRetentionRow,
    AdminRetentionTier,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import { ScorecardBuilder } from './scorecard';
import { fromEpochDay, toEpochDay, USAGE_KINDS, UsageFacts } from './usage';

/** How many of the most recent periods to return; 0 returns every one. */
export const ENGAGEMENT_LIMITS: Record<AdminEngagementPeriod, number> = {
    day: 31,
    week: 53,
    month: 0,
    year: 0,
};

const TIERS = 2; // free, paid
const PAID = 1;

/** The days a member logged training, oldest first, and the minutes logged on each. */
interface MemberDays {
    days: number[];
    minutes: number[];
}

/** Returns the number of a day's period, counting up by one per period. */
export function periodNumber(epochDay: number, period: AdminEngagementPeriod): number {
    if (period === 'day') return epochDay;
    // 1970-01-01 was a Thursday, so day 4 was the first Monday.
    if (period === 'week') return Math.floor((epochDay - 4) / 7);
    const date = new Date(epochDay * 86_400_000);
    if (period === 'year') return date.getUTCFullYear();
    return date.getUTCFullYear() * 12 + date.getUTCMonth();
}

/** Returns the key of a period number: the day, the week's Monday or the month. */
export function periodName(number: number, period: AdminEngagementPeriod): string {
    if (period === 'day') return fromEpochDay(number);
    if (period === 'week') return fromEpochDay(number * 7 + 4);
    if (period === 'year') return String(number);
    const month = (number % 12) + 1;
    return `${Math.floor(number / 12)}-${month < 10 ? '0' : ''}${month}`;
}

function median(values: number[]): number {
    if (values.length === 0) return 0;
    values.sort((a, b) => a - b);
    const middle = values.length >> 1;
    return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
}

/** Returns each member's active days up to and including endDay. */
function memberDays(facts: UsageFacts, endDay: number): MemberDays[] {
    const members: MemberDays[] = Array.from({ length: facts.userKinds.length }, () => ({
        days: [],
        minutes: [],
    }));
    // Rows are sorted by day, so each member's days come out in order.
    for (let row = 0; row < facts.rows; row++) {
        const day = facts.startDay + facts.day[row];
        if (day > endDay) break;
        const { days, minutes } = members[facts.user[row]];
        if (days[days.length - 1] !== day) {
            days.push(day);
            minutes.push(0);
        }
        minutes[minutes.length - 1] += facts.minutes[row];
    }
    return members;
}

function engagementRows(
    facts: UsageFacts,
    members: MemberDays[],
    endDay: number,
    period: AdminEngagementPeriod,
): AdminEngagementRow[] {
    const first = periodNumber(facts.startDay, period);
    const count = periodNumber(endDay, period) - first + 1;
    if (count <= 0) return [];

    const limit = ENGAGEMENT_LIMITS[period];
    const from = limit > 0 ? Math.max(0, count - limit) : 0;
    const buckets = ADMIN_ENGAGEMENT_DAY_BUCKETS[period];

    /** The period (counted from the first) of every day there is. */
    const periodOfDay = new Int32Array(endDay - facts.startDay + 1);
    for (let i = 0; i < periodOfDay.length; i++) {
        periodOfDay[i] = periodNumber(facts.startDay + i, period) - first;
    }

    const counter = () => Array.from({ length: TIERS }, () => new Float64Array(count));
    const active = counter();
    const minutes = counter();
    const fresh = counter();
    const returning = counter();
    const back = counter();
    const lapsed = counter();
    const activeDays = counter();
    const days = Array.from({ length: TIERS }, () => new Int32Array(count * buckets.length));
    /** The minutes of each active member, for the medians; only kept for the periods returned. */
    const memberMinutes = Array.from({ length: TIERS }, () =>
        Array.from({ length: count - from }, (): number[] => []),
    );

    members.forEach((member, user) => {
        const tier = facts.userKinds[user] === USAGE_KINDS.indexOf('paying') ? PAID : 0;
        let previous = -1;
        let i = 0;
        while (i < member.days.length) {
            const p = periodOfDay[member.days[i] - facts.startDay];
            let dayCount = 0;
            let minuteCount = 0;
            while (i < member.days.length && periodOfDay[member.days[i] - facts.startDay] === p) {
                dayCount++;
                minuteCount += Math.max(0, member.minutes[i]);
                i++;
            }

            active[tier][p]++;
            minutes[tier][p] += minuteCount;
            activeDays[tier][p] += dayCount;
            let bucket = buckets.length - 1;
            while (bucket > 0 && dayCount < buckets[bucket]) bucket--;
            days[tier][p * buckets.length + bucket]++;
            if (p >= from) memberMinutes[tier][p - from].push(minuteCount);

            if (previous < 0) {
                fresh[tier][p]++;
            } else if (previous === p - 1) {
                returning[tier][p]++;
            } else {
                back[tier][p]++;
                lapsed[tier][previous + 1]++;
            }
            previous = p;
        }
        if (previous >= 0 && previous + 1 < count) lapsed[tier][previous + 1]++;
    });

    const rows: AdminEngagementRow[] = [];
    for (let p = from; p < count; p++) {
        const tier = (t: number): AdminEngagementTier => ({
            active: active[t][p],
            minutes: minutes[t][p],
            medianMinutes: median([...memberMinutes[t][p - from]]),
            fresh: fresh[t][p],
            returning: returning[t][p],
            back: back[t][p],
            lapsed: lapsed[t][p],
            days: Array.from(days[t].subarray(p * buckets.length, (p + 1) * buckets.length)),
            activeDays: activeDays[t][p],
        });
        rows.push({
            key: periodName(first + p, period),
            free: tier(0),
            paid: tier(PAID),
            medianMinutes: median([
                ...memberMinutes[0][p - from],
                ...memberMinutes[PAID][p - from],
            ]),
        });
    }
    return rows;
}

/** Returns the last day of a YYYY-MM month, in days since 1970-01-01. */
function lastDayOfMonth(month: string): number {
    const [year, m] = month.split('-').map(Number);
    return Math.floor(Date.UTC(year, m, 1) / 86_400_000) - 1;
}

function retentionRows(
    facts: UsageFacts,
    members: MemberDays[],
    endDay: number,
): AdminRetentionRow[] {
    const rows = new Map<string, AdminRetentionRow>();
    for (const month of Object.keys(facts.signups).sort()) {
        const monthEnd = lastDayOfMonth(month);
        const [free, paid] = facts.signups[month];
        const tier = (count: number): AdminRetentionTier => ({
            members: count,
            active: ADMIN_RETENTION_WINDOWS.map((w) => (monthEnd + w.to <= endDay ? 0 : null)),
        });
        if (toEpochDay(`${month}-01`) <= endDay) {
            rows.set(month, { month, free: tier(free), paid: tier(paid) });
        }
    }

    members.forEach((member, user) => {
        const created = facts.userCreated[user];
        if (created < 0) return;
        const row = rows.get(fromEpochDay(created).slice(0, 7));
        if (!row) return;
        const tier = facts.userKinds[user] === USAGE_KINDS.indexOf('paying') ? row.paid : row.free;
        ADMIN_RETENTION_WINDOWS.forEach((window, w) => {
            if (tier.active[w] === null) return;
            const from = created + window.from;
            const to = created + window.to;
            if (member.days.some((day) => day >= from && day <= to)) {
                tier.active[w] = (tier.active[w] ?? 0) + 1;
            }
        });
    });
    return [...rows.values()];
}

/**
 * Returns how many members logged training in each day, week and month, how
 * often and for how long, whether they were new, returning or back after a
 * gap, and how many of each sign-up month kept logging. Ends on the last full
 * day before the facts were built.
 */
export function usageEngagement(facts: UsageFacts): AdminEngagement {
    const endDay = ScorecardBuilder.lastFullDay(new Date(facts.builtAt));
    const members = memberDays(facts, endDay);
    const hasActivity = facts.rows > 0 && endDay >= facts.startDay;
    const rows = (period: AdminEngagementPeriod) =>
        hasActivity ? engagementRows(facts, members, endDay, period) : [];
    return {
        endDay: fromEpochDay(endDay),
        days: rows('day'),
        weeks: rows('week'),
        months: rows('month'),
        years: rows('year'),
        retention: retentionRows(facts, members, endDay),
    };
}
