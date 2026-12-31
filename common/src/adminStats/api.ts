/** Accounts that signed up in one calendar month (UTC), grouped by what they are now. */
export interface AdminStatsMonth {
    /** The signup month, as YYYY-MM. */
    month: string;
    /** Accounts created in the month. */
    signups: number;
    /** Of those, accounts that have never had a paid subscription. */
    free: number;
    /** Of those, accounts with an active paid subscription. */
    paying: number;
    /** Of those, accounts whose paid subscription was canceled. */
    churned: number;
    /** Of those, accounts with complimentary access granted by an admin. */
    complimentary: number;
    /** Of those, accounts that picked a cohort. */
    onboarded: number;
    /** Of those, accounts active in the last 30 days. */
    active30: number;
    /** Of those, accounts that began the Dojo Starter Plan. */
    starterStarted?: number;
    /** Of those, accounts that finished or skipped the Dojo Starter Plan. */
    starterFinished?: number;
    /** Of those, accounts that finished creating their profile. */
    profileCreated?: number;
    /** Of those, how many gave each answer to "how did you hear about us" (see signupSource). */
    sources?: Record<string, number>;
}

/** Accounts that signed up on one day (UTC). The same counts as a month. */
export interface AdminStatsDay extends Omit<AdminStatsMonth, 'month'> {
    /** The day, as YYYY-MM-DD. */
    day: string;
}

/** Accounts that signed up in one calendar year (UTC). The same counts as a month. */
export interface AdminStatsYear extends Omit<AdminStatsMonth, 'month'> {
    /** The year, as YYYY. */
    year: string;
}

/** Signups sharing one value of a breakdown (one source, one language, and so on). */
export interface AdminStatsSignupSlice {
    value: string;
    signups: number;
    /** Of those, accounts that ever paid: subscribed now or canceled since. */
    paid: number;
    /** Of those, accounts with complimentary access. */
    complimentary: number;
    /** Of those, accounts that picked a cohort. */
    onboarded: number;
    /** Of those, accounts active in the last 30 days. */
    active30: number;
}

/** Who signed up in a rolling window, broken down by what is known about them. */
export interface AdminStatsSignupWindow {
    /** The days back from now the window covers. 0 means all time. */
    days: number;
    /** Every signup in the window; its value is "All". */
    total: AdminStatsSignupSlice;
    /** Of those, accounts that finished creating their profile. */
    profileCreated: number;
    /** By the answer to "how did you hear about us", most signups first. */
    sources: AdminStatsSignupSlice[];
    /** The most common answers typed in under "Other", most signups first. */
    otherSources: AdminStatsSignupSlice[];
    /** By the site language the member picked. */
    languages: AdminStatsSignupSlice[];
    /** By the region of the time zone the member set, for those who set one. */
    timezoneRegions: AdminStatsSignupSlice[];
    /** By the time zone the member set, for those who set one. The most common ones. */
    timezones: AdminStatsSignupSlice[];
    /** By the rating system the member prefers; national systems hint at a country. */
    ratingSystems: AdminStatsSignupSlice[];
    /** By the cohort the member is in now. */
    cohorts: AdminStatsSignupSlice[];
}

/** Accounts that signed up in one week, Monday to Sunday (UTC). The same counts as a month. */
export interface AdminStatsWeek extends Omit<AdminStatsMonth, 'month'> {
    /** The Monday the week starts, as YYYY-MM-DD. */
    week: string;
}

/**
 * When the Dojo Starter Plan went live for new sign-ups on the live site (the
 * frontend's NEXT_PUBLIC_STARTER_PLAN_LAUNCH_DATE). The admin stats count the
 * Starter Plan from here on; anything earlier was testing.
 */
export const ADMIN_STATS_STARTER_LAUNCH = '2026-12-02T00:00:00.000-05:00';

/**
 * When custom plans opened to free members on the live site: the day the
 * free-tier plans release was merged and the first plans were made.
 */
export const ADMIN_STATS_CUSTOM_PLAN_LAUNCH = '2026-11-26T00:00:00.000Z';

