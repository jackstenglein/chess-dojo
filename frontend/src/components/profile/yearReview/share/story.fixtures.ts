/**
 * Reviews for the story tests. Product code does not import this file.
 */
import { YearReviewCardSource } from './cardModel';
import { ratingOnly, strongYear } from './cardModel.fixtures';

function review(overrides: YearReviewCardSource): YearReviewCardSource {
    return {
        period: '2026',
        currentCohort: '1400-1500',
        displayName: 'Ada Lovelace',
        ...overrides,
    };
}

/** Time, points, and games. Nothing else. Three data slides. */
export const threeSlideYear: YearReviewCardSource = review({
    ratings: null,
    graduations: [],
    total: {
        dojoPoints: { total: { value: 12, percentile: 20 } },
        minutesSpent: { total: { value: 90, percentile: 20 } },
        games: { total: { value: 2, percentile: 10 } },
    },
});

/** Time and points only. Two data slides, so no Wrapped. */
export const twoSlideYear: YearReviewCardSource = review({
    ratings: null,
    graduations: null,
    total: {
        dojoPoints: { total: { value: 12, percentile: 80 } },
        minutesSpent: { total: { value: 90, percentile: 80 } },
        games: { total: { value: 0, percentile: 90 } },
    },
});

/** The full strong year, which has a slide for every rule. */
export const everySlideYear: YearReviewCardSource = {
    ...strongYear,
    period: '2026',
};

/** Welcome to the Dojo is the top area. The style slide is skipped. */
export const welcomeYear: YearReviewCardSource = review({
    ratings: null,
    graduations: [],
    total: {
        dojoPoints: { total: { value: 40, percentile: 10 } },
        minutesSpent: {
            total: { value: 20 * 60, percentile: 10 },
            byCategory: {
                'Welcome to the Dojo': 16 * 60,
                Tactics: 4 * 60,
            },
        },
        games: { total: { value: 1, percentile: 10 } },
    },
});

/** No category reaches 35%. */
export const allRounderYear: YearReviewCardSource = review({
    ratings: null,
    graduations: [],
    total: {
        dojoPoints: { total: { value: 40, percentile: 10 } },
        minutesSpent: {
            total: { value: 20 * 60, percentile: 10 },
            byCategory: {
                Tactics: 4 * 60,
                Endgame: 4 * 60,
                Opening: 4 * 60,
                'Games + Analysis': 4 * 60,
                'Middlegames + Strategy': 4 * 60,
            },
        },
        games: { total: { value: 1, percentile: 10 } },
    },
});

/** The public wire: null graduations, no breakdowns, zeros with percentiles above 50. */
export const wireYear: YearReviewCardSource = {
    ...ratingOnly,
    graduations: null,
};

export const tacticianAt35: YearReviewCardSource = review({
    total: {
        minutesSpent: {
            total: { value: 1000, percentile: 10 },
            byCategory: { Tactics: 350, Endgame: 100 },
        },
    },
});

export const tacticianJustUnder35: YearReviewCardSource = review({
    total: {
        minutesSpent: {
            total: { value: 1000, percentile: 10 },
            byCategory: { Tactics: 349, Endgame: 100 },
        },
    },
});
