import {
    AdminStatsCohort,
    AdminStatsDay,
    AdminStatsFreePlan,
    AdminStatsMemberGroup,
    AdminStatsMembers,
    AdminStatsMonth,
    AdminStatsSignupSlice,
    AdminStatsSignupWindow,
    AdminStatsSnapshot,
    AdminStatsStarterWeek,
    AdminStatsTotals,
    AdminStatsWeek,
    AdminStatsYear,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';

/** The user fields the stats need; everything else is left out of the query. */
export interface StatsUser {
    username: string;
    dojoCohort?: string;
    createdAt?: string;
    updatedAt?: string;
    subscriptionStatus?: string;
    /** Only read when asked for: FREE, BASIC, LECTURE or GAME_REVIEW. */
    subscriptionTier?: string;
    paymentInfo?: { customerId?: string; updatedAt?: string; preservedCustomerId?: string };
    /** The emails a subscription bought on the old Wix site is matched by. */
    email?: string;
    wixEmail?: string;
    /** Only read when asked for: the member's rating over time, by rating system. */
    ratingHistories?: Record<string, { date?: string; rating?: number }[]>;
    tutorials?: Record<string, boolean>;
    customPlans?: StatsCustomPlan[];
    activePlanId?: string;
    referralSource?: string;
    hasCreatedProfile?: boolean;
    language?: string;
    timezoneOverride?: string;
    ratingSystem?: string;
    /** Progress on the Dojo Starter Plan tasks only, when it was asked for. */
    progress?: Record<string, { counts?: Record<string, number> }>;
}

/** A custom training plan, as saved on the account. */
export interface StatsCustomPlan {
    id?: string;
    createdAt?: string;
    buckets?: { name?: string; category?: string; taskIds?: string[] }[];
}

/** The attributes to read for a StatsUser. */
export const STATS_USER_ATTRIBUTES = [
    'username',
    'dojoCohort',
    'createdAt',
    'updatedAt',
    'subscriptionStatus',
    'paymentInfo.customerId',
    'tutorials',
    'customPlans',
    'activePlanId',
    'referralSource',
    'hasCreatedProfile',
    'language',
    'timezoneOverride',
    'ratingSystem',
] as const;

export const NO_COHORT = 'NO_COHORT';

/** The tutorials key set when a member finishes (or skips) the Dojo Starter Plan. */
const STARTER_PLAN_FINISHED_KEY = 'StarterPlan';
/** The tutorials key set when an existing member chooses to start the Dojo Starter Plan. */
const STARTER_PLAN_STARTED_KEY = 'StarterPlanStarted';
/** The prefix of the tutorials keys recording a starter task marked done. */
const STARTER_TASK_PREFIX = 'starter:';

/** Returns whether the member began the Dojo Starter Plan. */
export function hasStartedStarterPlan(tutorials: Record<string, boolean> | undefined): boolean {
    if (!tutorials) return false;
    if (tutorials[STARTER_PLAN_FINISHED_KEY] || tutorials[STARTER_PLAN_STARTED_KEY]) return true;
    return Object.entries(tutorials).some(
        ([key, value]) => value && key.startsWith(STARTER_TASK_PREFIX),
    );
}

/** Returns the days (as ms timestamps) the member marked Starter Plan tasks done. */
export function starterTaskTimes(tutorials: Record<string, boolean> | undefined): number[] {
    const times: number[] = [];
    for (const [key, value] of Object.entries(tutorials ?? {})) {
        if (!value || !key.startsWith(STARTER_TASK_PREFIX)) continue;
        const time = Number(key.split(':')[3]);
        if (Number.isFinite(time) && time > 0) times.push(time);
    }
    return times;
}

/** Returns the Monday (UTC) starting the week of the given time, as YYYY-MM-DD. */
export function weekStart(time: number): string {
    const date = new Date(time);
    const day = (date.getUTCDay() + 6) % 7; // Monday = 0
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - day))
        .toISOString()
        .slice(0, 10);
}