/** Members who marked at least one Dojo Starter Plan task done in one week (UTC, from Monday). */
export interface AdminStatsStarterWeek {
    /** The Monday the week starts, as YYYY-MM-DD. */
    week: string;
    free: number;
    /** Subscribed now, not complimentary. */
    paying: number;
}

/** Current account counts. */
export interface AdminStatsTotals {
    accounts: number;
    free: number;
    paying: number;
    churned: number;
    complimentary: number;
    /** Accounts that never picked a cohort. */
    notOnboarded: number;
    /** Accounts active in the last day, 7 days and 30 days. */
    active1: number;
    active7: number;
    active30: number;
    /** Free accounts active in the last 30 days. */
    freeActive30: number;
    /** Accounts that ever paid (subscribed now or canceled since), active in the last 30 days. */
    paidActive30: number;
    /** Complimentary accounts active in the last 30 days. */
    complimentaryActive30: number;
}

/** Counts for one cohort. */
export interface AdminStatsCohort {
    cohort: string;
    free: number;
    /** Accounts that ever paid: subscribed now or canceled since. */
    paid: number;
    active30: number;
}

/** How free members use the Dojo Starter Plan and custom plans. */
export interface AdminStatsFreePlan {
    /** Free accounts that picked a cohort. */
    freeOnboarded: number;
    /** Free accounts that finished the Dojo Starter Plan. */
    starterFinished: number;
    /** Free accounts with a custom plan. */
    customPlan: number;
}

/** Activity and training plan use for one kind of member. */
export interface AdminStatsMemberGroup {
    accounts: number;
    /** Accounts that picked a cohort. */
    onboarded: number;
    /** Accounts active in the last day, 7 days and 30 days. */
    active1: number;
    active7: number;
    active30: number;
    /** Accounts that began the Dojo Starter Plan: marked a starter task done, chose to start it, or finished it. */
    starterStarted: number;
    /** Accounts that finished the Dojo Starter Plan or skipped the rest of it. */
    starterFinished: number;
    /** Accounts with a custom plan. */
    customPlan: number;
}

/** Free members next to paying members (subscribed now, not complimentary). */
export interface AdminStatsMembers {
    free: AdminStatsMemberGroup;
    paying: AdminStatsMemberGroup;
}

/** How far one kind of member got through the Dojo Starter Plan. */
export interface AdminStatsStarterGroup {
    /** Members who began the Starter Plan. */
    started: number;
    /** Of those, members who left it: finished it or skipped the rest. */
    finished: number;
    /** Of those who left it, members who had done every task. */
    completed: number;
    /** Starter tasks done, and tasks on their plans, summed over the members who began. */
    tasksDone: number;
    tasksTotal: number;
    /** The sum of each member's share of tasks done (0 to 100); divide by started for the average. */
    percentSum: number;
    /** Minutes logged on Starter Plan tasks. */
    minutes: number;
    /** Members by share of tasks done: 0%, 1-24%, 25-49%, 50-74%, 75-99% and 100%. */
    distribution: number[];
}

/** One step of the Dojo Starter Plan and how many members did it. */
export interface AdminStatsStarterStep {
    name: string;
    /** Members who began the Starter Plan and have this step on their plan. */
    members: number;
    /** Of those, members who did it. */
    done: number;
    /** The same, for free members only. */
    freeMembers: number;
    freeDone: number;
}

/** Progress through the Dojo Starter Plan. The Dojo Rush step is not counted. */
export interface AdminStatsStarter {
    all: AdminStatsStarterGroup;
    free: AdminStatsStarterGroup;
    /** Subscribed now, not complimentary. */
    paying: AdminStatsStarterGroup;
    /** The steps in plan order. */
    steps: AdminStatsStarterStep[];
}

/** Custom training plans of one kind of member. Only plans that still exist are counted. */
export interface AdminStatsCustomPlanGroup {
    /** Members with at least one custom plan. */
    members: number;
    plans: number;
    /** Members whose training plan now shows a custom plan instead of the Dojo plan. */
    usingPlan: number;
    /** Members with a plan who were active in the last 30 days. */
    active30: number;
    /** Buckets across the plans. */
    buckets: number;
    /** Tasks across the plans. */
    tasks: number;
    /** Of the tasks, those from the Dojo program. */
    dojoTasks: number;
    /** Of the tasks, those the member wrote. */
    customTasks: number;
}

