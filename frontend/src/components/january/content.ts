import { ClassOfferTier, LIBRARY, STATS, VALUE_FOOTNOTE } from '@/app/[locale]/class/content';
import { StarterStepId } from '@/components/profile/trainingPlan/starter/starterPlan';
import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import { JANUARY_PROMO } from './promo';

/**
 * Copy for the January Starter Cohort. English only, like the /class page it is
 * built from, until the offer settles.
 */

const { signupClosesLabel, ruleDeadlineLabel, upgradeClaimByLabel } = JANUARY_PROMO;
const UPGRADE = `${JANUARY_PROMO.upgradeDiscountPercent}% off for ${JANUARY_PROMO.upgradeDiscountMonths} months`;

export type HeroVariant = 'gift' | 'resolution' | 'member' | 'evergreen';

export interface HeroCopy {
    /** The first line of the headline. */
    lead: string;
    /** The second line, up to the words set in orange. */
    answer: string;
    /** The words set in orange. */
    mark: string;
    body: string;
    primaryCta: string;
    secondaryCta: string;
}

export const HERO_COPY: Record<HeroVariant, HeroCopy> = {
    resolution: {
        lead: 'New year, same rating?',
        answer: 'Start January with ',
        mark: 'a plan',
        body: `The Starter Plan is free in January. Finish it by ${ruleDeadlineLabel} and you get a premium Dojo plan free for February. Join by ${signupClosesLabel}.`,
        primaryCta: 'Join free',
        secondaryCta: 'Watch a free class first',
    },
    gift: {
        lead: 'Know a chess player?',
        answer: 'Bring them to ',
        mark: 'the Dojo in January',
        body: 'The Starter Plan is free in January, built for their rating. If they finish it, they get a premium Dojo plan free for February. Same for you.',
        primaryCta: 'Join free',
        secondaryCta: 'Invite a friend',
    },
    member: {
        lead: 'Train through January.',
        answer: 'Move up a tier at ',
        mark: 'half price',
        body: `Log ${JANUARY_PROMO.memberDojoWorkHours} hours of Dojo Work in January and your first ${JANUARY_PROMO.upgradeDiscountMonths} months of Workshops or Sensei Review are ${JANUARY_PROMO.upgradeDiscountPercent}% off.`,
        primaryCta: 'See the plans',
        secondaryCta: 'See this week’s classes',
    },
    evergreen: {
        lead: 'Six live classes a week.',
        answer: 'Taught by ',
        mark: 'GMs and IMs',
        body: 'Workshops come with homework and a Discord channel for every class. Sensei Review adds a team at your rating and a weekly review with a sensei.',
        primaryCta: 'See the plans',
        secondaryCta: 'Watch a free class first',
    },
};

/** The offer on the ticket in the hero, one line per step. */
export const TICKET = {
    cohort: {
        lines: [
            { label: 'Join free', value: `by ${signupClosesLabel}` },
            { label: 'Finish the Starter Plan', value: `by ${ruleDeadlineLabel}` },
            { label: 'February', value: '$0' },
        ],
        footer: 'Starter Plan free in January. Then a premium plan free for February, Workshops and Sensei Review included.',
    },
    member: {
        lines: [
            { label: 'Train', value: 'all January' },
            {
                label: `Log ${JANUARY_PROMO.memberDojoWorkHours} hours of Dojo Work`,
                value: `by ${ruleDeadlineLabel}`,
            },
            { label: 'Next tier', value: `${JANUARY_PROMO.upgradeDiscountPercent}% off` },
        ],
        footer: `First ${JANUARY_PROMO.upgradeDiscountMonths} months of Workshops or Sensei Review. Claim by ${upgradeClaimByLabel}.`,
    },
};

/**
 * The words around the Starter Plan. The steps themselves, their names and what they
 * ask for, come from the training plan's own text.
 */
export const JOURNEY_COPY = {
    heading: 'Finish the Starter Plan. Get a premium plan free for February.',
    description:
        'This is the Dojo’s Starter Plan, free on every account. Five steps, in order. You tick each one off in your training plan.',
    /** The part of the game each step trains. */
    trains: {
        [StarterStepId.Welcome]: 'Getting set up',
        [StarterStepId.DojoRush]: 'Tactics',
        [StarterStepId.MasterGame]: 'Strategy',
        [StarterStepId.EndgameAlgorithm]: 'Endgames',
        [StarterStepId.ClassicalGame]: 'Playing',
        [StarterStepId.AnnotateGame]: 'Analysis',
    } satisfies Record<StarterStepId, string>,
    progress: {
        label: 'Starter Plan',
        of: 'of',
        february: 'February',
        before: 'Regular price',
        after: '$0',
        caption: `All done by ${ruleDeadlineLabel}, then pick any plan.`,
    },
    cta: 'Join free',
    replay: 'Play it again',
};

