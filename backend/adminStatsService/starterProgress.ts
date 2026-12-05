import {
    ADMIN_STARTER_GROUPS,
    ADMIN_STATS_STARTER_LAUNCH,
    AdminCustomPlanSeries,
    AdminCustomPlanUsage,
    AdminStarterGroup,
    AdminStarterProgress,
    AdminStarterSeries,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import { starterPlanDay, unionPeriods } from './dashboard';
import { SubscriptionHistory } from './lifetime';
import { StarterMemberPlan } from './starter';
import { StatsUser } from './stats';
import { fromEpochDay } from './usage';

const DAY_MS = 24 * 60 * 60 * 1000;
const toDay = (ms: number) => Math.floor(ms / DAY_MS);

/** Returns the 500-point group of a training cohort, or undefined if it is not one. */
export function starterGroupOf(cohort: string | undefined): AdminStarterGroup | undefined {
    const min = parseInt(cohort ?? '', 10);
    if (Number.isNaN(min) || min < 0) return undefined;
    return ADMIN_STARTER_GROUPS[Math.min(ADMIN_STARTER_GROUPS.length - 1, Math.floor(min / 500))];
}

/**
 * Builds the daily Starter Plan numbers, from the day the plan launched.
 * Only members who joined from the launch on are counted. Members without a training cohort are left out: the plan is made from the
 * cohort. A member counts in the cohort they are in now, and as paid on the
 * days they had a subscription.
 * @param users Every account.
 * @param history When each member had a paid subscription.
 * @param plans The plan of each member who began the Starter Plan, by username.
 * @param now The time the numbers are built.
 */
export function buildStarterProgress(
    users: StatsUser[],
    history: SubscriptionHistory,
    plans: Map<string, StarterMemberPlan>,
    now: Date,
): AdminStarterProgress {
    const launch = Date.parse(ADMIN_STATS_STARTER_LAUNCH);
    const first = toDay(launch);
    const today = toDay(now.getTime());
    const length = Math.max(0, today - first + 1);

    const emptySeries = (): AdminStarterSeries => ({
        members: new Array<number>(length).fill(0),
        started: new Array<number>(length).fill(0),
        percentSum: new Array<number>(length).fill(0),
        tasks: new Array<number>(length).fill(0),
    });
    const emptyGroups = () =>
        Object.fromEntries(ADMIN_STARTER_GROUPS.map((group) => [group, emptySeries()])) as Record<
            AdminStarterGroup,
            AdminStarterSeries
        >;
    const series = { free: emptyGroups(), paid: emptyGroups() };

    for (const user of users) {
        const group = starterGroupOf(user.dojoCohort);
        const createdAt = user.createdAt ? Date.parse(user.createdAt) : NaN;
        const created = toDay(createdAt);
        // Only members who joined once the plan was live: it was made for new sign-ups.
        if (!group || Number.isNaN(created) || createdAt < launch || created > today) continue;

        // Whether the member was subscribed on each day since the launch.
        const paid = new Uint8Array(length);
        for (const period of unionPeriods(history.periods.get(user.username) ?? [])) {
            const to = Math.min(period.end, today) - first;
            for (let i = Math.max(period.start - first, 0); i <= to; i++) paid[i] = 1;
        }
        const tier = (i: number) => series[paid[i] ? 'paid' : 'free'][group];

        const plan = plans.get(user.username);
        const start = plan ? starterPlanDay(user, created, first) : undefined;
        const startIndex = start === undefined ? length : Math.max(start, created, first) - first;
        // The share of the plan the member finished each day; tasks done some
        // other way have no date, so they count from the day the member began.
        const gained = new Array<number>(length).fill(0);
        if (plan && startIndex < length) {
            const each = 100 / plan.size;
            gained[startIndex] += (plan.done - plan.doneTimes.length) * each;
            for (const time of plan.doneTimes) {
                const day = toDay(time);
                if (day > today) continue;
                gained[Math.max(day - first, startIndex)] += each;
                if (day >= first) tier(day - first).tasks[day - first]++;
            }
        }

        let percent = 0;
        for (let i = Math.max(created - first, 0); i < length; i++) {
            const day = tier(i);
            day.members[i]++;
            if (i < startIndex) continue;
            percent += gained[i];
            day.started[i]++;
            day.percentSum[i] += percent;
        }
    }

    for (const groups of Object.values(series)) {
        for (const group of Object.values(groups)) {
            group.percentSum = group.percentSum.map((sum) => Math.round(sum * 10) / 10);
        }
    }
    return { firstDay: fromEpochDay(first), series };
}

/**
 * Builds the daily custom plan numbers, from the day the first plan that
 * still exists was made. Members without a training cohort are left out, as
 * on the Starter Plan numbers. A member counts in the cohort they are in now,
 * and as paid on the days they had a subscription.
 * @param users Every account.
 * @param history When each member had a paid subscription.
 * @param now The time the numbers are built.
 */
export function buildCustomPlanUsage(
    users: StatsUser[],
    history: SubscriptionHistory,
    now: Date,
): AdminCustomPlanUsage {
    const today = toDay(now.getTime());
    /** The days each member with a cohort made their plans, oldest first. */
    const planDays = new Map<string, number[]>();
    let first = today;
    for (const user of users) {
        if (!starterGroupOf(user.dojoCohort)) continue;
        const days = (user.customPlans ?? [])
            .map((plan) => (plan?.id && plan.createdAt ? toDay(Date.parse(plan.createdAt)) : NaN))
            .filter((day) => !Number.isNaN(day) && day <= today)
            .sort((a, b) => a - b);
        if (days.length === 0) continue;
        planDays.set(user.username, days);
        first = Math.min(first, days[0]);
    }
    const length = today - first + 1;

    const emptySeries = (): AdminCustomPlanSeries => ({
        members: new Array<number>(length).fill(0),
        withPlan: new Array<number>(length).fill(0),
        plans: new Array<number>(length).fill(0),
        firstPlans: new Array<number>(length).fill(0),
    });
    const emptyGroups = () =>
        Object.fromEntries(ADMIN_STARTER_GROUPS.map((group) => [group, emptySeries()])) as Record<
            AdminStarterGroup,
            AdminCustomPlanSeries
        >;
    const series = { free: emptyGroups(), paid: emptyGroups() };

    for (const user of users) {
        const group = starterGroupOf(user.dojoCohort);
        const created = user.createdAt ? toDay(Date.parse(user.createdAt)) : NaN;
        if (!group || Number.isNaN(created) || created > today) continue;

        const paid = new Uint8Array(length);
        for (const period of unionPeriods(history.periods.get(user.username) ?? [])) {
            const to = Math.min(period.end, today) - first;
            for (let i = Math.max(period.start - first, 0); i <= to; i++) paid[i] = 1;
        }
        const tier = (i: number) => series[paid[i] ? 'paid' : 'free'][group];

        const days = planDays.get(user.username) ?? [];
        days.forEach((day, n) => {
            tier(day - first).plans[day - first]++;
            if (n === 0) tier(day - first).firstPlans[day - first]++;
        });
        const from = Math.max(created - first, 0);
        const planIndex = days.length ? Math.max(days[0] - first, from) : length;
        for (let i = from; i < length; i++) {
            const day = tier(i);
            day.members[i]++;
            if (i >= planIndex) day.withPlan[i]++;
        }
    }
    return { firstDay: fromEpochDay(first), series };
}
