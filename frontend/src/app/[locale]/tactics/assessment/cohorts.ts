import { TacticsForgerCohortRatings } from '@jackstenglein/chess-dojo-common/src/tacticsTrainer/api';
import { Area } from './model';

/** The Tactics Forger tab each test area is compared with. */
export const AREA_TABS: Record<Area, keyof TacticsForgerCohortRatings['median']> = {
    opening: 'openings',
    middlegame: 'tactics',
    endgame: 'endgames',
};

export interface CohortRow {
    cohort: string;
    players: number;
    /** The cohort's median Forger rating for each area, or null without enough players. */
    medians: Record<Area, number | null>;
    /**
     * The average of the cohort's medians, compared with the visitor's overall, or null
     * when it has fewer than MIN_AREAS_FOR_OVERALL: one area alone says little.
     */
    overall: number | null;
}

/** A cohort is compared with the visitor's overall only with medians in this many areas. */
export const MIN_AREAS_FOR_OVERALL = 2;

/** Turns the cohort ratings into rows by area, in cohort order. */
export function cohortRows(cohorts: TacticsForgerCohortRatings[]): CohortRow[] {
    return cohorts.map(({ cohort, players, median }) => {
        const medians = {
            opening: median[AREA_TABS.opening],
            middlegame: median[AREA_TABS.middlegame],
            endgame: median[AREA_TABS.endgame],
        };
        const known = Object.values(medians).filter((value): value is number => value !== null);
        return {
            cohort,
            players,
            medians,
            overall:
                known.length >= MIN_AREAS_FOR_OVERALL
                    ? Math.round(known.reduce((sum, value) => sum + value, 0) / known.length)
                    : null,
        };
    });
}

/**
 * The cohort of Dojoers whose median Forger rating is closest to the given rating,
 * or undefined when no cohort has one.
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

/** Where a rating falls among the cohorts' overall medians. */
export interface CohortPlacement {
    /** The cohort with the highest median at or below the rating. */
    below?: CohortRow;
    /** The cohort with the lowest median above the rating. */
    above?: CohortRow;
}

/**
 * The cohorts whose medians the rating falls between. Only one side is set when the
 * rating is above or below every cohort, and neither when no cohort has a median.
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
