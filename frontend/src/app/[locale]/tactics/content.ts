import { TACTICS_COUPON } from '@jackstenglein/chess-dojo-common/src/lead/tactics';
import { DOJO_WEEK, WeekTask } from '../class/content';
import { PLANS as RUSH_PLANS, RushPlan } from '../rush/content';
import { FaqItem } from '../rush/sections/Closing';
import { WeekCopy } from '../rush/sections/DojoWeek';
import { PlansCopy } from '../rush/sections/Plans';
import { Area, TestKind, TOTAL_PUZZLES } from './assessment/model';

export const TACTICS_PAGE_PATH = '/tactics';

export const COUPON = {
    code: TACTICS_COUPON.code,
    percentOff: TACTICS_COUPON.percentOff,
    terms: 'One-time discount on any ChessDojo membership.',
};

export const CHECKOUT_HINT = 'On the Stripe checkout page it goes under “Add promotion code”.';

export const AREA_LABELS: Record<Area, string> = {
    openings: 'Openings',
    themes: 'Tactical themes',
    mates: 'Checkmates',
    endgames: 'Endgames',
};

/** Each test's name, colour (its Tactics Forger tab's) and what it covers. */
/** Screenshots and the promo video, in /public/static/tactics. */
const MEDIA = '/static/tactics';

/** The Tactics Forger's steel gi logo. */
export const FORGER_LOGO = `${MEDIA}/forger-logo.png`;

export const TEST_LOOK: Record<
    TestKind,
    { label: string; color: string; description: string; start: string }
> = {
    openings: {
        label: 'Opening tactics',
        color: '#FF453A',
        start: 'Start opening test',
        description: 'Traps, early attacks, and punishing mistakes in popular openings.',
    },
    middlegames: {
        label: 'Middlegame tactics',
        color: '#0A84FF',
        start: 'Start middlegame test',
        description: 'Winning material, combinations, and mating patterns, all from real games.',
    },
    endgames: {
        label: 'Endgame tactics',
        color: '#BF5AF2',
        start: 'Start endgame test',
        description: 'Mating nets, promotions, and other tricks with few pieces left.',
    },
};

/** The rating all three tests give together: the average of the three. */
export const OVERALL_LABEL = 'Tactics';

/** Each test's length, as the boxes say it. */
export const TEST_LENGTH = `${TOTAL_PUZZLES} puzzles · speed counts, but accuracy counts more`;

export const HERO = {
    eyebrow: 'Dojo Tactics Forger',
    headline: 'Get your real tactics rating',
    sub: 'Take any one of three tests (Openings, Middlegames or Endgames) and get a free guide on tactical improvement, written by IM Kostya Kavutskiy. You’ll also see how you compare with others and which Dojo cohort you’d place in. Once you complete all three tests, you’ll see your estimated overall tactics rating.',
    /** The reward, with the guide's name set in bold between the two parts. */
    reward: {
        before: `Finish any test and get ${COUPON.percentOff}% off a ChessDojo membership, plus the `,
        guide: 'Dojo’s Guide to Tactics',
        after: '.',
    },
    microcopy: 'No account needed. Works on your phone.',
    start: 'Start test',
};

export const HOW_IT_WORKS = {
    heading: 'How the test works',
    description: `Three tests of ${TOTAL_PUZZLES} puzzles, one for each phase of the game. Each adapts as you go: solve one, especially quickly, and the next is harder; miss one and it eases off. Speed counts, but a miss costs more than a slow solve, so don’t guess.`,
    source: 'Every puzzle comes from the Tactics Forger’s Openings, Middlegames and Endgames tabs, built from real games in the Lichess puzzle database, and is rated on the same scale as your Forger ratings.',
};

export function provisionalLabel(sd: number): string {
    return `± ${Math.round(sd / 10) * 10}`;
}

export const FORGER_INTRO = {
    heading: 'What is the Tactics Forger?',
    body: 'The Tactics Forger is the ChessDojo’s tactics trainer. It turns puzzles from real games into ladders you climb one set at a time, with a separate rating for opening, middlegame and endgame tactics. It comes with every ChessDojo membership and works on your phone, tablet or computer.',
    facts: [
        {
            value: '130,000+',
            label: 'Puzzles',
            detail: 'All from real games, rated by millions of Lichess solves.',
        },
        {
            value: 'Openings',
            detail: 'Choose your openings, then solve tactics from real games played in them.',
        },
        {
            value: 'Middlegames',
            detail: '50 themes, from tactical patterns like forks and pins to checkmates.',
        },
        {
            value: 'Endgames',
            detail: '9 separate ladders, from pawn endings to queen endings.',
        },
    ] as { value: string; label?: string; detail: string }[],
    video: {
        src: `${MEDIA}/forger-promo.mp4`,
        poster: `${MEDIA}/forger-promo-poster.webp`,
        label: 'Tactics Forger in 37 seconds',
    },
};