/** The answers offered for "how did you hear about us"; anything else was typed in under Other. */
export const SIGNUP_SOURCES: readonly string[] = [
    'Twitch',
    'YouTube',
    'Discord',
    'Twitter',
    'Reddit',
    'Facebook',
    'Google',
    'Friend/Word of Mouth',
];
export const SOURCE_OTHER = 'Other';
export const SOURCE_NONE = 'Not answered';

/** How many signup days to return; older signups are still in the weeks, months and years. */
export const SIGNUP_DAYS = 120;
/** The rolling windows (in days back from now) the signup breakdowns cover. 0 is all time. */
export const SIGNUP_WINDOWS: readonly number[] = [1, 7, 30, 365, 0];
/** How many typed-in sources and time zones to list. */
const TOP_VALUES = 25;

/** Returns the listed source the member picked, Other for a typed-in one, or Not answered. */
export function signupSource(referralSource: string | undefined): string {
    const source = referralSource?.trim();
    if (!source) return SOURCE_NONE;
    return SIGNUP_SOURCES.includes(source) ? source : SOURCE_OTHER;
}

type SignupCounts = Omit<AdminStatsMonth, 'month'>;
type SignupRow = Required<SignupCounts>;

const emptySignupCounts = (): SignupRow => ({
    profileCreated: 0,
    sources: {},
    signups: 0,
    free: 0,
    paying: 0,
    churned: 0,
    complimentary: 0,
    onboarded: 0,
    active30: 0,
    starterStarted: 0,
    starterFinished: 0,
});

const emptyGroup = (): AdminStatsMemberGroup => ({
    accounts: 0,
    onboarded: 0,
    active1: 0,
    active7: 0,
    active30: 0,
    starterStarted: 0,
    starterFinished: 0,
    customPlan: 0,
});

const DAY_MS = 24 * 60 * 60 * 1000;

export type AccountKind = 'free' | 'paying' | 'churned' | 'complimentary';

/**
 * Returns what an account is now: complimentary access from an admin, a paid
 * subscription, a canceled one, or free.
 */
export function getAccountKind(user: StatsUser): AccountKind {
    if (user.subscriptionStatus === 'SUBSCRIBED') {
        return user.paymentInfo?.customerId === 'OVERRIDE' ? 'complimentary' : 'paying';
    }
    if (user.subscriptionStatus === 'CANCELED') {
        return 'churned';
    }
    return 'free';
}

/** The stats computed from every account. */
export interface AccountStats {
    totals: AdminStatsTotals;
    months: AdminStatsMonth[];
    cohorts: AdminStatsCohort[];
    weeks: AdminStatsWeek[];
    days: AdminStatsDay[];
    years: AdminStatsYear[];
    signupWindows: AdminStatsSignupWindow[];
    starterWeeks: AdminStatsStarterWeek[];
    freePlan: AdminStatsFreePlan;
    members: AdminStatsMembers;
}

/** Counts signups by the values of one breakdown. */
class SliceCounter {
    private slices = new Map<string, AdminStatsSignupSlice>();

    add(value: string, kind: AccountKind, onboarded: boolean, active30: boolean) {
        let slice = this.slices.get(value);
        if (!slice) {
            slice = { value, signups: 0, paid: 0, complimentary: 0, onboarded: 0, active30: 0 };
            this.slices.set(value, slice);
        }
        slice.signups++;
        if (kind === 'paying' || kind === 'churned') slice.paid++;
        if (kind === 'complimentary') slice.complimentary++;
        if (onboarded) slice.onboarded++;
        if (active30) slice.active30++;
    }

    /** Returns the slices, most signups first, optionally only the top ones. */
    list(limit?: number): AdminStatsSignupSlice[] {
        const sorted = [...this.slices.values()].sort(
            (a, b) => b.signups - a.signups || a.value.localeCompare(b.value),
        );
        return limit ? sorted.slice(0, limit) : sorted;
    }
}

/** The breakdown counters of one signup window. */
class WindowCounter {
    total = new SliceCounter();
    profileCreated = 0;
    sources = new SliceCounter();
    otherSources = new SliceCounter();
    languages = new SliceCounter();
    timezoneRegions = new SliceCounter();
    timezones = new SliceCounter();
    ratingSystems = new SliceCounter();
    cohorts = new SliceCounter();

