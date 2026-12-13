import { dojoCohorts } from '../database/cohort';

/** Free-tier move budget per color (sum of move counts across that color’s owned repertoires). */
export const FREE_MOVE_CAP_PER_COLOR = 150;

/**
 * Minimum Lichess sample size for a move to count as a coverage gap.
 * Easy to tune in code.
 */
export const COVERAGE_MIN_GAMES = 50;

/**
 * Minimum Lichess move frequency (0–100) for a move to count as a coverage gap.
 * Easy to tune in code.
 */
export const COVERAGE_X_PERCENT = 5;

/**
 * Lichess opening-explorer rating brackets accepted by the public API.
 * @see https://lichess.org/api#tag/Opening-Explorer
 */
export const LICHESS_RATING_BRACKETS = [
    0, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2500,
] as const;

export type LichessRatingBracket = (typeof LICHESS_RATING_BRACKETS)[number];

/**
 * Max ply (half-moves) to walk for coverage gap detection, keyed by Dojo cohort.
 * Lower cohorts require less depth.
 */
export const COVERAGE_MAX_PLY_BY_COHORT: Readonly<Record<string, number>> = {
    '0-300': 6,
    '300-400': 6,
    '400-500': 8,
    '500-600': 8,
    '600-700': 10,
    '700-800': 10,
    '800-900': 12,
    '900-1000': 12,
    '1000-1100': 14,
    '1100-1200': 14,
    '1200-1300': 16,
    '1300-1400': 16,
    '1400-1500': 18,
    '1500-1600': 18,
    '1600-1700': 20,
    '1700-1800': 20,
    '1800-1900': 22,
    '1900-2000': 22,
    '2000-2100': 24,
    '2100-2200': 24,
    '2200-2300': 26,
    '2300-2400': 26,
    '2400+': 28,
};

/**
 * Lichess explorer rating bracket(s) for coverage, keyed by Dojo cohort.
 * Maps each cohort to the nearest Lichess bracket around that level.
 */
export const LICHESS_BRACKET_BY_COHORT: Readonly<Record<string, LichessRatingBracket[]>> = {
    '0-300': [0],
    '300-400': [0],
    '400-500': [0, 1000],
    '500-600': [0, 1000],
    '600-700': [1000],
    '700-800': [1000],
    '800-900': [1000, 1200],
    '900-1000': [1000, 1200],
    '1000-1100': [1200],
    '1100-1200': [1200],
    '1200-1300': [1200, 1400],
    '1300-1400': [1400],
    '1400-1500': [1400, 1600],
    '1500-1600': [1600],
    '1600-1700': [1600, 1800],
    '1700-1800': [1800],
    '1800-1900': [1800, 2000],
    '1900-2000': [2000],
    '2000-2100': [2000, 2200],
    '2100-2200': [2200],
    '2200-2300': [2200, 2500],
    '2300-2400': [2500],
    '2400+': [2500],
};

/** Fallback max ply when the cohort is unknown. */
export const DEFAULT_COVERAGE_MAX_PLY = 16;

/** Fallback Lichess brackets when the cohort is unknown. */
export const DEFAULT_LICHESS_BRACKETS: LichessRatingBracket[] = [1600];

/**
 * Returns the coverage max ply for the given Dojo cohort.
 */
export function coverageMaxPlyForCohort(cohort: string | undefined): number {
    if (!cohort) {
        return DEFAULT_COVERAGE_MAX_PLY;
    }
    return COVERAGE_MAX_PLY_BY_COHORT[cohort] ?? DEFAULT_COVERAGE_MAX_PLY;
}

/**
 * Returns the Lichess rating brackets for coverage at the given Dojo cohort.
 */
export function lichessBracketsForCohort(cohort: string | undefined): LichessRatingBracket[] {
    if (!cohort) {
        return DEFAULT_LICHESS_BRACKETS;
    }
    return LICHESS_BRACKET_BY_COHORT[cohort] ?? DEFAULT_LICHESS_BRACKETS;
}

/** Ensures every Dojo cohort has coverage config entries (dev-time sanity). */
export function assertCoverageConfigComplete(): void {
    for (const cohort of dojoCohorts) {
        if (COVERAGE_MAX_PLY_BY_COHORT[cohort] === undefined) {
            throw new Error(`Missing COVERAGE_MAX_PLY_BY_COHORT for ${cohort}`);
        }
        if (LICHESS_BRACKET_BY_COHORT[cohort] === undefined) {
            throw new Error(`Missing LICHESS_BRACKET_BY_COHORT for ${cohort}`);
        }
    }
}
