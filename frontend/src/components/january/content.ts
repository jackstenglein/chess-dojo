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
        body: `Sign up on Core before ${signupClosesLabel}. Finish the Starter Plan by ${ruleDeadlineLabel} and Core is free in February, with premium plans at ${JANUARY_PROMO.upgradeDiscountPercent}% off.`,
        primaryCta: 'Join with Core',
        secondaryCta: 'Watch a free class first',
    },
    gift: {
        lead: 'Know a chess player?',
        answer: 'Bring them to ',
        mark: 'the Dojo in January',
        body: `They sign up on Core before ${signupClosesLabel}. If they finish the Starter Plan, Core is free in February and premium plans are ${JANUARY_PROMO.upgradeDiscountPercent}% off. Same for you.`,
        primaryCta: 'Join with Core',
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
            { label: 'Join Core', value: `before ${signupClosesLabel}` },
            { label: 'Finish the Starter Plan', value: `by ${ruleDeadlineLabel}` },
            { label: 'February', value: '$0' },
        ],
        footer: `Core free in February. Upgrade to Workshops or Sensei Review at ${JANUARY_PROMO.upgradeDiscountPercent}% off.`,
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
    heading: 'Finish the Starter Plan. Get Core free in February.',
    description:
        'This is the Dojo’s Starter Plan on Core. Six steps, in order. You tick each one off in your training plan.',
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
        caption: `All done by ${ruleDeadlineLabel}, then Core is free in February. Premium plans are ${JANUARY_PROMO.upgradeDiscountPercent}% off.`,
    },
    cta: 'Join with Core',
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
export const MEMBER_COHORT_LINE = `Joined Core between December 20 and ${signupClosesLabel}? You’re in the January cohort: finish the Starter Plan by ${ruleDeadlineLabel} and Core is free in February, with premium plans at ${JANUARY_PROMO.upgradeDiscountPercent}% off.`;

export const MEMBER_OFFER_TERMS = `January upgrade: log ${JANUARY_PROMO.memberDojoWorkHours} hours of Dojo Work by ${ruleDeadlineLabel}, then claim ${UPGRADE} on this plan by ${upgradeClaimByLabel}. Upgrading today is at the regular price.`;

export const SEMINAR_COPY = {
    heading: 'Week one: meet a GM, live',
    body: 'Two optional orientation seminars with GM Jesse Kraai. Discuss your chess goals and learn how the Dojo can help you achieve them.',
};

export const INVITE_COPY = {
    heading: 'Bring a friend. The January offer is for them too.',
    body: 'They sign up on Core, so the plan follows their rating and they train with players at their level.',
    steps: [
        'Send them the invite link.',
        `They join Core before ${signupClosesLabel} and start the Starter Plan with the cohort.`,
        `If they finish it by ${ruleDeadlineLabel}, Core is free in February and premium plans are ${JANUARY_PROMO.upgradeDiscountPercent}% off.`,
    ],
    cta: 'Copy the invite link',
    share: 'Share the invite',
    copied: 'Link copied',
    shareText:
        'Sign up on ChessDojo Core before January 10. Finish the Starter Plan and Core is free in February, with premium plans at 50% off. Join me:',
    card: {
        title: 'January in the Dojo',
        line: 'Join Core, finish the Starter Plan, get February free',
        link: 'chessdojo.club/january',
    },
};

/** The line across the top of every page while the offer runs. */
export const BANNER_COPY = {
    newcomer: {
        lead: 'Join Core before January 10.',
        line: `Finish the Starter Plan and Core is free in February, with premium plans at ${JANUARY_PROMO.upgradeDiscountPercent}% off. Sign up before ${signupClosesLabel}.`,
        /** The line on a phone. */
        short: `Join Core before ${signupClosesLabel}. Finish the Starter Plan, get Core free in February.`,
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
    message: `Join Core before ${signupClosesLabel}. Finish the Starter Plan, get Core free in February.`,
    cta: 'Join with Core',
};

export interface PlanCardCopy {
    /** Who the plan is for, in one line. */
    line: string;
    includes: string[];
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
        cta: 'Join with Sensei Review',
    },
};

