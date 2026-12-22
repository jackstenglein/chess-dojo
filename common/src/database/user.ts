import { getNormalizedRating, isCustom } from '../ratings/ratings';
import { TimeManagementRating } from '../ratings/timeManagement';
import { ExamType } from './exam';
import { RatingSystem } from './ratingSystem';
import { CustomTask, RequirementCategory, RequirementProgress } from './requirement';

export { RatingSystem };

/** A summary of a user's performance on a single exam. */
export interface UserExamSummary {
    /** The type of the exam this summary refers to. */
    examType: ExamType;

    /** The cohort range of the exam this summary refers to. */
    cohortRange: string;

    /** The date the user took the exam, in ISO format. */
    createdAt: string;

    /** The rating the user got on the exam, as determined by the exam's linear regression. */
    rating: number;
}

export interface User {
    username: string;
    displayName: string;
    discordUsername: string;
    discordId?: string;
    dojoCohort: string;
    bio: string;
    coachBio?: string;

    ratingSystem: RatingSystem;
    ratings: Partial<Record<RatingSystem, Rating>>;
    ratingHistories?: Record<RatingSystem, RatingHistory[]>;

    /** The user's aggregate time management rating. */
    timeManagementRating?: TimeManagementRating;

    /** Daily aggregate time management ratings, dated by the games played. */
    timeManagementRatingHistory?: RatingHistory[];

    progress: Record<string, RequirementProgress>;
    disableBookingNotifications: boolean;
    disableCancellationNotifications: boolean;
    isAdmin: boolean;
    isCalendarAdmin: boolean;
    isTournamentAdmin: boolean;
    /** Whether the user is a junior admin. See isSiteContentAdmin for what they can do. */
    isJuniorAdmin?: boolean;
    isBetaTester: boolean;
    isCoach: boolean;
    createdAt: string;
    updatedAt: string;
    numberOfGraduations: number;
    previousCohort: string;
    graduationCohorts?: string[];
    lastGraduatedAt: string;

    enableLightMode: boolean;
    /** Whether to enable zen mode. */
    enableZenMode: boolean;
    /**
     * The layout the user last picked on the World Championship live page:
     * stream, analysis or analysis2. Unset until they pick one.
     */
    wcLiveLayout?: string;
    timezoneOverride: string;
    timeFormat: TimeFormat;

    /** The user's preferred language for the UI (e.g. "de", "es"). Empty/undefined = English. */
    language?: string;

    hasCreatedProfile: boolean;

    customTasks?: CustomTask[];

    openingProgress?: Record<
        string,
        {
            exercises?: boolean[];
        }
    >;

    tutorials?: Record<string, boolean>;
    minutesSpent?: Partial<Record<MinutesSpentKey, number>>;

    followerCount: number;
    followingCount: number;

    referralSource: string;

    notificationSettings?: UserNotificationSettings;

    totalDojoScore: number;

    purchasedCourses?: Record<string, boolean>;

    /** The user's subscription status. This must be a top-level attribute because it is a Dynamo GSI key. */
    subscriptionStatus: SubscriptionStatus;
    /** The user's subscription tier. This must be a top-level attribute because it is a Dynamo GSI key. */
    subscriptionTier?: SubscriptionTier;
    /** The user's stripe payment info. */
    paymentInfo?: PaymentInfo;

    coachInfo?: CoachInfo;

    /** The set of club ids the user is a member of. */
    clubs?: string[];
    /** The id of the club the user has designated as their main club. Empty if unset. */
    mainClubId?: string;

    /** A map from exam id to the user's summary for that exam. */
    exams: Record<string, UserExamSummary>;

    /** The IDs of the user's pinned tasks. */
    pinnedTasks?: string[];

    /**
     * The minutes the user has set aside for each pinned task, by day of the week.
     * Maps a task id to 7 numbers (Sunday is index 0; Saturday is index 6), where 0
     * means the task is not planned that day. A pinned task with no entry here is
     * planned every day and shares the day's time with the suggested tasks.
     */
    pinnedTaskMinutes?: Record<string, number[]>;

    /** The day the user's week starts on. Sunday is 0; Saturday is 6. */
    weekStart: 0 | 1 | 2 | 3 | 4 | 5 | 6;

    /** The user's work goal settings. */
    workGoal?: WorkGoalSettings;

    /** The user's history of the work goal. New entries are added only when the work goal is changed. */
    workGoalHistory?: WorkGoalHistory[];

    /** The user's weekly training plan. */
    weeklyPlan?: WeeklyPlan;

    /** The user's custom training plans. */
    customPlans?: CustomPlan[];