    constructor(readonly days: number) {}

    add(user: StatsUser, kind: AccountKind, onboarded: boolean, active30: boolean) {
        const add = (counter: SliceCounter, value: string) =>
            counter.add(value, kind, onboarded, active30);

        add(this.total, 'All');
        if (user.hasCreatedProfile) this.profileCreated++;

        const source = signupSource(user.referralSource);
        add(this.sources, source);
        if (source === SOURCE_OTHER) {
            add(this.otherSources, (user.referralSource ?? '').trim().toLowerCase());
        }
        add(this.languages, user.language || 'en');

        const timezone = user.timezoneOverride;
        if (timezone && timezone !== 'DEFAULT') {
            add(this.timezones, timezone);
            add(this.timezoneRegions, timezone.includes('/') ? timezone.split('/')[0] : timezone);
        }
        if (user.ratingSystem) add(this.ratingSystems, user.ratingSystem);
        add(this.cohorts, onboarded ? (user.dojoCohort ?? '') : 'No cohort');
    }

    result(): AdminStatsSignupWindow {
        return {
            days: this.days,
            total: this.total.list()[0] ?? {
                value: 'All',
                signups: 0,
                paid: 0,
                complimentary: 0,
                onboarded: 0,
                active30: 0,
            },
            profileCreated: this.profileCreated,
            sources: this.sources.list(),
            otherSources: this.otherSources.list(TOP_VALUES),
            languages: this.languages.list(),
            timezoneRegions: this.timezoneRegions.list(),
            timezones: this.timezones.list(TOP_VALUES),
            ratingSystems: this.ratingSystems.list(),
            cohorts: this.cohorts.list(),
        };
    }
}

/**
 * Counts accounts by signup month, cohort and kind, and how many were active
 * (their user record was last updated) within the last 1, 7 and 30 days.
 * @param users Every account.
 * @param cohorts The cohorts to list, in order.
 * @param now The current time.
 */
