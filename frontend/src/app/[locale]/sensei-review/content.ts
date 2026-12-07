// Every fact on /sensei-review. Working copy: final words come from the copywriting pass and
// Kostya's OK. Terms follow GLOSSARY.md (Sensei Review, review team, review call, sensei).
// Sources: the /prices matrix (upsell/PriceMatrix.tsx), /class content.ts and FACTS.md.

import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import { CLASS_COVERS } from '../class/content';

export type Interval = 'month' | 'year';

export const PAGE_PATH = '/sensei-review';

/** The tier this page sells. Stripe and /prices still call it "Game & Profile Review". */
export const SENSEI_REVIEW = {
    tier: SubscriptionTier.GameReview,
    name: 'Sensei Review',
    /** USD per month. Must match priceDataByCurrency.USD in the prices page. */
    price: { month: 200, year: 180 } satisfies Record<Interval, number>,
} as const;

/** The co-main card on the pricing section. Must match the prices page too. */
export const WORKSHOPS = {
    tier: SubscriptionTier.Lecture,
    name: 'Workshops',
    price: { month: 75, year: 67 } satisfies Record<Interval, number>,
} as const;

export type PageOffer = typeof SENSEI_REVIEW | typeof WORKSHOPS;

export const JOIN_CTA = 'Join Sensei Review';

/** Where a Sensei Review member finds their review team: the classes tab of their profile. */
export const TEAM_AREA_HREF = '/profile?view=classes';

/** Where a member whose plan is not billed through Stripe changes it. */
export const MANAGE_SUBSCRIPTION_HREF = '/profile/edit#subscription';

/** The anchor every "join" link on the page points at. */
export const JOIN_ELEMENT_ID = 'join';
export const SAMPLE_ELEMENT_ID = 'sample';

export const PAGE_META = {
    title: 'Sensei Review: a Grandmaster reviews your games | ChessDojo',
    description:
        'Join a review team of players at your level. Every week a GM or IM reviews one teammate’s games and training on a recorded call, and you watch every team’s reviews.',
    ogAlt: 'ChessDojo Sensei Review. A Grandmaster reviews your games.',
};

export const HERO = {
    headline: 'A Grandmaster reviews your games.',
    headlineLines: { left: ['A grand', 'master'], medallion: 'reviews', right: ['your', 'games.'] },
    tagline: 'A team at your level trains with you.',
    sub: 'Every week your review team meets with a GM or IM. On your turn, the sensei goes through your games and your training. Between calls you spar with teammates and follow your plan.',
    billing: ['Every week', 'On your team’s review call', 'GMs and IMs', 'Every call recorded'],
    watchLink: 'Watch a full review',
    portrait: {
        alt: 'GM Jesse Kraai, printed in halftone',
        caption: 'GM Jesse Kraai, one of six senseis',
    },
    /** The side list: what the week holds besides the review call. */
    undercard: [
        { name: 'Peer review', when: 'Weekly' },
        { name: 'Sparring', when: 'With teammates' },
        { name: 'Training plan', when: 'Daily' },
        { name: 'Every team’s recordings', when: 'On demand' },
    ],
    /** Moves of the Example scoresheet: a Najdorf, with the sensei's mark on Black's move 11. */
    scoresheet: {
        label: 'Example',
        markedMove: 11,
        moves: [
            ['e4', 'c5'],
            ['Nf3', 'd6'],
            ['d4', 'cxd4'],
            ['Nxd4', 'Nf6'],
            ['Nc3', 'a6'],
            ['Be3', 'e5'],
            ['Nb3', 'Be6'],
            ['f3', 'Nbd7'],
            ['Qd2', 'Be7'],
            ['O-O-O', 'O-O'],
            ['g4', 'b5'],
            ['g5', 'Nh5'],
        ] as [string, string][],
    },
};

export const MEMBER_NOTE = {
    title: 'You’re already on Sensei Review.',
    link: 'Go to your review team',
};