export interface StepCopy {
    title: string;
    description: string;
}

export const MEMBER_STEPS: StepCopy[] = [
    {
        title: 'Train as usual in January',
        description: 'Stay on your plan and log your work the way you always do.',
    },
    {
        title: `Log ${JANUARY_PROMO.memberDojoWorkHours} hours of Dojo Work by ${ruleDeadlineLabel}`,
        description:
            'That works out to about three and a half hours a week. Your scoreboard shows your last 30 days.',
    },
    {
        title: `Move up at ${JANUARY_PROMO.upgradeDiscountPercent}% off`,
        description: `Workshops or Sensei Review, ${UPGRADE} on monthly billing. Claim it by ${upgradeClaimByLabel}.`,
    },
];

/**
 * For a member whose account is older than the signup window. The site can't tell an
 * old free account that subscribed in the window from a long-time member, so both read this.
 */
export const MEMBER_COHORT_LINE = `Joined between December 20 and ${signupClosesLabel}? You’re in the January cohort: finish the Starter Plan by ${ruleDeadlineLabel} and you get a premium Dojo plan free for February.`;

export const MEMBER_OFFER_TERMS = `January upgrade: log ${JANUARY_PROMO.memberDojoWorkHours} hours of Dojo Work by ${ruleDeadlineLabel}, then claim ${UPGRADE} on this plan by ${upgradeClaimByLabel}. Upgrading today is at the regular price.`;

export const SEMINAR_COPY = {
    heading: 'Week one: meet a GM, live',
    body: 'Two orientation seminars with GM Jesse Kraai. Say out loud what you want from your chess this year. Both are recorded, and you only need one.',
};

export const INVITE_COPY = {
    heading: 'Bring a friend. January is free for them too.',
    body: 'They make their own free account, so the plan follows their rating and they train with players at their level. No card, nothing to buy.',
    steps: [
        'Send them the invite link.',
        `They join free by ${signupClosesLabel} and start the Starter Plan with the cohort.`,
        `If they finish it by ${ruleDeadlineLabel}, they get a premium Dojo plan free for February.`,
    ],
    cta: 'Copy the invite link',
    share: 'Share the invite',
    copied: 'Link copied',
    shareText:
        'The ChessDojo Starter Plan is free in January. Finish it and you get a premium Dojo plan free for February. Join me:',
    card: {
        title: 'January in the Dojo',
        line: 'A free month on the Starter Plan',
        link: 'chessdojo.club/january',
    },
};

/** The line across the top of every page while the offer runs. */
export const BANNER_COPY = {
    newcomer: {
        lead: 'Train free in January.',
        line: `Finish the Starter Plan and get a premium Dojo plan free for February, Workshops and Sensei Review included. Join by ${signupClosesLabel}.`,
        /** The line on a phone. */
        short: `Starter Plan free in January. Finish it, get a premium plan free for February. Join by ${signupClosesLabel}.`,
        cta: 'See the offer',
    },
    member: {
        lead: 'January upgrade',
        line: `Log ${JANUARY_PROMO.memberDojoWorkHours} hours of Dojo Work in January and move up a tier at ${UPGRADE}.`,
        short: `Log ${JANUARY_PROMO.memberDojoWorkHours} hours in January and move up a tier at ${UPGRADE}.`,
        cta: 'See how it works',
    },
    close: 'Close the January banner',
};

export const STICKY_COPY = {
    message: `Starter Plan free in January. Finish it, get a premium plan free for February. Join by ${signupClosesLabel}.`,
    cta: 'Join free',
};

export interface PlanCardCopy {
    /** Who the plan is for, in one line. */
    line: string;
    includes: string[];
    /** What the same thing costs bought on its own. Every figure is already on the site. */
    anchor: { label: string; value: string };
    tag?: string;
    cta: string;
}