export const PLANS_COPY = {
    cohort: {
        heading: 'Sign up on Core. Finish the Starter Plan and Core is free in February.',
        description: `Join Core before ${signupClosesLabel} and finish the Starter Plan by ${ruleDeadlineLabel}. Then Core is $0 for February, and Workshops and Sensei Review are ${JANUARY_PROMO.upgradeDiscountPercent}% off.`,
        cta: 'Join with Core',
        note: `Sign up on Core before ${signupClosesLabel}. Finish the Starter Plan by ${ruleDeadlineLabel}.`,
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
        note: 'The free Core February is for new members. Your offer as a member is 50% off the next tier.',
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
            `Core is ${price} / month in January. February is free if you finish. From March the regular ${price} / month, only if you stay.`,
    },
    /** A cohort finisher's price on Workshops or Sensei Review. */
    cohortUpgrade: {
        value: `${JANUARY_PROMO.upgradeDiscountPercent}% off`,
        unit: 'for February',
        caption: 'if you finish the Starter Plan in January',
        regular: (price: string) =>
            `Upgrade from Core. Claim it by ${upgradeClaimByLabel}. The regular price is ${price} / month.`,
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
    included: 'Included in your plan',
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
        body: `Finish the Starter Plan by ${ruleDeadlineLabel} and Core is free in February, with premium plans at ${JANUARY_PROMO.upgradeDiscountPercent}% off. Steps marked Skip don’t count.`,
    },
    cohortDone: {
        title: JANUARY_PROMO.name,
        body: 'You’re through the Starter Plan. We check the cohort every Monday, and once it’s confirmed you get an email: Core is free for February, and you can upgrade to a premium plan at 50% off.',
    },
    cohortClaim: {
        title: JANUARY_PROMO.name,
        body: `If you finished the Starter Plan by ${ruleDeadlineLabel}, Core is free for February and premium plans are ${JANUARY_PROMO.upgradeDiscountPercent}% off. Check your email for how to claim it.`,
    },
    memberUpgrade: {
        title: 'January in the Dojo',
        body: `Members from before December 20: log ${JANUARY_PROMO.memberDojoWorkHours} hours of Dojo Work by ${ruleDeadlineLabel} and you can move up a tier at ${UPGRADE}. Joined Core between December 20 and ${signupClosesLabel}: finish the Starter Plan by ${ruleDeadlineLabel} and Core is free in February, with premium plans at ${JANUARY_PROMO.upgradeDiscountPercent}% off.`,
    },
    memberClaim: {
        title: 'January in the Dojo',
        body: `If you logged ${JANUARY_PROMO.memberDojoWorkHours} hours of Dojo Work in January, you can move up a tier at ${UPGRADE}. Claim it by ${upgradeClaimByLabel}. Joined the January cohort on Core and finished the Starter Plan? Core is free for February, and premium plans are ${JANUARY_PROMO.upgradeDiscountPercent}% off.`,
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
    title: `The January cohort closes before ${signupClosesLabel}.`,
    body: `Join Core, come to a seminar and finish the Starter Plan by ${ruleDeadlineLabel}. Core is free in February, and premium plans are ${JANUARY_PROMO.upgradeDiscountPercent}% off.`,
    cta: 'Join with Core',
};

export const JANUARY_FAQ = [
    {
        question: 'What exactly do I have to do in January?',
        answer: `Sign up on Core before ${signupClosesLabel} and finish the Starter Plan by ${ruleDeadlineLabel}: the welcome tasks, one Dojo Rush run, one master game, one Endgame Algorithm, one classical game and one annotated game. Pressing Skip on the plan doesn’t count.`,
    },
    {
        question: 'Do I pay anything in January?',
        answer: 'Yes. You sign up on Core, which is $20 a month. February is free on Core if you finish the Starter Plan.',
    },
    {
        question: 'When do I get Core free in February?',
        answer: 'If you choose to stay on the Core tier, you will automatically get February for free. If you want to upgrade to Workshops or Sensei Review, you will be able to claim your 50% off starting in late January until February 15th.',
    },
    {
        question: 'I’m already a member. What do I get?',
        answer: 'Members have their own January offer. Sign in and open this page to see it. The free Core February is for new members.',
    },
    {
        question: 'I already have a free account. Does that count?',
        answer: `Not until you sign up on Core. Subscribe to Core before ${signupClosesLabel}, then finish the Starter Plan by ${ruleDeadlineLabel}.`,
    },
    {
        question: 'Can I bring a friend?',
        answer: `Yes. Send them chessdojo.club/january. They sign up on Core before ${signupClosesLabel} and start the Starter Plan with the cohort.`,
    },
    {
        question: 'What happens at the orientation seminars?',
        answer: 'Two live sessions with GM Jesse Kraai, on January 4 and January 5. You meet the sensei and the players starting with you, and you talk about what you want from your chess this year. Both are recorded and optional.',
    },
    {
        question: 'What if I don’t want to stay after February?',
        answer: 'Cancel any time from your profile before your March payment. You only pay if you choose to stay.',
    },
];