    /**
     * The id of the user's active custom plan. Unset or empty means the
     * default Dojo plan is active.
     */
    activePlanId?: string;

    /**
     * The pinned tasks of the user's inactive plans, keyed by plan id ('dojo'
     * for the Dojo plan). The active plan's pins are always in pinnedTasks and
     * pinnedTaskMinutes; they are swapped in and out when the user switches plans.
     */
    planPins?: Record<string, PlanPins>;

    /** The user's schedule of upcoming classical games. */
    gameSchedule?: GameScheduleEntry[];

    /**
     * A map from puzzle theme to the user's overview stats for that theme.
     * The user's overall stats will be under the theme OVERALL.
     */
    puzzles?: Record<string, PuzzleThemeOverview>;

    /** The user's best-ever square color drill rating (0-1500). */
    squareColorRating?: number;

    /** The user's best-ever mate-in-one drill block rating (0-2500). */
    mateInOneRating?: number;

    /** The user's firebase cloud messaging tokens. */
    firebaseTokens?: string[];

    /** The id of the user's game review cohort, if they are a member of the Game & Profile review tier. */
    gameReviewCohortId?: string;

    /** The time already on the user's timer, if it is paused. */
    timerSeconds?: number;

    /** The date the timer was last started or unpaused. If the timer is not running or paused, it will be empty. */
    timerStartedAt?: string;

    /** The ID of the task associated with the timer, if any. */
    timerTaskId?: string;

    /** Tracks which milestone notifications have been sent for this user. Ex: '85_2000-2100' */
    sentMilestoneNotifications?: string[];

    /** Tracks which cohort version the user is currently on. Unset means 2024. */
    cohortVersion?: string;
}

/**
 * Returns the subscription status for the given user.
 * @param user The user to get the subscription status for.
 */
export function getSubscriptionStatus(user?: User): SubscriptionStatus {
    return user?.subscriptionStatus ?? SubscriptionStatus.NotSubscribed;
}

/**
 * Returns the subscription tier for the given user.
 * @param user The user to get the subscription tier for.
 */
export function getSubscriptionTier(user?: User): SubscriptionTier {
    if (getSubscriptionStatus(user) !== SubscriptionStatus.Subscribed) {
        return SubscriptionTier.Free;
    }
    return user?.subscriptionTier || SubscriptionTier.Basic;
}

export interface WorkGoalSettings {
    /**
     * A list of the minutes the user wants to work per day of the week.
     * In conjunction with minutesPerTask, this affects how many tasks the
     * user is suggested. Sunday is index 0; Saturday is index 6.
     */
    minutesPerDay: number[];
}

export interface WorkGoalHistory {
    /** The date the user set the work goal, in ISO 8601. */
    date: string;
    /** The user's work goal on the given date. */
    workGoal: WorkGoalSettings;
}

export interface WeeklyPlan {
    /** The exclusive date the weekly plan ends, in ISO 8601. */
    endDate: string;
    /**
     * The tasks in the plan, in a list ordered by the index of the day of the week.
     * Sunday is index 0; Saturday is index 6.
     */
    tasks: {
        /** The id of the task. */
        id: string;
        /** The work goal of the task in minutes. */
        minutes: number;
    }[][];
    /**
     * The date (in ISO 8601) the user's progress was most recently updated when the weekly plan
     * was last generated.
     */
    progressUpdatedAt: string;
    /** The ids of the user's pinned tasks (in order) when the weekly plan was last generated. */
    pinnedTasks?: string[];
    /** The user's pinned task minutes when the weekly plan was last generated. */
    pinnedTaskMinutes?: Record<string, number[]>;
    /** The date (in ISO 8601) of the user's next scheduled game when the weekly plan was last generated. */
    nextGame: string;
    /** The ids of the user's skipped tasks (in order) when the weekly plan was last generated. */
    skippedTasks?: string[];
}

export interface GameScheduleEntry {
    /** The date the game(s) will be played, in ISO 8601 format. */
    date: string;
    /** The number of games that will be played. */
    count: number;
}

/** A bucket of tasks in a custom training plan. */
export interface CustomPlanBucket {
    /** The id of the bucket. */
    id: string;
    /** The name of the bucket. */
    name: string;
    /**
     * The bucket's color, as a hex string like #faa137. If unset, a default is
     * chosen from the bucket's name or position.
     */
    color?: string;
    /**
     * The Dojo category the bucket stands for, if any. Used for the bucket's
     * icon, so it survives renames.
     */
    category?: RequirementCategory;
    /**
     * The ids of the tasks in the bucket, in display order. Each id refers to
     * a requirement in the training plan or one of the user's custom tasks.
     */
    taskIds: string[];
}

