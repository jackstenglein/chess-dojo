import { describe, expect, it } from 'vitest';
import { cohortScale, MIN_COHORT_RATING } from './cohorts';

describe('cohortScale', () => {
    const scale = cohortScale([]);

    it('never goes below the minimum, and rises with the Forger rating', () => {
        let last = 0;
        for (let forger = 0; forger <= 3000; forger += 25) {
            const rating = scale.rating(forger);
            expect(rating).toBeGreaterThanOrEqual(MIN_COHORT_RATING);
            expect(rating).toBeGreaterThanOrEqual(last);
            last = rating;
        }
    });

    it('puts a run above the easiest puzzles above the minimum', () => {
        expect(scale.rating(900)).toBeGreaterThan(MIN_COHORT_RATING);
    });
});
