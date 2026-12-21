import {
    LANDING_PAGES,
    LandingPageResultsResponse,
    LandingSignup,
    SavedTacticsRun,
} from '@jackstenglein/chess-dojo-common/src/lead/admin';

const DAY_MS = 24 * 60 * 60 * 1000;

/** How many of these happened in the last `days` days before `now`. */
export function inLastDays(items: { createdAt?: string }[], days: number, now: Date): number {
    const since = now.getTime() - days * DAY_MS;
    return items.filter((item) => item.createdAt && Date.parse(item.createdAt) >= since).length;
}

export interface PageSummary {
    key: string;
    name: string;
    path: string;
    total: number;
    lastWeek: number;
    /** Sign-ups whose email has a ChessDojo account. */
    accounts: number;
    /** Sign-ups whose account is subscribed now. */
    subscribed: number;
    /** Tactics only: runs of the test, email or not. */
    runs?: number;
    runsLastWeek?: number;
}

/** One line per landing page: sign-ups in all and in the last week. */
export function pageSummaries(data: LandingPageResultsResponse): PageSummary[] {
    const now = new Date(data.generatedAt);
    return LANDING_PAGES.map(({ key, name, path }) => {
        const signups = data.signups[key] ?? [];
        const summary: PageSummary = {
            key,
            name,
            path,
            total: signups.length,
            lastWeek: inLastDays(signups, 7, now),
            accounts: signups.filter((signup) => signup.account).length,
            subscribed: signups.filter(
                (signup) => signup.account?.subscriptionStatus === 'SUBSCRIBED',
            ).length,
        };
        if (key === 'TACTICS_ASSESSMENT') {
            summary.runs = data.tacticsRuns.length;
            summary.runsLastWeek = inLastDays(data.tacticsRuns, 7, now);
        }
        return summary;
    });
}

export interface TestSummary {
    test: string;
    runs: number;
    withEmail: number;
    averageRating: number | undefined;
    averageSolved: number | undefined;
}

const TEST_NAMES: Record<string, string> = {
    openings: 'Openings',
    middlegames: 'Middlegames',
    endgames: 'Endgames',
};

export function testName(test: string): string {
    return TEST_NAMES[test] ?? test;
}

const average = (values: number[]) =>
    values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : undefined;

/** Per test: how many runs, how many from visitors who gave an email, average rating. */
export function testSummaries(runs: SavedTacticsRun[]): TestSummary[] {
    return Object.keys(TEST_NAMES).map((test) => {
        const done = runs.filter((run) => run.test === test);
        const rating = average(done.map((run) => run.rating));
        const solved = average(done.map((run) => run.solved));
        return {
            test,
            runs: done.length,
            withEmail: done.filter((run) => run.email).length,
            averageRating: rating === undefined ? undefined : Math.round(rating),
            averageSolved: solved === undefined ? undefined : Math.round(solved * 10) / 10,
        };
    });
}

/** What a sign-up sent besides its email, as short "name: value" parts. */
export function detailText(signup: LandingSignup): string {
    return Object.entries(signup.details)
        .filter(([key]) => key !== 'visitorId' && key !== 'code')
        .map(([key, value]) => {
            const text =
                typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value);
            return `${key}: ${text}`;
        })
        .join(' · ');
}

const TIER_NAMES: Record<string, string> = {
    BASIC: 'Training Plan',
    LECTURE: 'Lectures',
    GAME_REVIEW: 'Game Review',
};

/** Whether a sign-up made an account, and if so whether it pays: Free, Paid or Canceled. */
export function planText(signup: LandingSignup): string {
    const account = signup.account;
    if (!account) {
        return 'No account';
    }
    if (account.subscriptionStatus === 'SUBSCRIBED') {
        const tier = account.subscriptionTier && TIER_NAMES[account.subscriptionTier];
        return tier ? `Paid · ${tier}` : 'Paid';
    }
    if (account.subscriptionStatus === 'CANCELED') {
        return 'Canceled';
    }
    return 'Free';
}