// ---- How it works (ticket 02): the fight week, seven rounds ----

export interface Round {
    key: string;
    title: string;
    body: string;
    /** A second, smaller line under the body. */
    note?: string;
}

export const HOW_IT_WORKS = {
    heading: { before: 'How a week on a ', accent: 'review team', after: ' runs' },
    sub: 'Seven rounds, the same for every team. Round four is the one with your name on it.',
    /** The round billed as the main event. */
    mainKey: 'turn',
    seal: 'Main event',
    rounds: [
        {
            key: 'join',
            title: 'You join',
            body: 'Join Sensei Review. Workshops and the full class library come with it.',
        },
        {
            key: 'team',
            title: 'Staff place you on a review team',
            body: 'Teams follow Dojo cohorts. Staff place you on the team for your rating.',
        },
        {
            key: 'call',
            title: 'Your team meets every week',
            body: 'Each review call has a peer review, then a sensei review. The whole team is on the call.',
        },
        {
            key: 'turn',
            title: 'Your turn',
            body: 'A sensei goes through your games and your Dojo profile: training hours, tasks done and skipped, long games played.',
            note: 'Your team follows a review queue. Each week the next member who is not paused is up. You can pause your spot.',
        },
        {
            key: 'spar',
            title: 'Spar with your teammates',
            body: 'Spar opening positions with your team. You set the games up yourselves in the team’s Discord.',
        },
        {
            key: 'plan',
            title: 'Follow your training plan',
            body: 'Between calls you work through your plan, and your profile shows what you did.',
        },
        {
            key: 'watch',
            title: 'Watch every review call',
            body: 'Every team’s review calls are recorded. Watch any of them, at any rating.',
        },
    ] satisfies Round[],
    close: 'Staff put you on the card for your rating.',
};

// ---- Comparison: tale of the tape (ticket 03) ----

export type CornerId = 'videos' | 'lessons' | 'sensei';

export interface TapeRow {
    label: string;
    cells: Record<CornerId, string>;
    /** The corner that takes the row. Rows with no clear winner have none. */
    winner?: CornerId;
}

/**
 * Three corners and the rows a buyer weighs. The price anchor is FACTS.md's "one private hour
 * with a US GM: about $150-200", already approved on /class. The private coach wins the row where
 * the hour is all yours, and the table says so plainly.
 */
export const COMPARISON = {
    eyebrow: 'Tale of the tape',
    heading: 'Videos, a coach or a team',
    intro: `One hour with a US GM costs about $150-200. A month of Sensei Review costs $${SENSEI_REVIEW.price.month}. Here is what each corner gives you, including the row a private coach wins.`,
    caption: 'Tale of the tape: YouTube videos, a private coach and Sensei Review',
    winLabel: 'Wins',
    corners: [
        { id: 'videos', name: 'YouTube videos', weight: 'Free, made for everyone' },
        { id: 'lessons', name: 'Private coach', weight: 'A US GM, by the hour' },
        { id: 'sensei', name: 'Sensei Review', weight: 'A team at your level' },
    ] satisfies { id: CornerId; name: string; weight: string }[],
    rows: [
        {
            label: 'Price',
            cells: {
                videos: 'Free',
                lessons: 'About $150-200 for one hour',
                sensei: `$${SENSEI_REVIEW.price.month} a month, about the price of that one hour`,
            },
        },
        {
            label: 'Feedback on your games',
            cells: {
                videos: 'Nobody sees your games',
                lessons: 'In every lesson you book',
                sensei: 'On your turn, from a GM or IM, with your training in view',
            },
        },
        {
            label: 'Players at your level to measure against',
            cells: {
                videos: 'Comments from strangers',
                lessons: 'Just you and the coach',
                sensei: 'A team of about ten players near your rating, and sparring with them',
            },
            winner: 'sensei',
        },
        {
            label: 'Accountability for your training',
            cells: {
                videos: 'Up to you',
                lessons: 'Once a lesson',
                sensei: 'Your profile shows the hours and tasks you did, and your team sees it',
            },
            winner: 'sensei',
        },
        {
            label: 'Learning from other players’ reviews',
            cells: {
                videos: 'Strong players’ games, rarely at your level',
                lessons: 'Your games only',
                sensei: 'Every team’s review calls, recorded, at every rating',
            },
            winner: 'sensei',
        },
        {
            label: 'The hour is all yours',
            cells: {
                videos: 'Made for a whole audience',
                lessons: 'Every minute is about your chess',
                sensei: 'Shared with your team. Your turn comes up in the review queue',
            },
            winner: 'lessons',
        },
    ] as TapeRow[],
    footnote: `Sensei Review: $${SENSEI_REVIEW.price.month} a month, or $${SENSEI_REVIEW.price.year} a month billed yearly.`,
};

