// Facts and strings more than one section of /sensei-review needs. Every string comes from
// COPY.md (strategy/landing-pages-2026-12-v4); Kostya approves the copy before production.
// Terms follow GLOSSARY.md. Section files in this folder hold everything else.

import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';

export type Interval = 'month' | 'year';

export const PAGE_PATH = '/sensei-review';

/** The tier this page sells. Stripe, /prices and the code still call it Game & Profile Review. */
export const SENSEI_REVIEW = {
    tier: SubscriptionTier.GameReview,
    name: 'Sensei Review',
    /** USD per month. Must match priceDataByCurrency.USD on the prices page. */
    price: { month: 200, year: 180 } satisfies Record<Interval, number>,
} as const;

/** The left pricing card. Must match the prices page too. */
export const WORKSHOPS = {
    tier: SubscriptionTier.Lecture,
    name: 'Workshops',
    price: { month: 75, year: 67 } satisfies Record<Interval, number>,
} as const;

export type PageOffer = typeof SENSEI_REVIEW | typeof WORKSHOPS;

/** Every primary button on the page. Never "Join Team X": staff place members on teams. */
export const JOIN_CTA = 'Join Sensei Review';
export const WATCH_CTA = 'Watch a full review';

/** Shown to a member who is already on Sensei Review, in place of the join button. */
export const MEMBER = {
    note: 'You are already on Sensei Review.',
    link: 'Go to your review team',
    /** The classes tab of the profile, where a member finds their review team. */
    href: '/profile?view=classes',
};

/** Where a member whose plan is not billed through Stripe changes it. */
export const MANAGE_SUBSCRIPTION_HREF = '/profile/edit#subscription';

/** Chip on every scene or figure that shows made-up data. */
export const EXAMPLE_LABEL = 'Example';

/** Section anchors, in page order. `pricing` is "join": the nav button and /class use it. */
export const ANCHORS = {
    hero: 'hero',
    howItWorks: 'how-it-works',
    teams: 'teams',
    comparison: 'comparison',
    senseis: 'senseis',
    sampleReview: 'sample-review',
    calendar: 'calendar',
    testimonials: 'testimonials',
    pricing: 'join',
    faq: 'faq',
    finalCta: 'final-cta',
} as const;

/**
 * The six review teams in page order, lowest band first. Bands are the live /class values
 * (REVIEW_TEAMS in class/content.ts); the facts test keeps the two in step.
 */
export const REVIEW_TEAMS = [
    { name: 'Morphy', band: '0-800', from: 0, to: 800 },
    { name: 'Anderssen', band: '800-1300', from: 800, to: 1300 },
    { name: 'Steinitz', band: '800-1300', from: 800, to: 1300 },
    { name: 'Lasker', band: '1300-1600', from: 1300, to: 1600 },
    { name: 'Capablanca', band: '1600-2000', from: 1600, to: 2000 },
    { name: 'Alekhine', band: '2000+', from: 2000, to: undefined },
] as const;

export type TeamName = (typeof REVIEW_TEAMS)[number]['name'];
