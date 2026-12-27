import { dojoCohorts } from '@jackstenglein/chess-dojo-common/src/database/cohort';
import { TacticsForgerCohortRatings } from '@jackstenglein/chess-dojo-common/src/tacticsTrainer/api';
import { MAX_REPORTED_RATING, MIN_REPORTED_RATING, TestKind, TESTS } from './model';

/** The Forger tab whose cohort medians a test is compared with. */
export type CohortTab = 'openings' | 'tactics' | 'endgames';
export const TEST_TAB: Record<TestKind, CohortTab> = {
    openings: 'openings',
    middlegames: 'tactics',
    endgames: 'endgames',
};

export interface CohortRow {
    cohort: string;
    /** Rated Forger players in the cohort; 0 when too few to report. */
    players: number;
    /**
     * The cohort's typical Forger rating in the tab, compared with the visitor's
     * rating in that test: a point on the smoothed curve (see `cohortRows`).
     * Null only in rows built by hand.
     */
    overall: number | null;
}

/**
 * The top cohort's rating on the curve: the best the test can give, so a perfect run
 * places a visitor in the top cohort.
 */
export const TOP_COHORT_RATING = MAX_REPORTED_RATING;
/** Rating points per cohort point, used when the medians are too few to fit one. */
const DEFAULT_SLOPE = 0.56;
/** The fitted slope is kept in this range, so a few odd medians cannot flatten it. */
const MIN_SLOPE = 0.3;
const MAX_SLOPE = 1;

/** A cohort's lower bound: 0 for '0-300', 2400 for '2400+'. */
function cohortStart(cohort: string): number {
    return Number(/\d+/.exec(cohort)?.[0] ?? 0);
}

/**
 * Turns the cohort medians into one row per Dojo cohort, in cohort order, each with a
 * rating on a straight line through the medians. The few rated players per cohort
 * make the raw medians jump around (a higher cohort can sit below a lower one); the
 * line always rises. It is pinned at TOP_COHORT_RATING for the top cohort, and its
 * slope is the least-squares fit to the medians, weighted by players. No rows when
 * no cohort has a median.
 */
export function cohortRows(
    cohorts: TacticsForgerCohortRatings[],
    tab: CohortTab = 'tactics',
): CohortRow[] {
    const points = cohorts.flatMap(({ cohort, players, median }) => {
        const y = median[tab];
        return typeof y === 'number'
            ? [{ x: cohortStart(cohort), y, w: Math.max(1, players) }]
            : [];
    });
    if (points.length === 0) {
        return [];
    }
    const top = cohortStart(dojoCohorts[dojoCohorts.length - 1]);
    let num = 0;
    let den = 0;
    for (const { x, y, w } of points) {
        num += w * (x - top) * (y - TOP_COHORT_RATING);
        den += w * (x - top) ** 2;
    }
    const fitted = points.length >= 2 && den > 0 ? num / den : DEFAULT_SLOPE;
    const slope = Math.min(MAX_SLOPE, Math.max(MIN_SLOPE, fitted));
    const players = new Map(cohorts.map((c) => [c.cohort, c.players]));
    return dojoCohorts.map((cohort) => ({
        cohort,
        players: players.get(cohort) ?? 0,
        overall: Math.round(TOP_COHORT_RATING + slope * (cohortStart(cohort) - top)),
    }));
}

/**
 * One row per Dojo cohort for the overall rating, the average of the three tests: the
 * average of the three tabs' lines (each tab without medians is left out).
 */
export function overallCohortRows(cohorts: TacticsForgerCohortRatings[]): CohortRow[] {
    const tabs = TESTS.map((test) => cohortRows(cohorts, TEST_TAB[test])).filter(
        (rows) => rows.length > 0,
    );
    if (tabs.length === 0) {
        return [];
    }
    return tabs[0].map((row, index) => ({
        ...row,
        overall: Math.round(
            tabs.reduce((sum, rows) => sum + (rows[index].overall ?? 0), 0) / tabs.length,
        ),
    }));
}

/**
 * The cohort whose rating is closest to the given rating,
 * or undefined when there are no rows.
 */
export function closestCohort(rows: CohortRow[], rating: number): CohortRow | undefined {
    let best: { row: CohortRow; distance: number } | undefined;
    for (const row of rows) {
        if (row.overall === null) {
            continue;
        }
        const distance = Math.abs(row.overall - rating);
        if (!best || distance < best.distance) {
            best = { row, distance };
        }
    }
    return best?.row;
}