/**
 * Teams (ticket 04): the six review teams as an undercard. Bands are the /class review teams
 * (class/content.ts REVIEW_TEAMS); the namesake portraits are public-domain Commons prints, see
 * assets/teams/PROVENANCE.md. Staff place members; nothing here lets a visitor pick a team.
 */
export const TEAMS = {
    kicker: 'The undercard',
    heading: 'Six review teams on the card',
    lede: 'Teams follow Dojo cohorts, and staff place you on the team for your rating. Each team has about ten players and a private Discord channel.',
    bandLabel: 'Weight class',
    /** Printed on every portrait after the per-photo credit. */
    creditSuffix: 'Wikimedia Commons, public domain',
    footer: ['About ten players a team', 'A private Discord channel each', 'Placed by staff'],
    /** Anderssen and Steinitz share a band on purpose. */
    sameLevelNote: 'Anderssen and Steinitz are two teams at the same level, 800-1300.',
    teams: [
        { name: 'Morphy', band: '0-800', namesake: 'Paul Morphy', credit: 'c. 1859' },
        { name: 'Anderssen', band: '800-1300', namesake: 'Adolf Anderssen', credit: 'DPLA' },
        { name: 'Steinitz', band: '800-1300', namesake: 'Wilhelm Steinitz', credit: 'DPLA' },
        { name: 'Lasker', band: '1300-1600', namesake: 'Emanuel Lasker', credit: '1908' },
        {
            name: 'Capablanca',
            band: '1600-2000',
            namesake: 'José Raúl Capablanca',
            credit: 'Agence Rol, 1921',
        },
        {
            name: 'Alekhine',
            band: '2000+',
            namesake: 'Alexander Alekhine',
            credit: 'Library of Congress',
        },
    ],
} as const;

// ---- Schedule (ticket 05): the fight-week calendar ----
export const SCHEDULE_ELEMENT_ID = 'schedule';

export const SCHEDULE = {
    kicker: 'Fight week',
    headline: 'The week on the card',
    sub: 'Every workshop and every team’s review call this week, from the live class calendar. Tap one to see what it is.',
    zonePrefix: 'Times in your time zone',
    fallbackNote: 'Example week. The live calendar did not load, so this is a typical week.',
    loading: 'Loading this week’s calendar',
    restDay: 'Open day',
    review: {
        kind: 'Review call',
        body: 'The team’s weekly call: a peer review, then a sensei review, with the whole team present. Recorded, and every Sensei Review member can watch it.',
    },
    workshop: {
        kind: 'Workshop',
        allLevels: 'All levels',
        body: 'A live class with a sensei, open to Workshops and Sensei Review members. Recorded for the class library.',
    },
    /** Rating bands of the review teams, from /class content (REVIEW_TEAMS). */
    teamBands: {
        Morphy: '0-800',
        Anderssen: '800-1300',
        Steinitz: '800-1300',
        Lasker: '1300-1600',
        Capablanca: '1600-2000',
        Alekhine: '2000+',
    } as Record<string, string>,
};

// --- Senseis: "In the corner" (ticket 06) ---

export type SenseiId = 'jesse' | 'friedel' | 'perelshteyn' | 'kostya' | 'tatev' | 'david';