/** Custom plans made on one day (UTC). */
export interface AdminStatsCustomPlanDay {
    /** The day, as YYYY-MM-DD. */
    day: string;
    plans: number;
    /** Members whose oldest plan was made that day. */
    members: number;
}

/** Stats on members' custom training plans. */
export interface AdminStatsCustomPlans {
    all: AdminStatsCustomPlanGroup;
    free: AdminStatsCustomPlanGroup;
    /** Subscribed now, not complimentary. */
    paying: AdminStatsCustomPlanGroup;
    /** Plans by number of tasks: 0, 1–3, 4–6, 7–10, 11–15, 16 or more. */
    sizes: number[];
    /** Days plans were made, oldest first. */
    created: AdminStatsCustomPlanDay[];
    /** Buckets by the Dojo category they stand for, most tasks first. */
    buckets: { name: string; buckets: number; tasks: number }[];
    /** The Dojo tasks in the most plans. */
    topTasks: { name: string; category: string; plans: number; members: number }[];
}

/** The lengths, in days, of the windows the scorecard compares. */
export const ADMIN_SCORE_WINDOWS = [1, 7, 30] as const;

/** A key metric over a window and over the same number of days before it. Null when unknown. */
export interface AdminScoreValue {
    current: number | null;
    previous: number | null;
}

/** Key metrics of the last 1, 7 and 30 full days (UTC), each against the days before. */
export interface AdminScorecard {
    /** The last full day the windows end on, as YYYY-MM-DD. */
    endDay: string;
    /** By metric, one value per window of ADMIN_SCORE_WINDOWS. */
    metrics: Record<string, AdminScoreValue[]>;
    /** By metric, the value of each of the 30 days ending on endDay, oldest first. */
    series: Record<string, (number | null)[]>;
}

/** The totals as they were on one day, saved nightly so trends build up over time. */
export interface AdminStatsSnapshot {
    /** The day, as YYYY-MM-DD. */
    date: string;
    accounts: number;
    free: number;
    /** Accounts subscribed that day. */
    paying: number;
    /** Accounts that had ever paid by that day. */
    paid: number;
    active7: number;
    active30: number;
    /** Free accounts active in the last 30 days. Missing before 2026-11-27. */
    freeActive30?: number;
    /** Paying accounts (subscribed now) active in the last 30 days. Missing before 2026-11-27. */
    payingActive30?: number;
    /** Free and paying accounts that had begun the Dojo Starter Plan. Missing before 2026-11-27. */
    starterStarted?: number;
    /** Free and paying accounts that had finished or skipped it. Missing before 2026-11-27. */
    starterFinished?: number;
}

/** The response of GET /admin/site-stats. */
export interface GetAdminStatsResponse {
    /** When the numbers were computed, in ISO 8601. */
    generatedAt: string;
    totals: AdminStatsTotals;
    /** Signup months, oldest first. */
    months: AdminStatsMonth[];
    /** Signup weeks, oldest first. */
    weeks: AdminStatsWeek[];
    /** Signup days, oldest first. Only the most recent ones. */
    days?: AdminStatsDay[];
    /** Signup years, oldest first. */
    years?: AdminStatsYear[];
    /** Who signed up in the last 1, 7, 30 and 365 days, and overall. */
    signupWindows?: AdminStatsSignupWindow[];
    /** Weeks with Dojo Starter Plan tasks done, oldest first. */
    starterWeeks: AdminStatsStarterWeek[];
    cohorts: AdminStatsCohort[];
    freePlan: AdminStatsFreePlan;
    members: AdminStatsMembers;
    starter?: AdminStatsStarter;
    customPlans?: AdminStatsCustomPlans;
    /** Sign-ups, account totals, Starter Plan activity and custom plans made. */
    scorecard?: AdminScorecard;
    /** Nightly snapshots, oldest first. */
    history: AdminStatsSnapshot[];
}