export const PLAN_CARDS: Record<ClassOfferTier, PlanCardCopy> = {
    [SubscriptionTier.Basic]: {
        line: 'The training plan and the community.',
        includes: [
            'A training plan for your rating, 0 to 2500',
            'Every opening course',
            'Dojo Rush, puzzles and the game database',
            'Your cohort on Discord',
        ],
        anchor: { label: 'The opening courses in the Dojo shop', value: '$225' },
        cta: 'Join with Core',
    },
    [SubscriptionTier.Lecture]: {
        tag: 'Best place to start live classes',
        line: 'Live classes with GMs and IMs, every week.',
        includes: [
            'Six live classes a week, with homework',
            `${LIBRARY.courses} recorded courses, ${LIBRARY.workshopHours}+ hours`,
            'A Discord channel for every class',
            'Everything in Core',
        ],
        anchor: { label: 'The same courses in the Dojo shop', value: '$745' },
        cta: 'Join with Workshops',
    },
    [SubscriptionTier.GameReview]: {
        line: 'A sensei on your own games.',
        includes: [
            'A weekly review with a GM or IM',
            'A team of about 10 players at your rating',
            'A weekly peer review with your team',
            'Everything in Workshops',
        ],
        anchor: { label: 'One private hour with a US GM', value: '$150 to $200' },
        cta: 'Join with Sensei Review',
    },
};

export const PLANS_COPY = {
    cohort: {
        heading:
            'The Starter Plan is free in January. Finish it and get a premium plan free for February.',
        description: `Join free and finish the Starter Plan by ${ruleDeadlineLabel}. Then any premium plan below is $0 for February.`,
        cta: 'Join free',
        note: 'No card needed in January. You pick your plan in February.',
        /** For members who aren't signed in: their offer is the upgrade, not the free month. */
        members: {
            lead: 'Already a member?',
            text: 'Members have their own January offer.',
            cta: 'Sign in to see your price',
        },
    },
    member: {
        heading: `Members: move up a tier at ${JANUARY_PROMO.upgradeDiscountPercent}% off`,
        description: `Log ${JANUARY_PROMO.memberDojoWorkHours} hours of Dojo Work by ${ruleDeadlineLabel} and your first ${JANUARY_PROMO.upgradeDiscountMonths} months of Workshops or Sensei Review are half price. Claim it by ${upgradeClaimByLabel}.`,
        note: 'The free February is for new players. Your offer as a member is 50% off the next tier.',
    },
    evergreen: {
        heading: 'Pick how closely you want to train with the senseis',
        description:
            'Every plan includes the training plan for your rating. Live classes start with Workshops.',
    },
    price: 'Price',
    perMonth: '/ month',
    /**
     * The cohort's price: what finishing the Starter Plan makes the next month cost, with
     * the regular price as the small print under it.
     */
    february: {
        value: '$0',
        unit: 'for February',
        caption: 'if you finish the Starter Plan in January',
        regular: (price: string) =>
            `January is free. From March the regular ${price} / month, only if you stay.`,
    },
    /** For a newcomer who wants a paid plan now, outside the free January. */
    subscribeNow: (price: string) => `Or subscribe now at ${price} / month`,
    /** A member's price on the tiers above their own: the half price, big, like the cohort's $0. */
    upgrade: {
        value: `${JANUARY_PROMO.upgradeDiscountPercent}% off`,
        unit: `for ${JANUARY_PROMO.upgradeDiscountMonths} months`,
        caption: (price: string) =>
            `${price} / month if you log ${JANUARY_PROMO.memberDojoWorkHours} hours of Dojo Work in January`,
        regular: (price: string) =>
            `Claim it February 1 to ${upgradeClaimByLabel}. Upgrading before then is at the regular ${price} / month.`,
        cta: (price: string) => `Upgrade now at ${price} / month`,
    },
    billing: { label: 'Billing', month: 'Monthly', year: 'Yearly' },
    current: 'Your current plan',
    checkout: 'Secure checkout with Stripe. Cancel any time from your profile.',
    footnote: `Workshops: seven recorded workshop courses sell for $520 and the opening courses for $225 in the Dojo shop. ${VALUE_FOOTNOTE}`,
};

export interface MemberVoice {
    quote: string;
    name: string;
    /** What the member was talking about. */
    about: string;
}

/**
 * What members wrote in the Dojo Discord thread "Live class testimonials", January and
 * February 2026. Each line is theirs, word for word.
 */