/** Teachers this season (FACTS.md), GMs first. Nothing here says who leads which team. */
const SENSEI_LIST: { id: SenseiId; title: 'GM' | 'IM'; name: string }[] = [
    { id: 'jesse', title: 'GM', name: 'Jesse Kraai' },
    { id: 'friedel', title: 'GM', name: 'Josh Friedel' },
    { id: 'perelshteyn', title: 'GM', name: 'Eugene Perelshteyn' },
    { id: 'kostya', title: 'IM', name: 'Kostya Kavutskiy' },
    { id: 'tatev', title: 'IM', name: 'Tatev Abrahamyan' },
    { id: 'david', title: 'IM', name: 'David Pruess' },
];

export const SENSEIS_SECTION = {
    heading: 'In the corner',
    billing: ['Six senseis', 'Three GMs', 'Three IMs'],
    intro: 'The GMs and IMs who teach the workshops. Every review call is run by one of them.',
    /** Workshops come from the /class library (CLASS_COVERS), longest course first. */
    senseis: SENSEI_LIST.map((sensei) => {
        const fullName = `${sensei.title} ${sensei.name}`;
        return {
            ...sensei,
            fullName,
            alt: `${fullName}, printed in halftone`,
            workshops: CLASS_COVERS.filter((cover) => cover.teacher === fullName).map(
                (cover) => cover.name,
            ),
        };
    }),
};

/**
 * Sample review (ticket 07): the full sample sensei review behind the email gate.
 * Video, length and chapters from FACTS.md (landing-pages-2026-12-v2). The member's identity
 * (name, username, rating, face, opponent, event) stays off the page.
 */
export const SAMPLE_REVIEW = {
    youtubeId: 'p98XXb2d8i4',
    /** The iframe title: names the review, never the member. */
    title: 'Sample sensei review with GM Jesse Kraai',
    length: '54:49',
    kicker: 'Sample review',
    headline: ['Watch a full', 'sensei review'],
    sub: 'A real review call recording. GM Jesse Kraai goes through one member’s Najdorf, move by move, then looks at the clock.',
    billing: ['GM Jesse Kraai', 'The Najdorf', '54:49', 'Recorded review call'],
    sensei: 'GM Jesse Kraai',
    chaptersTitle: 'Chapters',
    chapters: [
        { at: '0:21', title: 'The Najdorf, move by move' },
        { at: '12:00', title: '...Nc6 or ...Nbd7' },
        { at: '15:52', title: 'The opponent’s 11.g4' },
        { at: '32:24', title: 'The trades on e3' },
        { at: '34:26', title: 'Where Black was doing great' },
        { at: '50:59', title: 'Where it went wrong' },
        { at: '51:31', title: 'The clock graph' },
    ],
    gate: {
        title: 'Enter your email and the review plays',
        body: 'Free, and you don’t need an account.',
        label: 'Your email',
        submit: 'Watch the review',
        invalid: 'Enter a valid email address.',
        privacy: 'See the privacy policy',
    },
};

// --- Testimonials, FAQ and final call to action (ticket 08) ---

export interface Testimonial {
    /** Display name as shown in the Discord thread "Live class testimonials". */
    name: string;
    /** What the member was talking about, and when they posted it. */
    context: string;
    /** Verbatim from strategy/landing-pages-2026-12-v2/FACTS.md. Cut only with "...". */
    quote: string;
    /** Kostya's OK. The section shows only when at least three are approved. */
    approved: boolean;
}

/** Fewer approved testimonials than this and the section is not shown at all. */
export const MIN_TESTIMONIALS = 3;

export const TESTIMONIALS_HEAD = {
    kicker: 'From the Dojo Discord',
    title: 'What members say',
};