/** How the engagement stats group time. */
export type AdminEngagementPeriod = 'day' | 'week' | 'month' | 'year';

/**
 * The fewest active days of each "days active" bucket, by period. A week's
 * buckets are 1 day, 2-3 days and 4-7 days.
 */
export const ADMIN_ENGAGEMENT_DAY_BUCKETS: Record<AdminEngagementPeriod, readonly number[]> = {
    day: [1],
    week: [1, 2, 4],
    month: [1, 2, 5, 15],
    year: [1, 2, 5, 15, 50],
};

/** Members of one kind (free or paid, by what the account is now) active in a period. */
export interface AdminEngagementTier {
    /** Members who logged training in the period. */
    active: number;
    /** The minutes they logged. */
    minutes: number;
    /** The median minutes logged per active member. */
    medianMinutes: number;
    /** Of the active members, those who logged training for the first time ever. */
    fresh: number;
    /** Of the active members, those also active in the period before. */
    returning: number;
    /** Of the active members, those active before, but not in the period before. */
    back: number;
    /** Members active in the period before who were not active in this one. */
    lapsed: number;
    /** The active members by how many days they were active: one count per bucket. */
    days: number[];
    /** The days the active members were active, added up. */
    activeDays: number;
}

/** Training activity in one day, week (from its Monday), month or year, in UTC. */
export interface AdminEngagementRow {
    /** The day or the week's Monday as YYYY-MM-DD, the month as YYYY-MM, or the year as YYYY. */
    key: string;
    free: AdminEngagementTier;
    paid: AdminEngagementTier;
    /** The median minutes logged per active member, free and paid together. */
    medianMinutes: number;
}

/** The stretches after signing up that retention is measured over, in days since the sign-up. */
export const ADMIN_RETENTION_WINDOWS = [
    { label: 'First week', from: 0, to: 6 },
    { label: 'Month 2', from: 30, to: 59 },
    { label: 'Month 3', from: 60, to: 89 },
    { label: 'Month 6', from: 150, to: 179 },
    { label: 'Month 12', from: 330, to: 359 },
] as const;

/** Members of one kind who signed up in a month, and how many logged training later. */
export interface AdminRetentionTier {
    /** Accounts created in the month. */
    members: number;
    /**
     * How many logged training in each window of ADMIN_RETENTION_WINDOWS. Null
     * while the window has not passed yet for everyone who signed up that month.
     */
    active: (number | null)[];
}

/** The members who signed up in one month (UTC). */
export interface AdminRetentionRow {
    /** The sign-up month, as YYYY-MM. */
    month: string;
    free: AdminRetentionTier;
    paid: AdminRetentionTier;
}

/** How often members log training, how much, and whether they keep coming back. */
export interface AdminEngagement {
    /** The last full day (UTC) counted, as YYYY-MM-DD. */
    endDay: string;
    /** The most recent days, oldest first. */
    days: AdminEngagementRow[];
    /** The most recent weeks, oldest first. The last one may still be running. */
    weeks: AdminEngagementRow[];
    /** Every month since the first logged training, oldest first. */
    months: AdminEngagementRow[];
    /** Every year since the first logged training, oldest first. */
    years?: AdminEngagementRow[];
    /** Sign-up months, oldest first. Missing until the usage data is rebuilt with sign-up dates. */
    retention: AdminRetentionRow[];
}

/**
 * Everything members did while they had a paid subscription, added up over the
 * whole history of the Dojo. Subscription dates come from Stripe.
 */
