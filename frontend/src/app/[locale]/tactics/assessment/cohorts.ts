import { dojoCohorts } from '@jackstenglein/chess-dojo-common/src/database/cohort';
import { TacticsForgerCohortRatings } from '@jackstenglein/chess-dojo-common/src/tacticsTrainer/api';
import { Area } from './model';

/**
 * The Lichess puzzle ratings at the top of each Dojo cohort, as the app's own puzzle
 * import uses them (scripts/lichess_puzzle_upload.py): a puzzle rated 1250 on Lichess
 * is a 300 on the Dojo scale, the top of the 0-300 cohort. Keep the two in step.
 */
const LICHESS_BOUNDARIES = [
    1250, 1310, 1370, 1435, 1500, 1550, 1600, 1665, 1730, 1795, 1850, 1910, 1970, 2030, 2090, 2150,
    2225, 2310, 2370, 2410, 2440, 2470,
];

/** The Dojo cohort whose puzzles are at this Lichess puzzle rating. */
export function cohortForPuzzleRating(rating: number): string {
    const index = LICHESS_BOUNDARIES.findIndex((boundary) => rating < boundary);
    return index === -1 ? dojoCohorts[dojoCohorts.length - 1] : dojoCohorts[index];
}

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
    /** The average of the medians the cohort has, compared with the visitor's overall. */
    overall: number | null;
}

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
            overall: known.length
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