export const TESTIMONIALS: Testimonial[] = [
    {
        name: 'Aaron Wilson (chesspadawan)',
        context: 'Sensei Review member, Jan 31, 2026',
        quote: 'The peer review combined with live review of the games by a sensei has shown me new ways to approach positions as well as new ideas. Having a group of fellow chess enthusiasts to collaborate on weekly for homework, puzzles, sparring, or training is very valuable.',
        approved: false,
    },
    {
        name: 'jerrylmacdonald',
        context: 'Dojo member, Feb 4, 2026',
        quote: 'The small group approach is a great balance. It allows everyone to get enough coach attention while creating camaraderie and accountability among your peers.',
        approved: false,
    },
    {
        name: 'LordBandit',
        context: 'On The Najdorf, a workshop with IM David Pruess, Jan 30, 2026',
        quote: 'The instructor presented the Najdorf in a way that felt approachable and genuinely enjoyable to learn.',
        approved: false,
    },
];

export const FAQ_HEAD = {
    kicker: 'Before you join',
    title: 'Questions',
};

export const FAQ: { question: string; answer: string }[] = [
    {
        question: 'Can I cancel?',
        answer: 'Yes. Cancel anytime from your profile, and you keep Sensei Review until the end of the period you paid for.',
    },
    {
        question: 'When are the review calls?',
        answer: 'Each review team has its own set times every week. The schedule on this page shows every team’s call in your time zone.',
    },
    {
        question: 'What if I miss a call?',
        answer: 'Every review call is recorded. You can watch it later, along with the calls of every other team.',
    },
    {
        question: 'How is my team chosen?',
        answer: 'Staff place you on the review team for your cohort, the rating band your training plan is built for. You don’t pick a team at checkout.',
    },
    {
        question: 'What if my rating changes?',
        answer: 'Teams follow Dojo cohorts. If your rating moves you into another cohort, ask staff about the team for that band.',
    },
    {
        question: 'Do I need to be strong?',
        answer: 'No. The teams start at 0-800 and go up to 2000+, and each one is a group of players near your level.',
    },
    {
        question: 'What does the sensei look at?',
        answer: 'Your games and your Dojo profile: training hours, tasks done and skipped, and the long games you played. The sensei picks up from your team’s peer review.',
    },
];

export const FINAL_CTA = {
    kicker: 'Last call',
    title: 'Bring your games to the review call.',
    sub: 'A GM or IM, a team at your level, and every call on record.',
};

// ---- Pricing and sticky offer bar (ticket 09) ----

/** Anchors the sticky bar watches. The final CTA section (ticket 08) carries FINAL_CTA_ELEMENT_ID. */
export const PRICING_ELEMENT_ID = 'pricing';
export const FINAL_CTA_ELEMENT_ID = 'final-cta';

/** Two bout cards: Sensei Review is the main event, Workshops the co-main. Core is not shown. */
export const PRICING = {
    eyebrow: 'The card',
    heading: 'Pick your bout',
    toggle: { label: 'Billing', month: 'Monthly', year: 'Yearly' },
    mainEvent: {
        offer: SENSEI_REVIEW,
        billing: 'Main event',
        pitch: 'A GM or IM reviews your games and your training, with your team in the room.',
        includes: [
            'A review team of players at your level',
            'The weekly review call, with a GM or IM',
            'Every team’s review calls, recorded',
            'All live workshops and the class library',
            'The training plan for your cohort',
        ],
    },
    coMain: {
        offer: WORKSHOPS,
        billing: 'Co-main',
        pitch: 'Ask GMs your questions live. They don’t review your games.',
        includes: [
            'All live workshops with GMs and IMs',
            'The recorded class library',
            'The training plan for your cohort',
        ],
        cta: 'Join Workshops',
        memberNote: 'Included in your plan.',
    },
    /** Shown instead of the button on the main event card to a Sensei Review member. */
    currentPlan: 'This is your plan.',
    footnote:
        'Prices in USD. Tax may be added at checkout. Plans renew until you cancel. Cancel anytime from your profile.',
};

export const STICKY_BAR = {
    label: 'Sensei Review offer',
    name: 'Sensei Review',
    cta: 'Join',
};
