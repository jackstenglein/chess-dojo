/**
 * Fixture reviews for tests and the card proof script.
 * Product code must not import this file.
 */
import { YearReviewCardSource } from './cardModel';

const CHESSCOM = 'CHESSCOM';

function base(overrides: YearReviewCardSource): YearReviewCardSource {
    return {
        period: '2025',
        currentCohort: '1400-1500',
        displayName: 'Ada Lovelace',
        userJoinedAt: '2024-01-01T00:00:00Z',
        username: 'ada',
        ...overrides,
    } as YearReviewCardSource;
}

/** Rating up, two graduations, about 140 hours. */
export const strongYear: YearReviewCardSource = base({
    ratings: {
        [CHESSCOM]: {
            isPreferred: true,
            startRating: 1500,
            currentRating: { value: 1680 },
            ratingChange: 180,
        },
        LICHESS: {
            isPreferred: false,
            startRating: 1400,
            currentRating: { value: 1900 },
            ratingChange: 500,
        },
    },
    graduations: ['1400-1500', '1500-1600'],
    total: {
        dojoPoints: { total: { value: 842.44, percentile: 91.8 } },
        minutesSpent: {
            total: { value: 140 * 60, percentile: 73.2 },
            byPeriod: {
                '01': 400,
                '02': 500,
                '03': 600,
                '04': 700,
                '05': 800,
                '06': 200,
                '07': 300,
                '08': 900,
                '09': 1000,
                '10': 400,
                '11': 600,
                '12': 2000,
            },
            byCategory: {
                Tactics: 4200,
                Endgame: 1680,
                Opening: 840,
                'Games + Analysis': 840,
                'Middlegames + Strategy': 420,
                'Welcome to the Dojo': 420,
            },
            byTask: {
                'Puzzle Storm': 2000,
                'Endgame Trainer': 1500,
                'Annotated Games': 900,
                'Short Drills': 100,
            },
        },
        games: {
            total: { value: 86, percentile: 40 },
            win: { value: 40 },
            draw: { value: 16 },
            loss: { value: 30 },
            analysis: { value: 22 },
        },
    },
});

/** The preferred rating fell. The card may show the current rating, never the loss. */
export const ratingDown: YearReviewCardSource = base({
    displayName: 'Grace Hopper',
    ratings: {
        [CHESSCOM]: {
            isPreferred: true,
            startRating: 1800,
            currentRating: { value: 1650 },
            ratingChange: -150,
        },
    },
    graduations: [],
    total: {
        dojoPoints: { total: { value: 200, percentile: 40 } },
        minutesSpent: { total: { value: 6000, percentile: 81.1 } },
        games: { total: { value: 10, percentile: 20 } },
    },
});

/** No ratings object at all. */
export const noRatings: YearReviewCardSource = base({
    displayName: 'No Ratings',
    ratings: null,
    graduations: ['1200-1300', '1300-1400'],
    total: {
        dojoPoints: { total: { value: 100.2, percentile: 49.9 } },
        minutesSpent: { total: { value: 4000, percentile: 80.4 } },
        games: { total: { value: 5, percentile: 10 } },
    },
});

/** startRating stays 0 when the member has no history. The change is the whole rating. */
export const noRatingHistory: YearReviewCardSource = base({
    displayName: 'New Rating',
    ratings: {
        [CHESSCOM]: {
            isPreferred: true,
            startRating: 0,
            currentRating: { value: 1720 },
            ratingChange: 1720,
        },
    },
    graduations: null,
    total: {
        dojoPoints: { total: { value: 50, percentile: 10 } },
        minutesSpent: { total: { value: 5000, percentile: 60.9 } },
        games: { total: { value: 3, percentile: 5 } },
    },
});

/** A first month with almost nothing logged. */
export const thinYear: YearReviewCardSource = base({
    displayName: 'Pat',
    currentCohort: '800-900',
    ratings: {
        [CHESSCOM]: {
            isPreferred: true,
            startRating: 900,
            currentRating: { value: 900 },
            ratingChange: 0,
        },
    },
    graduations: [],
    total: {
        dojoPoints: { total: { value: 0, percentile: 80 } },
        minutesSpent: { total: { value: 40, percentile: 70 } },
        games: { total: { value: 0, percentile: 90 } },
    },
});