export interface AdminLifetime {
    /** When the totals were built (nightly), in ISO 8601. */
    builtAt: string;
    /** Members who had a paid subscription at any time. */
    members: number;
    /** The days those members were subscribed, added up. */
    memberDays: number;
    /**
     * Rating points gained minus points lost while subscribed, over every
     * rating system a member has a history in.
     */
    ratingPoints: number;
    /** The same, by rating system. */
    ratingBySystem: Record<string, number>;
    /** Members whose rating change could be measured in at least one system. */
    ratingMembers: number;
    /** Minutes of training logged while subscribed. */
    minutes: number;
    tasksCompleted: number;
    graduations: number;
    /** Progress logged by the unit of the task, e.g. Pages, Exercises, Games, Chapters. */
    units: Record<string, number>;
    /** Where the subscription dates of those members came from. */
    sources: {
        /** Members with subscriptions found in Stripe. */
        stripe: number;
        /** Members with a subscription in the export from the old Wix site. */
        wix?: number;
        /** Members who paid outside Stripe (Wix); their dates are estimated. */
        estimated: number;
        /** Members marked as having paid, for whom no dates were found; they are left out. */
        unknown: number;
    };
}

/** The paid subscription tiers, as saved on the account: Core, Workshop and Sensei Review. */
export const ADMIN_PAID_TIERS = ['BASIC', 'LECTURE', 'GAME_REVIEW'] as const;
export type AdminPaidTier = (typeof ADMIN_PAID_TIERS)[number];

export const ADMIN_CONVERSION_DAYS = [1, 7, 30, 90] as const;
export const ADMIN_CONVERSION_MONTHS = [6, 12, 24] as const;

export interface AdminFirstPaymentMetrics {
    count: number;
    averageDays: number;
    medianDays: number;
    /** Number of first payments within each threshold. */
    withinDays: Record<(typeof ADMIN_CONVERSION_DAYS)[number], number>;
    /** Counts at calendar-month thresholds. Older snapshots omit these. */
    withinMonths?: Record<(typeof ADMIN_CONVERSION_MONTHS)[number], number>;
}

export interface AdminFirstPaymentMonth {
    /** First payment month in UTC (YYYY-MM). */
    month: string;
    all: AdminFirstPaymentMetrics;
    tiers: Partial<Record<AdminPaidTier, AdminFirstPaymentMetrics>>;
}

export interface AdminJourneyRate {
    count: number;
    eligible: number;
}

export interface AdminJourneyMonth {
    month: string;
    conversion?: Record<7 | 30 | 90, AdminJourneyRate> &
        Partial<Record<'days90To360' | 'afterOneYear', AdminJourneyRate>>;
    activation: AdminJourneyRate;
    firstTasks: Record<string, number>;
    retention: { starter: AdminJourneyRate; other: AdminJourneyRate };
}

export interface AdminJourneyStarterTask {
    name: string;
    assigned: number;
    eligible: number;
    completedWithin7Days: number;
    completed: number;
    medianDays: number | null;
}

export interface AdminJourneyRenewal {
    month: string;
    ratingGroup?: AdminStarterGroup;
    tier: AdminPaidTier;
    interval: 'month' | 'year';
    renewed: number;
    canceled: number;
    failed: number;
    other: number;
}

export type AdminJourneyGroup = 'all' | AdminStarterGroup;

export interface AdminMemberJourney {
    ratingGroups: Partial<Record<AdminJourneyGroup, AdminJourneyMonth[]>>;
    starterTasks: Partial<Record<AdminJourneyGroup, AdminJourneyStarterTask[]>>;
    renewals?: AdminJourneyRenewal[];
}

/** Paid members and how many of them logged training, in each period of one grouping. */
export interface AdminDashboardActivity {
    /** The periods, oldest first: days and week Mondays as YYYY-MM-DD, months as YYYY-MM, years as YYYY. */
    keys: string[];
    /** By tier, the members subscribed at some time in each period. */
    members: Record<AdminPaidTier, number[]>;
    /** By tier, those of them who logged progress on a task while subscribed in the period. */
    active: Record<AdminPaidTier, number[]>;
}

/**
 * The numbers behind the Overview charts, built nightly. The daily arrays hold
 * one value per day (UTC) from firstDay to the day they were built. Who was
 * subscribed when, and in which tier, comes from Stripe.
 */
export interface AdminTrafficDay {
    date: string;
    sessions: number;
    newUsers: number;
    checkoutStarts: number;
}

export interface AdminWebsiteTraffic {
    timeZone?: string;
    all: AdminTrafficDay[];
    channels: Record<string, AdminTrafficDay[]>;
}