export const MEMBER_VOICES = {
    heading: 'Members on the live classes',
    source: 'Written by members in the Dojo Discord, January and February 2026.',
    lead: {
        quote: 'Already my effort on my study has gone from a few hours a week to a couple hours a day. I’ve learned more in a month than maybe the past year on my own.',
        name: 'jerrylmacdonald',
        about: 'On the small group approach',
    } satisfies MemberVoice,
    others: [
        {
            quote: 'The weekly homework pushed my thinking in all the right ways, and breaking down the positions together in class made the anticipation build all week.',
            name: 'LordBandit',
            about: 'On the Calculation workshop',
        },
        {
            quote: 'For $200 a month the Dojo offers 5-10 hours of weekly content which is very cost effective compared to private lessons (usually a one hour lesson per week at $50-$100).',
            name: 'Aaron Wilson',
            about: 'On Sensei Review',
        },
        {
            quote: 'This class helped me break through a mental barrier that had kept me from trying this opening.',
            name: 'LordBandit',
            about: 'On The Najdorf workshop',
        },
    ] satisfies MemberVoice[],
};

/** The note on a member's own training plan. */
export const NOTE_COPY = {
    cohortProgress: {
        title: JANUARY_PROMO.name,
        body: `Finish the Starter Plan by ${ruleDeadlineLabel} and you get a premium Dojo plan free for February. Steps marked Skip don’t count.`,
    },
    cohortDone: {
        title: JANUARY_PROMO.name,
        body: 'You’re through the Starter Plan. We check the cohort every Monday, and once it’s confirmed you get an email to pick your free premium plan for February.',
    },
    cohortClaim: {
        title: JANUARY_PROMO.name,
        body: `If you finished the Starter Plan by ${ruleDeadlineLabel}, you get a premium Dojo plan free for February. Check your email for how to claim it.`,
    },
    memberUpgrade: {
        title: 'January in the Dojo',
        body: `Members from before December 20: log ${JANUARY_PROMO.memberDojoWorkHours} hours of Dojo Work by ${ruleDeadlineLabel} and you can move up a tier at ${UPGRADE}. Joined between December 20 and ${signupClosesLabel}: finish the Starter Plan by ${ruleDeadlineLabel} and you get a premium plan free for February.`,
    },
    memberClaim: {
        title: 'January in the Dojo',
        body: `If you logged ${JANUARY_PROMO.memberDojoWorkHours} hours of Dojo Work in January, you can move up a tier at ${UPGRADE}. Claim it by ${upgradeClaimByLabel}. Joined the January cohort and finished the Starter Plan? Your premium plan is free for February.`,
    },
    cta: 'How it works',
};

/** The all-time totals, the same as the /class page's. */
export const PROOF_STATS = STATS;

export const PRICES_COPY = {
    freeClass: {
        heading: 'Not sure yet? Watch a full class first.',
        body: 'One recorded class from start to finish, free, so you can see how a sensei teaches before you pick a plan.',
        cta: 'Watch a free class',
    },
    faqHeading: 'Questions before you pick',
};

export const CLOSING_COPY = {
    title: `The January cohort closes on ${signupClosesLabel}.`,
    body: `Join free, come to a seminar and finish the Starter Plan by ${ruleDeadlineLabel}. Your premium plan for February is on us.`,
    cta: 'Join free',
};

export const JANUARY_FAQ = [
    {
        question: 'What exactly do I have to do in January?',
        answer: `Join free by ${signupClosesLabel} and finish the Starter Plan by ${ruleDeadlineLabel}: the welcome tasks, one Dojo Rush run, one Endgame Algorithm, one classical game and one annotated game. Pressing Skip on the plan doesn’t count.`,
    },
    {
        question: 'Do I pay anything in January?',
        answer: 'No. January is free on the Starter Plan, and you don’t need a card to join.',
    },
    {
        question: 'When do I get my free premium plan?',
        answer: 'We check the cohort every Monday in January. Once your Starter Plan is done, you get an email with how to claim February. Pick any plan, Core, Workshops or Sensei Review, and your first month is $0.',
    },
    {
        question: 'I’m already a member. What do I get?',
        answer: 'Members have their own January offer. Sign in and open this page to see it. The free February is for the new cohort.',
    },
    {
        question: 'I already have a free account. Does that count?',
        answer: `Yes. Open chessdojo.club/starter-plan by ${signupClosesLabel} to put your training plan on the Starter Plan.`,
    },
    {
        question: 'Can I bring a friend?',
        answer: `Yes, and it’s free for them too. Send them chessdojo.club/january. They make their own account by ${signupClosesLabel} and start the Starter Plan with the cohort.`,
    },
    {
        question: 'What happens at the orientation seminars?',
        answer: 'Two live sessions with GM Jesse Kraai, on January 3 and January 5. You meet the senseis and the players starting with you, and you talk about what you want from your chess this year. Both are recorded.',
    },
    {
        question: 'What if I don’t want to stay after February?',
        answer: 'Cancel any time from your profile before your March payment. You only pay if you choose to stay.',
    },
];