/** Only a rating gain. The public dev profile for 2025 is this shape. */
export const ratingOnly: YearReviewCardSource = base({
    displayName: 'test',
    currentCohort: '1300-1400',
    ratings: {
        [CHESSCOM]: {
            isPreferred: true,
            startRating: 1603,
            currentRating: { value: 1720 },
            ratingChange: 117,
        },
    },
    graduations: null,
    total: {
        dojoPoints: { total: { value: 0, percentile: 54.545456 } },
        minutesSpent: { total: { value: 0, percentile: 54.545456 } },
        games: { total: { value: 0, percentile: 45.454548 } },
    },
});

const LONG_NAME = 'Dame Bartholomew Constantine Worthington';

/** Large figures and a 40-character name. */
export const largeYear: YearReviewCardSource = base({
    displayName: LONG_NAME,
    ratings: {
        [CHESSCOM]: {
            isPreferred: true,
            startRating: 1000,
            currentRating: { value: 1234567.5 },
            ratingChange: 1234567.5,
        },
    },
    graduations: ['a', 'b', 'c'],
    total: {
        dojoPoints: { total: { value: 1000.26, percentile: 99.2 } },
        minutesSpent: { total: { value: 999999, percentile: 99.9 } },
        games: { total: { value: 1234567, percentile: 99 } },
    },
});

/** A Japanese name. The card faces are Latin subsets, so this has to use the fallback. */
export const cjkYear: YearReviewCardSource = base({
    displayName: '桜井道子',
    currentCohort: '1500-1600',
    ratings: {
        [CHESSCOM]: {
            isPreferred: true,
            startRating: 1510,
            currentRating: { value: 1644 },
            ratingChange: 134,
        },
    },
    graduations: ['1500-1600'],
    total: {
        dojoPoints: { total: { value: 410, percentile: 84 } },
        minutesSpent: { total: { value: 8100, percentile: 76 } },
        games: { total: { value: 31, percentile: 60 } },
    },
});

/** A name outside the Latin subset of the card fonts. */
export const cyrillicYear: YearReviewCardSource = base({
    displayName: 'Александра Иванова',
    currentCohort: '1600-1700',
    ratings: {
        [CHESSCOM]: {
            isPreferred: true,
            startRating: 1600,
            currentRating: { value: 1710 },
            ratingChange: 110,
        },
    },
    graduations: ['1600-1700'],
    total: {
        dojoPoints: { total: { value: 320, percentile: 88 } },
        minutesSpent: { total: { value: 7200, percentile: 70 } },
        games: { total: { value: 24, percentile: 55 } },
    },
});

/** The dev wire: null graduations, no period breakdowns, zeros with a high percentile. */
export const devWireYear: YearReviewCardSource = {
    username: 'google_111981832898340390525',
    period: '2025',
    currentCohort: '1300-1400',
    displayName: 'test',
    userJoinedAt: '2024-09-02T13:54:28Z',
    ratings: {
        [CHESSCOM]: {
            isPreferred: true,
            startRating: 1603,
            currentRating: { value: 1720 },
            ratingChange: 117,
            history: [{ date: '2025-07-21T00:00:07Z', rating: 1720 }],
        },
    },
    graduations: null,
    total: {
        dojoPoints: { total: { value: 0, percentile: 54.545456, cohortPercentile: 100 } },
        minutesSpent: { total: { value: 0, percentile: 54.545456, cohortPercentile: 100 } },
        games: {
            total: { value: 0, percentile: 45.454548, cohortPercentile: 0 },
            published: { value: 0, percentile: 0 },
        },
    },
} as YearReviewCardSource;

export const cardFixtures: { name: string; review: YearReviewCardSource }[] = [
    { name: 'strong', review: strongYear },
    { name: 'rating-down', review: ratingDown },
    { name: 'no-ratings', review: noRatings },
    { name: 'no-history', review: noRatingHistory },
    { name: 'large', review: largeYear },
    { name: 'cyrillic', review: cyrillicYear },
    { name: 'cjk', review: cjkYear },
];

export function assertLongName(): string {
    if (LONG_NAME.length !== 40) {
        throw new Error(`expected a 40-character name, got ${LONG_NAME.length}`);
    }
    return LONG_NAME;
}
