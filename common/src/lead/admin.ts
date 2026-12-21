import { TacticsRun } from './tactics';

/** The landing pages whose sign-ups the admin page shows. */
export const LANDING_PAGES = [
    { key: 'TACTICS_ASSESSMENT', name: 'Tactics test', path: '/tactics' },
    { key: 'RUSH_DEMO', name: 'Dojo Rush', path: '/rush' },
    { key: 'LIVE_CLASS', name: 'Live classes', path: '/class' },
    { key: 'WC_PREDICTION', name: 'World Championship picks', path: '/wc' },
    { key: 'WC_RESULTS', name: 'World Championship results', path: '/wc' },
] as const;

export type LandingPageKey = (typeof LANDING_PAGES)[number]['key'];

/** The ChessDojo account that uses a sign-up's email, if one does. */
export interface SignupAccount {
    username: string;
    displayName?: string;
    /** When the account was made. */
    createdAt?: string;
    /** SUBSCRIBED, CANCELED (was paid, isn't now) or NOT_SUBSCRIBED (free). */
    subscriptionStatus: string;
    /** BASIC, LECTURE or GAME_REVIEW while subscribed. */
    subscriptionTier?: string;
}

/** One sign-up on a landing page: who, when, where from, and what they sent. */
export interface LandingSignup {
    email: string;
    createdAt?: string;
    /** The utm_source they came with, if any. */
    source?: string;
    /** Everything else the page saved with the sign-up (ratings, picks, class...). */
    details: Record<string, unknown>;
    /** The account with the same email, if they made one. */
    account?: SignupAccount;
}

/** A saved run of the /tactics test, as the lead service stored it. */
export type SavedTacticsRun = TacticsRun & {
    createdAt: string;
    solved: number;
    total: number;
    /** The email of the visitor, when they asked for the guide from the same browser. */
    email?: string;
};

/** GET /admin/landing-pages: every landing page's sign-ups, and every tactics run. */
export interface LandingPageResultsResponse {
    generatedAt: string;
    signups: Record<LandingPageKey, LandingSignup[]>;
    tacticsRuns: SavedTacticsRun[];
}