/** Where a rating falls among the cohorts' ratings. */
export interface CohortPlacement {
    /** The cohort with the highest rating at or below the rating. */
    below?: CohortRow;
    /** The cohort with the lowest rating above the rating. */
    above?: CohortRow;
}

/**
 * The cohorts whose ratings the rating falls between. Only one side is set when the
 * rating is above or below every cohort, and neither when there are no rows.
 */
export function placeAmongCohorts(rows: CohortRow[], rating: number): CohortPlacement {
    const placement: CohortPlacement = {};
    for (const row of rows) {
        if (row.overall === null) {
            continue;
        }
        if (row.overall <= rating) {
            if (!placement.below || row.overall > (placement.below.overall ?? 0)) {
                placement.below = row;
            }
        } else if (!placement.above || row.overall < (placement.above.overall ?? 0)) {
            placement.above = row;
        }
    }
    return placement;
}

/** A rating that matches a cohort's typical Forger rating reads as mid-cohort. */
const MID_COHORT = 50;
/** The lowest rating shown. */
export const MIN_COHORT_RATING = 100;
/**
 * Below this cohort rating the straight line runs out of members to fit, so the
 * scale tapers instead: Forger ratings from LOWEST_PUZZLE_RATING up to this point
 * spread evenly from MIN_COHORT_RATING up to it. Without the taper a weak run fell
 * far below zero.
 */
const TAPER_FROM = 400;
/** The lowest Forger-scale estimate the model gives. */
const LOWEST_PUZZLE_RATING = MIN_REPORTED_RATING;
/** Each solved puzzle lifts the floor by this much, so solving some is never the minimum. */
export const POINTS_PER_SOLVE = 25;

/**
 * Puts Forger-scale ratings on the Dojo cohort scale, so the rating a visitor sees
 * is the cohort they would be in: a rating on the cohort line for 1700-1800 reads as
 * 1750. It inverts the rows' straight line (see `cohortRows`), or the default line
 * when there are no rows yet.
 */
export function cohortScale(rows?: CohortRow[]) {
    const rated = (rows ?? []).filter((row) => row.overall !== null);
    const first = rated[0];
    const last = rated[rated.length - 1];
    const fitted =
        first && last && cohortStart(last.cohort) > cohortStart(first.cohort)
            ? ((last.overall ?? 0) - (first.overall ?? 0)) /
              (cohortStart(last.cohort) - cohortStart(first.cohort))
            : 0;
    const slope = fitted > 0 ? fitted : DEFAULT_SLOPE;
    const top = cohortStart(dojoCohorts[dojoCohorts.length - 1]);
    const topRating = last?.overall ?? TOP_COHORT_RATING;
    const topStart = last ? cohortStart(last.cohort) : top;
    const linear = (rating: number) => topStart + (rating - topRating) / slope + MID_COHORT;
    /** The Forger rating where the line reaches TAPER_FROM. */
    const taperAt = topRating + (TAPER_FROM - MID_COHORT - topStart) * slope;
    return {
        rating: (rating: number) => {
            if (rating >= taperAt) {
                return Math.round(linear(rating));
            }
            const share = Math.max(
                0,
                (rating - LOWEST_PUZZLE_RATING) / Math.max(1, taperAt - LOWEST_PUZZLE_RATING),
            );
            return Math.round(MIN_COHORT_RATING + share * (TAPER_FROM - MIN_COHORT_RATING));
        },
        sd: (sd: number) => Math.round(sd / slope),
    };
}

/** The rows with each cohort's rating on the cohort scale: the middle of the cohort. */
export function rowsOnCohortScale(rows: CohortRow[]): CohortRow[] {
    return rows.map((row) => ({
        ...row,
        overall: row.overall === null ? null : cohortStart(row.cohort) + MID_COHORT,
    }));
}

/** Loads the public cohort ratings. Resolves to an empty list when they cannot be had. */
export async function loadCohortRatings(): Promise<TacticsForgerCohortRatings[]> {
    try {
        const { axiosService } = await import('@/api/axiosService');
        const response = await axiosService.get<{ cohorts: TacticsForgerCohortRatings[] }>(
            '/public/tactics-trainer/cohort-ratings',
            { functionName: 'getTacticsForgerCohortRatings' },
        );
        return response.data.cohorts ?? [];
    } catch {
        return [];
    }
}