export function computeAccountStats(
    users: Iterable<StatsUser>,
    cohorts: readonly string[],
    now: Date,
): AccountStats {
    const totals: AdminStatsTotals = {
        accounts: 0,
        free: 0,
        paying: 0,
        churned: 0,
        complimentary: 0,
        notOnboarded: 0,
        active1: 0,
        active7: 0,
        active30: 0,
        freeActive30: 0,
        paidActive30: 0,
        complimentaryActive30: 0,
    };
    const months = new Map<string, SignupRow>();
    const weeks = new Map<string, SignupRow>();
    const days = new Map<string, SignupRow>();
    const years = new Map<string, SignupRow>();
    const windows = SIGNUP_WINDOWS.map((window) => new WindowCounter(window));
    const firstDay = new Date(now.getTime() - (SIGNUP_DAYS - 1) * DAY_MS)
        .toISOString()
        .slice(0, 10);
    const starterWeeks = new Map<string, AdminStatsStarterWeek>();
    const cohortStats = new Map<string, AdminStatsCohort>(
        cohorts.map((cohort) => [cohort, { cohort, free: 0, paid: 0, active30: 0 }]),
    );
    const freePlan: AdminStatsFreePlan = { freeOnboarded: 0, starterFinished: 0, customPlan: 0 };
    const members: AdminStatsMembers = { free: emptyGroup(), paying: emptyGroup() };

    for (const user of users) {
        const kind = getAccountKind(user);
        const onboarded = !!user.dojoCohort && user.dojoCohort !== NO_COHORT;
        const daysSinceActive = daysSince(user.updatedAt, now);
        const active30 = daysSinceActive < 30;

        totals.accounts++;
        totals[kind]++;
        if (!onboarded) totals.notOnboarded++;
        if (daysSinceActive < 1) totals.active1++;
        if (daysSinceActive < 7) totals.active7++;
        if (active30) {
            totals.active30++;
            if (kind === 'free') totals.freeActive30++;
            if (kind === 'paying' || kind === 'churned') totals.paidActive30++;
            if (kind === 'complimentary') totals.complimentaryActive30++;
        }

        const started = hasStartedStarterPlan(user.tutorials);
        const finished = !!user.tutorials?.[STARTER_PLAN_FINISHED_KEY];
        const created = user.createdAt ? Date.parse(user.createdAt) : NaN;
        if (!Number.isNaN(created)) {
            const day = new Date(created).toISOString().slice(0, 10);
            const source = signupSource(user.referralSource);
            const keys: [Map<string, SignupRow>, string][] = [
                [months, day.slice(0, 7)],
                [weeks, weekStart(created)],
                [years, day.slice(0, 4)],
            ];
            if (day >= firstDay) keys.push([days, day]);
            for (const [periods, key] of keys) {
                let row = periods.get(key);
                if (!row) {
                    row = emptySignupCounts();
                    periods.set(key, row);
                }
                row.signups++;
                row[kind]++;
                if (onboarded) row.onboarded++;
                if (active30) row.active30++;
                if (started) row.starterStarted++;
                if (finished) row.starterFinished++;
                if (user.hasCreatedProfile) row.profileCreated++;
                row.sources[source] = (row.sources[source] ?? 0) + 1;
            }

            const age = (now.getTime() - created) / DAY_MS;
            for (const window of windows) {
                if (window.days === 0 || age < window.days) {
                    window.add(user, kind, onboarded, active30);
                }
            }
        }

        const cohortRow = user.dojoCohort ? cohortStats.get(user.dojoCohort) : undefined;
        if (cohortRow) {
            if (kind === 'free') cohortRow.free++;
            if (kind === 'paying' || kind === 'churned') cohortRow.paid++;
            if (active30) cohortRow.active30++;
        }

        if (kind === 'free' || kind === 'paying') {
            const group = members[kind];
            group.accounts++;
            if (onboarded) group.onboarded++;
            if (daysSinceActive < 1) group.active1++;
            if (daysSinceActive < 7) group.active7++;
            if (active30) group.active30++;
            if (started) group.starterStarted++;
            if (finished) group.starterFinished++;
            if (user.customPlans?.length) group.customPlan++;

            for (const week of new Set(starterTaskTimes(user.tutorials).map(weekStart))) {
                let row = starterWeeks.get(week);
                if (!row) {
                    row = { week, free: 0, paying: 0 };
                    starterWeeks.set(week, row);
                }
                row[kind]++;
            }
        }

        if (kind === 'free' && onboarded) {
            freePlan.freeOnboarded++;
            if (finished) freePlan.starterFinished++;
            if (user.customPlans?.length) freePlan.customPlan++;
        }
    }

    const sorted = (periods: Map<string, SignupRow>) =>
        [...periods.entries()].sort(([a], [b]) => a.localeCompare(b));

    return {
        totals,
        months: sorted(months).map(([month, row]) => ({ month, ...row })),
        weeks: sorted(weeks).map(([week, row]) => ({ week, ...row })),
        days: sorted(days).map(([day, row]) => ({ day, ...row })),
        years: sorted(years).map(([year, row]) => ({ year, ...row })),
        signupWindows: windows.map((window) => window.result()),
        starterWeeks: [...starterWeeks.values()].sort((a, b) => a.week.localeCompare(b.week)),
        cohorts: [...cohortStats.values()],
        freePlan,
        members,
    };
}

/** Returns the days from an ISO date to now, or Infinity for a missing or invalid date. */
function daysSince(date: string | undefined, now: Date): number {
    const time = date ? Date.parse(date) : NaN;
    return Number.isNaN(time) ? Infinity : (now.getTime() - time) / DAY_MS;
}

/** Returns the snapshot saved for a day from its stats. */
export function toSnapshot(
    { totals, members }: Pick<AccountStats, 'totals' | 'members'>,
    now: Date,
): AdminStatsSnapshot {
    return {
        date: now.toISOString().slice(0, 10),
        accounts: totals.accounts,
        free: totals.free,
        paying: totals.paying,
        paid: totals.paying + totals.churned,
        active7: totals.active7,
        active30: totals.active30,
        freeActive30: totals.freeActive30,
        payingActive30: members.paying.active30,
        starterStarted: members.free.starterStarted + members.paying.starterStarted,
        starterFinished: members.free.starterFinished + members.paying.starterFinished,
    };
}