export interface ForgerFeature {
    title: string;
    body: string;
    /** 1600 × 1000, for wide screens. */
    image: string;
    /** 600 × 800, the same screen on a phone. */
    phoneImage: string;
    alt: string;
}

export const FEATURES_HEADING = {
    heading: 'Everything in the Forger',
    description:
        'Built by the Dojo senseis for players who want their tactics to show up in their games.',
};

export const FEATURES: ForgerFeature[] = [
    {
        title: 'Three ratings, one dashboard',
        body: 'Openings, Middlegames and Endgames each get their own rating, so you can see which phase is costing you points. Ratings update once a week, so one bad session can’t sink them. Accuracy and performance show how you’re doing today.',
        image: `${MEDIA}/forger-dashboard.webp`,
        phoneImage: `${MEDIA}/forger-dashboard-phone.webp`,
        alt: 'The Forger dashboard with an overall rating and separate Openings, Middlegames and Endgames ratings',
    },
    {
        title: 'A ladder for every theme',
        body: 'Forks, pins, deflections, back-rank mates and 46 more themes, each a ladder from easy to hard in sets of 10. Solve 8 on the first try to clear a set and move up. Stars, XP and ranks from Jester to Wizard mark the climb.',
        image: `${MEDIA}/forger-middlegames.webp`,
        phoneImage: `${MEDIA}/forger-middlegames-phone.webp`,
        alt: 'The Middlegames page with the player’s rank, rating and next set',
    },
    {
        title: 'Tactics from your own openings',
        body: 'Pick what you play as White and your answers to 1.e4 and 1.d4. You get tactics from real games in those openings, from your side of the board: the traps and early shots you’ll actually meet.',
        image: `${MEDIA}/forger-openings.webp`,
        phoneImage: `${MEDIA}/forger-openings-phone.webp`,
        alt: 'The Openings page with a repertoire of 1.e4, 1...e5 and the Queen’s Gambit Declined',
    },
    {
        title: 'Stats that show your progress',
        body: 'Daily, weekly, monthly and yearly totals, your accuracy and ratings over time, and a log of every session with the themes you trained and your time per puzzle.',
        image: `${MEDIA}/forger-stats.webp`,
        phoneImage: `${MEDIA}/forger-stats-phone.webp`,
        alt: 'The Stats page with accuracy and rating charts',
    },
    {
        title: 'See where you stand',
        body: 'Compare puzzles solved, accuracy and ratings with every Dojoer, or just with your rating cohort. A weekly report sums up what changed.',
        image: `${MEDIA}/forger-leaderboard.webp`,
        phoneImage: `${MEDIA}/forger-leaderboard-phone.webp`,
        alt: 'The Leaderboard page with the player’s place in their cohort',
    },
];

export const EXTRAS = [
    {
        title: 'Review your misses',
        body: 'Every puzzle you miss comes back after 1 day, 3 days, 1 week and 1 month, until you solve it first try.',
    },
    {
        title: 'Custom sets',
        body: 'Choose a theme group and a rating range, and solve 10 puzzles from it, new ones only if you like.',
    },
    {
        title: 'Speed and the Thinking Bonus',
        body: 'See your time against the typical time for each puzzle, and earn a bonus for working out the line before you move.',
    },
    {
        title: 'Works offline',
        body: 'Download every puzzle to your device and train on a plane. Progress syncs to your Dojo account when you’re back online.',
    },
    {
        title: 'Part of your training plan',
        body: 'Time in the Forger counts toward the Tactics Forger task on your ChessDojo training plan.',
    },
    {
        title: 'Made for your phone',
        body: 'The same Forger on your phone, with a board that fills the screen and your progress synced everywhere.',
    },
];

export const PHONE_IMAGE = {
    src: `${MEDIA}/forger-phone.webp`,
    alt: 'The Forger dashboard on a phone',
};

export const HELPS = {
    heading: 'How it makes you a better player',
    description:
        'Tactics decide most games below master level. The Forger is built to make the patterns stick, so you see them over the board.',
    items: [
        {
            title: 'Patterns from real games',
            body: 'Every puzzle comes from a real game, so the patterns you learn are the ones that come up in your games, including in your own openings.',
        },
        {
            title: 'Always at your level',
            body: 'A short placement sets your ratings, and your ladders start just below them. Every set is a stretch, but never a wall.',
        },
        {
            title: 'Your weak spots, found',
            body: 'Separate ratings for each phase and a strengths view for every theme show where you lose points, so you know what to train next.',
        },
        {
            title: 'Calculate, don’t guess',
            body: 'Only first-try solves clear a set, and a miss comes back on a schedule. That rewards working out the line before you move, the habit that wins games.',
        },
        {
            title: 'A habit you keep',
            body: 'Streaks, XP, ranks, a weekly report and a leaderboard with your cohort make it easy to come back every day.',
        },
    ],
};