export interface AdminDashboard {
    /** When the numbers were built, in ISO 8601. */
    builtAt: string;
    /** The first day of the daily arrays, as YYYY-MM-DD. */
    firstDay: string;
    /** Accounts created each day that did not start a paid subscription that same day. */
    freeSignups: number[];
    /** Of those, the accounts that started a paid subscription later. */
    freeConverted: number[];
    /** Of those, the accounts that are still free and began the Starter Plan. */
    freeStarters: number[];
    /** The sum of those members' share of Starter Plan tasks done (0 to 100). */
    freeStarterPercent: number[];
    /** By tier, the paid subscriptions started each day. */
    paidSignups: Record<AdminPaidTier, number[]>;
    /**
     * By tier, the paid subscriptions that ended each day without the member
     * moving straight to another one. Missing in numbers built before this was added.
     */
    paidCancellations?: Record<AdminPaidTier, number[]>;
    /**
     * US dollars paid on Stripe invoices made each day, before refunds and fees.
     * Missing in numbers built before this was added, or if Stripe could not be read.
     */
    revenue?: number[];
    websiteTraffic?: AdminWebsiteTraffic;
    /** Members without a paid subscription at the end of each day. */
    freeMembers: number[];
    /** Of those, the members who had begun the Starter Plan by then. */
    starterMembers: number[];
    /** Of those, the members who had made a custom plan by then. */
    customMembers: number[];
    /** Paid member activity, by how time is grouped. */
    activity: Record<AdminEngagementPeriod, AdminDashboardActivity>;
    /** Where the subscription dates came from, in members. */
    sources: AdminLifetime['sources'];
    /**
     * Plan take-up among the free members who signed up once each plan was
     * live. Missing from numbers built before it was added.
     */
    planAdoption?: { starter: AdminPlanAdoption; custom: AdminPlanAdoption };
    /** Starter Plan progress since its launch. Missing from numbers built before it was added. */
    starterProgress?: AdminStarterProgress;
    /** Custom plan usage since the first plan was made. Missing from numbers built before it was added. */
    customPlanUsage?: AdminCustomPlanUsage;
    /** First successful subscription payments, by payment month. */
    firstPayments?: AdminFirstPaymentMonth[];
    memberJourney?: AdminMemberJourney;
}

/** How many of the members who joined since a plan launched took it up, one value per day (UTC). */
export interface AdminPlanAdoption {
    /** The first day of the daily arrays, as YYYY-MM-DD: the day the plan launched. */
    firstDay: string;
    /** Members who joined since the launch and had no paid subscription at the end of the day. */
    members: number[];
    /** Of those, the members who had begun the plan by then. */
    adopted: number[];
}

/** The training cohorts in groups of 500 points, by the cohort's lower bound. */
export const ADMIN_STARTER_GROUPS = [
    '0-500',
    '500-1000',
    '1000-1500',
    '1500-2000',
    '2000+',
] as const;
export type AdminStarterGroup = (typeof ADMIN_STARTER_GROUPS)[number];

/** Starter Plan numbers for one kind of member, one value per day. */
export interface AdminStarterSeries {
    /** Members with a training cohort at the end of the day. */
    members: number[];
    /** Of those, the members who had begun the Starter Plan by then. */
    started: number[];
    /** The sum of those members' share of Starter Plan tasks done by then (0 to 100). */
    percentSum: number[];
    /** Starter Plan tasks marked done that day. */
    tasks: number[];
}

/**
 * Starter Plan progress, one value per day (UTC) from the day the plan
 * launched (ADMIN_STATS_STARTER_LAUNCH) to the day the numbers were built.
 * Only members who joined from the launch on are counted.
 * Members are split by whether they had a paid subscription that day and by
 * the training cohort they are in now.
 */
export interface AdminStarterProgress {
    /** The first day of the daily arrays, as YYYY-MM-DD: the launch day. */
    firstDay: string;
    series: Record<'free' | 'paid', Record<AdminStarterGroup, AdminStarterSeries>>;
}