/** The pinned tasks saved for a training plan while it is not active. */
export interface PlanPins {
    /** The ids of the plan's pinned tasks. */
    pinnedTasks?: string[];
    /** The minutes set aside for each pinned task, by day of the week. */
    pinnedTaskMinutes?: Record<string, number[]>;
}

/** A user-created training plan. */
export interface CustomPlan {
    /** The id of the plan. */
    id: string;
    /** The username of the owner of the plan. */
    owner: string;
    /** The name of the plan. */
    name: string;
    /** The date the plan was created, in ISO 8601. */
    createdAt: string;
    /** The date the plan was last updated, in ISO 8601. */
    updatedAt: string;
    /** The buckets in the plan, in display order. */
    buckets: CustomPlanBucket[];
}

export type UserSummary = Pick<User, 'username' | 'displayName' | 'dojoCohort'>;

/** A summary of a user's performance on a single exam. */
export interface UserExamSummary {
    /** The type of the exam this summary refers to. */
    examType: ExamType;

    /** The cohort range of the exam this summary refers to. */
    cohortRange: string;

    /** The date the user took the exam, in ISO format. */
    createdAt: string;

    /** The rating the user got on the exam, as determined by the exam's linear regression. */
    rating: number;
}

export interface PuzzleThemeOverview {
    /** The user's rating for the theme. */
    rating: number;
    /** The user's rating deviation for the theme. */
    ratingDeviation: number;
    /** The user's rating volatility for the theme. */
    volatility: number;
    /** The number of times a user has played a puzzle with the theme. */
    plays: number;
    /** The time the theme was last played, in ISO 8601. */
    lastPlayed: string;
}

/** Sentinel stored in paymentInfo.customerId for admin-granted complimentary access. */
export const PAYMENT_CUSTOMER_ID_OVERRIDE = 'OVERRIDE';

export interface PaymentInfo {
    /** The stripe customer id or a special value (e.g. WIX, OVERRIDE) for non-stripe subscriptions. */
    customerId: string;
    /** The stripe subscription id or a special value for non-stripe subscriptions. */
    subscriptionId: string;
    /** The date the payment info was last updated, in ISO 8601. */
    updatedAt?: string;
    /** When OVERRIDE access ends (RFC3339). Omitted = no expiry until revoked. */
    expiresAt?: string;
    /** The date the OVERRIDE access was granted, in ISO 8601. */
    overrideGrantedAt?: string;
    /** The username of the user who granted the OVERRIDE access. */
    overrideGrantedBy?: string;
    /** The date the OVERRIDE access was last updated, in ISO 8601. */
    overrideUpdatedAt?: string;
    /** The username of the user who last updated the OVERRIDE access. */
    overrideUpdatedBy?: string;
    /** The date the OVERRIDE access was revoked, in ISO 8601. */
    overrideRevokedAt?: string;
    /** The username of the user who revoked the OVERRIDE access. */
    overrideRevokedBy?: string;
    /** Stripe customer id preserved while OVERRIDE is active (restored when override ends). */
    preservedCustomerId?: string;
    preservedSubscriptionStatus?: string;
    preservedSubscriptionTier?: string;
}

export interface CoachInfo {
    stripeId: string;
    onboardingComplete: boolean;
}

export interface UserNotificationSettings {
    discordNotificationSettings?: DiscordNotificationSettings;
    emailNotificationSettings?: EmailNotificationSettings;
    siteNotificationSettings?: SiteNotificationSettings;
}

export interface DiscordNotificationSettings {
    disableMeetingBooking: boolean;
    disableMeetingCancellation: boolean;
    disableCalendarInvite: boolean;
    disableRoundRobinStart: boolean;
    disableGameReviewSubmitted?: boolean;
}

export interface EmailNotificationSettings {
    disableNewsletter: boolean;
    disableInactiveWarning: boolean;
    disableRoundRobinStart: boolean;
    disableSubscriptionCreated: boolean;
}

export interface SiteNotificationSettings {
    disableGameComment: boolean;
    disableGameCommentReplies: boolean;
    disableNewFollower: boolean;
    disableNewsfeedComment: boolean;
    disableNewsfeedReaction: boolean;
    disableCalendarInvite: boolean;
    hideCohortPromptUntil?: string;
}

