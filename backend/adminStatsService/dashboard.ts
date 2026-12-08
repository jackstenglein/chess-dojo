import {
    ADMIN_PAID_TIERS,
    ADMIN_STATS_CUSTOM_PLAN_LAUNCH,
    ADMIN_STATS_STARTER_LAUNCH,
    AdminDashboard,
    AdminDashboardActivity,
    AdminEngagementPeriod,
    AdminPaidTier,
    AdminPlanAdoption,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import { periodName, periodNumber } from './engagement';
import { SubscribedPeriod, SubscriptionHistory, toPaidTier } from './lifetime';
import { hasStartedStarterPlan, starterTaskTimes, StatsUser } from './stats';
import { fromEpochDay, toEpochDay, UsageEntry } from './usage';

const DAY_MS = 24 * 60 * 60 * 1000;
const toDay = (ms: number) => Math.floor(ms / DAY_MS);
const EARLIEST_DAY = toEpochDay('2020-01-01');
const GROUPINGS: AdminEngagementPeriod[] = ['day', 'week', 'month', 'year'];
/** Timeline entries that are not progress on a task. */
const NON_TASK_REQUIREMENTS = new Set(['GameSubmission', 'Graduation']);

/**
 * Collects the days each paid member logged progress on a task, the same
 * activity the training usage counts.
 */
export class ActiveDays {
    readonly days = new Map<string, Set<number>>();

    /** @param history When each member was subscribed; only those members are kept. */
    constructor(private readonly history: SubscriptionHistory) {}

    add(entry: UsageEntry) {
        if (!entry.owner || !this.history.periods.has(entry.owner)) return;
        if (!entry.requirementId || NON_TASK_REQUIREMENTS.has(entry.requirementId)) return;
        const day = toEpochDay((entry.date || entry.createdAt || entry.id || '').slice(0, 10));
        if (Number.isNaN(day) || day < EARLIEST_DAY) return;
        let days = this.days.get(entry.owner);
        if (!days) this.days.set(entry.owner, (days = new Set()));
        days.add(day);
    }
}

/** Joins periods that overlap or touch, whatever their tier. */
export function unionPeriods(periods: SubscribedPeriod[]): SubscribedPeriod[] {
    const union: SubscribedPeriod[] = [];
    for (const period of [...periods].sort((a, b) => a.start - b.start)) {
        const last = union[union.length - 1];
        if (last && period.start <= last.end + 1) last.end = Math.max(last.end, period.end);
        else union.push({ start: period.start, end: period.end });
    }
    return union;
}

/** Returns the day the member made their first custom plan that still exists, or undefined. */
function customPlanDay(user: StatsUser): number | undefined {
    const days = (user.customPlans ?? [])
        .map((plan) => (plan.createdAt ? toDay(Date.parse(plan.createdAt)) : NaN))
        .filter((day) => !Number.isNaN(day));
    return days.length ? Math.min(...days) : undefined;
}

/**
 * Returns the day the member began the Dojo Starter Plan: the first starter
 * task they marked done, else when they joined (or the launch, if later).
 */
export function starterPlanDay(
    user: StatsUser,
    created: number,
    launch: number,
): number | undefined {
    if (!hasStartedStarterPlan(user.tutorials)) return undefined;
    const times = starterTaskTimes(user.tutorials);
    return times.length ? toDay(Math.min(...times)) : Math.max(created, launch);
}

/**
 * Builds the numbers behind the Overview charts.
 * @param users Every account.
 * @param history When each member had a paid subscription, and in which tier.
 * @param activeDays The days paid members logged progress on a task.
 * @param starterPercent The share of Starter Plan tasks done (0 to 100), by username,
 *   of the members who began it.
 * @param now The time the numbers are built.
 */
export function buildDashboard(
    users: StatsUser[],
    history: SubscriptionHistory,
    activeDays: Map<string, Set<number>>,
    starterPercent: Map<string, number>,
    now: Date,
): AdminDashboard {
    const today = toDay(now.getTime());
    const launch = toDay(Date.parse(ADMIN_STATS_STARTER_LAUNCH));

    const createdDays = new Map<string, number>();
    let first = today;
    for (const user of users) {
        const created = user.createdAt ? toDay(Date.parse(user.createdAt)) : NaN;
        if (Number.isNaN(created) || created > today) continue;
        createdDays.set(user.username, Math.max(created, EARLIEST_DAY));
        first = Math.min(first, Math.max(created, EARLIEST_DAY));
    }
    for (const start of history.starts) {
        if (start.day >= EARLIEST_DAY) first = Math.min(first, start.day);
    }

    const length = today - first + 1;
    const zeros = () => new Array<number>(length).fill(0);
    const byTier = <T>(make: () => T) =>
        Object.fromEntries(ADMIN_PAID_TIERS.map((tier) => [tier, make()])) as Record<
            AdminPaidTier,
            T
        >;
    const at = (day: number) => Math.min(Math.max(day, first), today) - first;

    const freeSignups = zeros();
    const freeConverted = zeros();
    const freeStarters = zeros();
    const freeStarterPercent = zeros();
    const paidSignups = byTier(zeros);
    const paidCancellations = byTier(zeros);
    // Changes from one day to the next; summed up into the totals at the end.
    const freeChange = new Array<number>(length + 1).fill(0);
    const starterChange = new Array<number>(length + 1).fill(0);
    const customChange = new Array<number>(length + 1).fill(0);
    // The same, for only the members who joined once each plan was live.
    const starterLaunch = Date.parse(ADMIN_STATS_STARTER_LAUNCH);
    const customLaunch = Date.parse(ADMIN_STATS_CUSTOM_PLAN_LAUNCH);
    const newStarterFree = new Array<number>(length + 1).fill(0);
    const newStarterChange = new Array<number>(length + 1).fill(0);
    const newCustomFree = new Array<number>(length + 1).fill(0);
    const newCustomChange = new Array<number>(length + 1).fill(0);

    /** Counts a member as free from a day on, except while they were subscribed. */
    const addFree = (change: number[], from: number, paid: SubscribedPeriod[]) => {
        change[at(from)]++;
        for (const period of paid) {
            if (period.end < from) continue;
            change[at(Math.max(period.start, from))]--;
            if (period.end < today) change[at(period.end + 1)]++;
        }
    };

    for (const start of history.starts) {
        if (start.day >= first && start.day <= today) paidSignups[start.tier][start.day - first]++;
    }

    // A subscription that ended before today, with no other one carrying on from it.
    for (const periods of history.periods.values()) {
        for (const paid of unionPeriods(periods)) {
            if (paid.end >= today || paid.end < first) continue;
            const last = periods.find((period) => period.end === paid.end);
            paidCancellations[last?.tier ?? 'BASIC'][paid.end - first]++;
        }
    }

    for (const user of users) {
        const created = createdDays.get(user.username);
        if (created === undefined) continue;
        const paid = unionPeriods(history.periods.get(user.username) ?? []);
        addFree(freeChange, created, paid);

        const starter = starterPlanDay(user, created, launch);
        if (starter !== undefined) addFree(starterChange, Math.max(starter, created), paid);
        const custom = customPlanDay(user);
        if (custom !== undefined) addFree(customChange, Math.max(custom, created), paid);

        const createdAt = Date.parse(user.createdAt ?? '');
        if (createdAt >= starterLaunch) {
            addFree(newStarterFree, created, paid);
            if (starter !== undefined) {
                addFree(newStarterChange, Math.max(starter, created), paid);
            }
        }
        if (createdAt >= customLaunch) {
            addFree(newCustomFree, created, paid);
            if (custom !== undefined) addFree(newCustomChange, Math.max(custom, created), paid);
        }

        // A member who subscribed the day they joined never was a free sign-up.
        if (paid.some((period) => period.start <= created && period.end >= created)) continue;
        freeSignups[created - first]++;
        if (paid.some((period) => period.start > created)) {
            freeConverted[created - first]++;
        } else if (starterPercent.has(user.username)) {
            freeStarters[created - first]++;
            freeStarterPercent[created - first] += starterPercent.get(user.username) ?? 0;
        }
    }

    const total = (change: number[]) => {
        let running = 0;
        return change.slice(0, length).map((delta) => (running += delta));
    };

    /** The daily totals from the day a plan launched. */
    const sinceLaunch = (
        launchTime: number,
        members: number[],
        adopted: number[],
    ): AdminPlanAdoption => {
        const from = Math.min(Math.max(toDay(launchTime) - first, 0), length);
        return {
            firstDay: fromEpochDay(first + from),
            members: total(members).slice(from),
            adopted: total(adopted).slice(from),
        };
    };

    const activity = Object.fromEntries(
        GROUPINGS.map((grouping) => [
            grouping,
            paidActivity(history, activeDays, grouping, first, today),
        ]),
    ) as Record<AdminEngagementPeriod, AdminDashboardActivity>;

    return {
        builtAt: now.toISOString(),
        firstDay: fromEpochDay(first),
        freeSignups,
        freeConverted,
        freeStarters,
        freeStarterPercent: freeStarterPercent.map((sum) => Math.round(sum * 10) / 10),
        paidSignups,
        paidCancellations,
        freeMembers: total(freeChange),
        starterMembers: total(starterChange),
        customMembers: total(customChange),
        activity,
        sources: history.sources,
        planAdoption: {
            starter: sinceLaunch(starterLaunch, newStarterFree, newStarterChange),
            custom: sinceLaunch(customLaunch, newCustomFree, newCustomChange),
        },
    };
}

/** Counts, per period and tier, the members subscribed and those of them who logged training. */
function paidActivity(
    history: SubscriptionHistory,
    activeDays: Map<string, Set<number>>,
    grouping: AdminEngagementPeriod,
    first: number,
    today: number,
): AdminDashboardActivity {
    const base = periodNumber(first, grouping);
    const count = periodNumber(today, grouping) - base + 1;
    const counts = () =>
        Object.fromEntries(
            ADMIN_PAID_TIERS.map((tier) => [tier, new Array<number>(count).fill(0)]),
        ) as Record<AdminPaidTier, number[]>;
    const members = counts();
    const active = counts();

    for (const [username, periods] of history.periods) {
        const memberOf = new Map<AdminPaidTier, Set<number>>();
        const activeIn = new Map<AdminPaidTier, Set<number>>();
        const mark = (sets: Map<AdminPaidTier, Set<number>>, tier: AdminPaidTier, p: number) => {
            let set = sets.get(tier);
            if (!set) sets.set(tier, (set = new Set()));
            set.add(p);
        };

        for (const period of periods) {
            const start = Math.max(period.start, first);
            const end = Math.min(period.end, today);
            if (end < start) continue;
            const tier = toPaidTier(period.tier);
            const to = periodNumber(end, grouping) - base;
            for (let p = periodNumber(start, grouping) - base; p <= to; p++) {
                mark(memberOf, tier, p);
            }
        }
        for (const day of activeDays.get(username) ?? []) {
            if (day < first || day > today) continue;
            const period = periods.find((p) => day >= p.start && day <= p.end);
            if (period) {
                mark(activeIn, toPaidTier(period.tier), periodNumber(day, grouping) - base);
            }
        }

        for (const [tier, set] of memberOf) set.forEach((p) => members[tier][p]++);
        for (const [tier, set] of activeIn) set.forEach((p) => active[tier][p]++);
    }

    return {
        keys: Array.from({ length: count }, (_, p) => periodName(base + p, grouping)),
        members,
        active,
    };
}