/** Custom plan numbers for one kind of member, one value per day. */
export interface AdminCustomPlanSeries {
    /** Members with a training cohort at the end of the day. */
    members: number[];
    /** Of those, the members who had made a custom plan by then. */
    withPlan: number[];
    /** Custom plans made that day. */
    plans: number[];
    /** Members who made their first custom plan that day. */
    firstPlans: number[];
}

/**
 * Custom plan usage, one value per day (UTC) from the day the first plan was
 * made to the day the numbers were built. Only plans that still exist are
 * seen. Members are split by whether they had a paid subscription that day
 * and by the training cohort they are in now.
 */
export interface AdminCustomPlanUsage {
    /** The first day of the daily arrays, as YYYY-MM-DD. */
    firstDay: string;
    series: Record<'free' | 'paid', Record<AdminStarterGroup, AdminCustomPlanSeries>>;
}

/** The task categories time is counted under; anything else counts as Other. */
export const ADMIN_RESULT_CATEGORIES = [
    'Games + Analysis',
    'Tactics',
    'Middlegames + Strategy',
    'Endgame',
    'Opening',
    'Non-Dojo',
    'Welcome to the Dojo',
] as const;

/** The tactics trainers whose attempts are counted. */
export const ADMIN_TACTICS_TOOLS = [
    'rush',
    'checkmate',
    'mateInOne',
    'squareColors',
    'forger',
    'vision',
] as const;
export type AdminTacticsTool = (typeof ADMIN_TACTICS_TOOLS)[number];

/**
 * What members did while they had a paid subscription, built nightly. The
 * daily arrays hold one value per day (UTC) from firstDay to the day they
 * were built. Who was subscribed when, and in which tier, comes from Stripe.
 */
export interface AdminResults {
    /** When the numbers were built, in ISO 8601. */
    builtAt: string;
    /** The first day of the daily arrays, as YYYY-MM-DD. */
    firstDay: string;
    /** How many days the daily arrays hold. */
    days: number;
    /** Members who had a paid subscription at any time. */
    members: number;
    /** By tier, the minutes of training logged each day. */
    minutes: Record<AdminPaidTier, number[]>;
    /** By tier, the tasks completed each day. */
    tasksCompleted: Record<AdminPaidTier, number[]>;
    /** By tier, the graduations each day. */
    graduations: Record<AdminPaidTier, number[]>;
    /**
     * By tier, the rating points gained minus those lost each day, over every
     * rating system a member has a history in.
     */
    ratingPoints: Record<AdminPaidTier, number[]>;
    /** The same, by rating system instead of tier. */
    ratingBySystem: Record<string, number[]>;
    /** Members whose rating change could be measured in at least one system. */
    ratingMembers: number;
    /** Progress logged each day on the Dojo's own tasks, by their unit, e.g. Pages, Games. */
    units: Record<string, number[]>;
    /**
     * Minutes logged each day by task category: by members who were
     * subscribed that day (paid) and by everyone else (free).
     */
    categoryMinutes: Record<'paid' | 'free', Record<string, number[]>>;
    /**
     * Attempts each day in each tactics trainer: Dojo Rush runs, checkmate
     * trainer puzzles, mate-in-one runs, square colour runs, completed Tactics
     * Forger sets and Vision Trainer puzzles and runs; by members who were
     * subscribed that day (paid) and by everyone else (free).
     */
    tactics: Record<AdminTacticsTool, Record<'paid' | 'free', number[]>>;
    /** Older snapshots counted Forger puzzles and omit this marker. */
    forgerCountUnit?: 'sets';
    /** The minutes spent on those attempts. Missing from numbers built before it was added. */
    tacticsMinutes?: Record<AdminTacticsTool, Record<'paid' | 'free', number[]>>;
    /** Where the subscription dates came from, in members. */
    sources: AdminLifetime['sources'];
}

/** How the usage stats group time. */
export type AdminUsagePeriod = 'day' | 'week' | 'month' | 'year';

/** Which members the usage stats count, by what the account is now. */
export type AdminUsageTier = 'all' | 'free' | 'paying' | 'churned' | 'complimentary';

