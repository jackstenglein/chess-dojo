import { TACTICS_COUPON } from '@jackstenglein/chess-dojo-common/src/lead/tactics';
import { Area, PUZZLES_PER_AREA, TOTAL_PUZZLES } from './assessment/model';

export const TACTICS_PAGE_PATH = '/tactics';

export const COUPON = {
    code: TACTICS_COUPON.code,
    percentOff: TACTICS_COUPON.percentOff,
    terms: 'One-time discount on any ChessDojo membership.',
};

export const CHECKOUT_HINT = 'On the Stripe checkout page it goes under “Add promotion code”.';

export const AREA_LABELS: Record<Area, string> = {
    opening: 'Opening tactics',
    middlegame: 'Middlegame',
    endgame: 'Endgame',
};

export const AREA_DESCRIPTIONS: Record<Area, string> = {
    opening: 'Shots from real games before move 15: traps, early forks, punishing a loose piece.',
    middlegame: 'The heart of the game: forks, pins, sacrifices and attacks on the king.',
    endgame: 'Few pieces left: promotion races, mating nets and endgame tricks.',
};

export const HERO = {
    eyebrow: 'Dojo Tactics Forger',
    headline: 'What is your real tactics rating?',
    sub: `${TOTAL_PUZZLES} puzzles, about ten minutes. Get a provisional rating for opening tactics, the middlegame and the endgame, and see where you stand among Dojoers.`,
    reward: `Finish the test and get ${COUPON.percentOff}% off a ChessDojo membership, plus the Dojo’s Guide to Tactics.`,
    microcopy: 'No account needed. Works on your phone.',
    start: 'Start the test',
};

export const HOW_IT_WORKS = {
    heading: 'How the test works',
    description: `${PUZZLES_PER_AREA} puzzles in each of three areas, taken in turn. The test adapts as you go: solve one, especially quickly, and the next is harder; miss one and it eases off. Speed counts, but a miss costs more than a slow solve, so don’t guess.`,
    source: 'Every puzzle comes from the Tactics Forger, built from real games in the Lichess puzzle database, and is rated on the same scale as your Forger ratings.',
};

export function provisionalLabel(sd: number): string {
    return `± ${Math.round(sd / 10) * 10}`;
}

/** Screenshots and the promo video, in /public/static/tactics. */
const MEDIA = '/static/tactics';

export const FORGER_INTRO = {
    heading: 'What is the Tactics Forger?',
    body: 'The Tactics Forger is the ChessDojo’s tactics trainer. It turns puzzles from real games into ladders you climb one set at a time, with a separate rating for opening, middlegame and endgame tactics. It comes with every ChessDojo membership and works on your phone, tablet or computer.',
    facts: [
        { value: '130,000+', label: 'puzzles from real games' },
        { value: '50', label: 'tactical and checkmate themes' },
        { value: '18', label: 'openings, from your side of the board' },
        { value: '9', label: 'endgame ladders' },
    ],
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
        title: 'Keep training: one button',
        body: 'Not sure what to solve? Keep training picks your next 10 puzzles: mostly from your weaker areas, at your level, with puzzles you missed mixed back in. Clear a set this way and it counts on your ladder.',
        image: `${MEDIA}/forger-puzzle.webp`,
        phoneImage: `${MEDIA}/forger-puzzle-phone.webp`,
        alt: 'A puzzle on a large board during a Keep training run',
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
            body: 'Separate ratings for each phase and a strengths view for every theme show where you lose points. Keep training sends you there.',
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