export type MinutesSpentKey =
    | 'ALL_TIME'
    | 'LAST_7_DAYS'
    | 'LAST_30_DAYS'
    | 'LAST_90_DAYS'
    | 'LAST_365_DAYS'
    | 'NON_DOJO'
    | 'NON_DOJO_LAST_7_DAYS'
    | 'ALL_COHORTS_ALL_TIME'
    | 'ALL_COHORTS_LAST_7_DAYS'
    | 'ALL_COHORTS_LAST_30_DAYS'
    | 'ALL_COHORTS_LAST_90_DAYS'
    | 'ALL_COHORTS_LAST_365_DAYS'
    | 'ALL_COHORTS_NON_DOJO'
    | 'ALL_COHORTS_NON_DOJO_LAST_7_DAYS';

export interface Rating {
    username?: string;
    hideUsername: boolean;
    startRating: number;
    currentRating: number;
    name?: string;
    isProvisional?: boolean;
}

export interface RatingHistory {
    date: string;
    rating: number;
}

export enum SubscriptionStatus {
    Subscribed = 'SUBSCRIBED',
    Canceled = 'CANCELED',
    NotSubscribed = 'NOT_SUBSCRIBED',
}

export enum SubscriptionTier {
    Free = 'FREE',
    Basic = 'BASIC',
    Lecture = 'LECTURE',
    GameReview = 'GAME_REVIEW',
}

export enum TimeFormat {
    Default = '',
    TwelveHour = '12',
    TwentyFourHour = '24',
}

/**
 * Gets the search key for the given user. The search key has its own
 * index in the Dynamo table and allows for quickly finding users based on a
 * given field.
 * @param user The user to get the search key for.
 */
export function getSearchKey(user: User): string {
    let searchKey = `display:${user.displayName}`;
    if (user.discordUsername) {
        searchKey += `_discord:${user.discordUsername}`;
    }
    for (const [system, rating] of Object.entries(user.ratings)) {
        if (rating.username && !rating.hideUsername) {
            searchKey += `_${system}:${rating.username}`;
        }
    }
    return searchKey.toLowerCase();
}

/** If the user's rating deviation is >= this value, they are considered provisional. */
export const PROVISIONAL_PUZZLE_RATING_DEVIATION = 110;

/**
 * Returns the puzzle overview for the given user/theme.
 * @param user The user to get the overview for.
 * @param theme The theme to get the overview for.
 * @returns The puzzle overview for the given user/theme.
 */
export function getPuzzleOverview(
    user: Pick<User, 'puzzles' | 'ratingSystem' | 'ratings'>,
    theme: string,
): PuzzleThemeOverview {
    if (user.puzzles?.[theme]) {
        return adjustRatingDeviation(user.puzzles[theme]);
    }

    const rating = user.ratings[user.ratingSystem]?.currentRating;
    if (!rating || rating <= 0) {
        return {
            rating: 1000,
            ratingDeviation: 350,
            volatility: 0.06,
            plays: 0,
            lastPlayed: new Date().toISOString(),
        };
    }

    if (isCustom(user.ratingSystem)) {
        return {
            rating,
            ratingDeviation: 350,
            volatility: 0.06,
            plays: 0,
            lastPlayed: new Date().toISOString(),
        };
    }

    return {
        rating: getNormalizedRating(rating, user.ratingSystem),
        ratingDeviation: 200,
        volatility: 0.06,
        plays: 0,
        lastPlayed: new Date().toISOString(),
    };
}

const millisecondsPerWeek = 1000 * 60 * 60 * 24 * 7;

/**
 * Adjusts the rating deviation for the given overview to account for periods of
 * inactivity. For each week since the theme was last played, the rating deviation
 * is updated.
 * @param overview The overview to update.
 * @returns The overview with the rating deviation adjusted for inactivity.
 */
function adjustRatingDeviation(overview: PuzzleThemeOverview): PuzzleThemeOverview {
    if (!overview.lastPlayed) {
        return overview;
    }

    const lastPlayed = new Date(overview.lastPlayed);
    const now = new Date();
    const timeDifference = Math.abs(now.getTime() - lastPlayed.getTime());
    const weeksSinceLastPlayed = Math.round(timeDifference / millisecondsPerWeek);
    for (let i = 0; i < weeksSinceLastPlayed; i++) {
        overview.ratingDeviation = Math.sqrt(
            overview.ratingDeviation ** 2 + overview.volatility ** 2,
        );
    }
    return overview;
}

/**
 * Returns whether the user can manage banners and What's New cards and see the landing page
 * results. Admins and junior admins can; everything else for admins needs isAdmin.
 */
export function isSiteContentAdmin(
    user?: Partial<Pick<User, 'isAdmin' | 'isJuniorAdmin'>>,
): boolean {
    return Boolean(user?.isAdmin || user?.isJuniorAdmin);
}