export const COMPARISON = {
    heading: 'Why not just a tactics course?',
    description:
        'A course gives everyone the same puzzles in the same order. The Forger trains you.',
    generic: 'A generic tactics course',
    forger: 'The Tactics Forger',
    rows: [
        {
            topic: 'Level',
            generic: 'The same puzzles for everyone',
            forger: 'Starts at your rating and moves with you',
        },
        {
            topic: 'Phases',
            generic: 'Mostly middlegame combinations',
            forger: 'Openings, middlegames and endgames, each with its own rating',
        },
        {
            topic: 'Openings',
            generic: 'Whatever openings the puzzles came from',
            forger: 'Tactics from the openings you play',
        },
        {
            topic: 'Mistakes',
            generic: 'Solve it once and move on',
            forger: 'Misses come back until you solve them first try',
        },
        {
            topic: 'Guessing',
            generic: 'Try again until it’s right',
            forger: 'Only first-try solves count, so you calculate first',
        },
        {
            topic: 'Progress',
            generic: 'A completion bar',
            forger: 'Weekly ratings, accuracy and your place among Dojoers',
        },
        {
            topic: 'When you finish',
            generic: 'The course ends',
            forger: 'Over 130,000 puzzles, so there’s always a next set',
        },
    ],
};

/** The Dojo program, the same sections as /rush with the Forger in Rush's place. */
const RUSH_TASK = DOJO_WEEK.flatMap((day) => day.tasks).find((task) =>
    task.title.includes('Dojo Rush'),
);

export const FORGER_TASK: WeekTask = {
    title: 'One Tactics Forger set, then your reviews',
    short: 'Tactics Forger',
    category: 'Tactics',
    color: RUSH_TASK?.color ?? '#7FD66B',
    description: 'Ten puzzles on your next theme, then the misses that came back today.',
};

export const PROGRAM_WEEK: WeekCopy = {
    heading: 'The Forger is one part of a full training plan',
    body: 'ChessDojo members get a plan for their rating, from 0 to 2400+, with daily tasks, a cohort of players at their level and, on the higher plans, live classes with GMs and IMs.',
    caption:
        'An example week. Team reviews come with the Sensei Review plan, and live workshops start with Workshops.',
    rushNote: 'The Tactics Forger sits here',
};

/** Rush's plans, with the Forger as the point every plan has. */
const PROGRAM_PLANS: RushPlan[] = RUSH_PLANS.map((plan) => ({
    ...plan,
    points: plan.points.map((point) =>
        point.startsWith('Dojo Rush')
            ? 'The Tactics Forger, with a ladder for every theme, opening and endgame'
            : point,
    ),
}));

export function programPlans(finished: boolean): PlansCopy {
    return {
        heading: 'The Tactics Forger comes with every plan',
        body: `Every plan includes the training plan for your rating and the full Tactics Forger. Live classes start with Workshops.${
            finished ? ` Use code ${COUPON.code} at checkout for ${COUPON.percentOff}% off.` : ''
        }`,
        plans: PROGRAM_PLANS,
        pagePath: TACTICS_PAGE_PATH,
        highlight: 'Tactics Forger',
    };
}

/** The member results section, in this page's words. */
export const RATING_MOVES_COPY = {
    heading: 'What happened when these members stuck with the plan',
    description:
        'Each of them followed the ChessDojo training plan for their rating: tactics most days, slow games they went back over, and a cohort of players at the same level to train with. Pick a name to see where their online rating was when they joined and where it is now.',
};

export const FAQ_HEADING = 'Questions about the test';

export const FAQ: FaqItem[] = [
    {
        question: 'Do I need an account?',
        answer: 'No. The test runs on this page, and your result stays in this browser.',
    },
    {
        question: 'How long does it take?',
        answer: `Each test is ${TOTAL_PUZZLES} puzzles. There is no time limit. Speed counts, but accuracy counts more, and you can take the tests in any order.`,
    },
    {
        question: 'How is my rating worked out?',
        answer: 'Each puzzle has a rating from millions of Lichess solves. Solving a harder puzzle, or solving quickly, counts for more, and a miss counts against you. The test adapts after every puzzle, so it soon finds your level.',
    },
    {
        question: 'Is it the same as a Tactics Forger rating?',
        answer: 'Each test is on the same scale as the Forger tab it comes from: Openings, Middlegames or Endgames. Your overall rating is the average of the three, like the Forger’s overall rating. The test gives a quick provisional rating; in the Forger it comes from every puzzle you solve.',
    },
    {
        question: 'What do I get at the end?',
        answer: `After each test: your provisional rating, how it compares with Dojoers, a code for ${COUPON.percentOff}% off a ChessDojo membership and, for your email, the full Guide to Tactics. Finish all three for your overall tactics rating.`,
    },
    {
        question: 'Does it work on a phone?',
        answer: 'Yes.',
    },
];