export const ADMIN_USAGE_PERIODS: readonly AdminUsagePeriod[] = ['day', 'week', 'month', 'year'];
export const ADMIN_USAGE_TIERS: readonly AdminUsageTier[] = [
    'all',
    'free',
    'paying',
    'churned',
    'complimentary',
];

/** The window value meaning all time. */
export const ADMIN_USAGE_OVERALL = 'all';

/** Training plan activity summed over some members, tasks and time. */
export interface AdminUsageMetrics {
    /** Members who logged progress at least once. */
    members: number;
    /** Times progress was logged. */
    updates: number;
    /** Times a task was taken to its full count. */
    completed: number;
    /** Minutes logged. */
    minutes: number;
    /** Dojo points earned. */
    points: number;
}

/** Activity on every task, and split into Dojo tasks and members' own custom tasks. */
export interface AdminUsageSplit {
    all: AdminUsageMetrics;
    dojo: AdminUsageMetrics;
    custom: AdminUsageMetrics;
}

/** The activity of one day, week, month or year. */
export interface AdminUsagePeriodRow extends AdminUsageSplit {
    /** YYYY-MM-DD (a day, or the Monday of a week), YYYY-MM or YYYY. */
    key: string;
    /**
     * Active members and minutes by kind of member (free, paying, churned,
     * complimentary). Counts every kind, whatever kind was asked for.
     */
    tiers?: Record<string, { members: number; minutes: number }>;
    /** Minutes by task category, for the categories with any. */
    categories?: Record<string, number>;
}

/** The activity of one category, cohort or kind of member. */
export interface AdminUsageGroupRow extends AdminUsageSplit {
    name: string;
}

/** The activity on one task. Custom tasks are grouped by category and name. */
export interface AdminUsageTaskRow extends AdminUsageMetrics {
    id: string;
    name: string;
    category: string;
    custom: boolean;
}

/** The breakdowns of one window of time: a single period, or all time. */
export interface AdminUsageWindow {
    /** The period key, or ADMIN_USAGE_OVERALL. */
    key: string;
    total: AdminUsageSplit;
    /** By task category, most minutes first. */
    categories: AdminUsageGroupRow[];
    /** By the cohort the progress was logged in. Counts every cohort, whatever cohort was asked for. */
    cohorts: AdminUsageGroupRow[];
    /** By kind of member. Counts every kind, whatever kind was asked for. */
    tiers: AdminUsageGroupRow[];
    /** The Dojo tasks the most members logged, most first. */
    topTasks: AdminUsageTaskRow[];
    /** The Dojo tasks the fewest members logged, fewest first. Includes tasks nobody logged. */
    bottomTasks: AdminUsageTaskRow[];
    /** The custom tasks the most members logged, by name. */
    topCustomTasks: AdminUsageTaskRow[];
    /** The Dojo tasks open to the cohort asked for, and how many of them were logged. */
    dojoTasks: number;
    dojoTasksUsed: number;
}

/** The response of GET /admin/site-stats/usage. */
export interface GetAdminUsageResponse {
    /** When the usage data was last rebuilt from the timeline (nightly), or null if never. */
    builtAt: string | null;
    period: AdminUsagePeriod;
    tier: AdminUsageTier;
    /** The cohort asked for, or empty for every cohort. */
    cohort: string;
    /** The day of the earliest logged progress, as YYYY-MM-DD. Empty without data. */
    firstDay: string;
    /** The activity of each period, oldest first. Days and weeks only go back so far. */
    periods: AdminUsagePeriodRow[];
    window: AdminUsageWindow;
    /** Members who logged training, tasks completed and time logged, for every member and cohort. */
    scorecard?: AdminScorecard;
    /** Activity, stickiness and time logged; only when asked for with only=engagement. */
    engagement?: AdminEngagement;
    /** Totals while subscribed; sent along with the engagement, once they have been built. */
    lifetime?: AdminLifetime;
    /** The Overview numbers; only when asked for with only=dashboard, once they have been built. */
    dashboard?: AdminDashboard;
    /** Results while subscribed; only when asked for with only=results, once they have been built. */
    results?: AdminResults;
}
