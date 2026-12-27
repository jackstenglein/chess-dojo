import { Requirement } from '@/database/requirement';
import { ALL_COHORTS, User } from '@/database/user';
import { describe, expect, it } from 'vitest';
import { calculateTacticsRating } from './exam';

const SURVIVAL_ID = 'fa98ad32-219a-4ee9-ae02-2cda69efce06';

const user = {
    dojoCohort: '1800-1900',
    progress: { [SURVIVAL_ID]: { counts: { [ALL_COHORTS]: 40 } } },
    exams: {},
    ratingSystem: 'FIDE',
    ratings: { FIDE: { currentRating: 1831 } },
} as unknown as User;

function survivalRating(counts: Record<string, number>) {
    const requirement = { id: SURVIVAL_ID, counts, startCount: 0 } as unknown as Requirement;
    return calculateTacticsRating(user, [requirement]).components.find(
        (c) => c.name === 'PR Survival',
    )?.rating;
}

describe('calculateTacticsRating', () => {
    it('leaves out a task that no longer has target scores', () => {
        expect(survivalRating({})).toBe(-1);
    });

    it('rates progress against the task target scores', () => {
        expect(survivalRating({ '1700-1800': 30, '1800-1900': 50 })).toBe(1850);
    });

    it('gives the top rating when every target score is beaten', () => {
        expect(survivalRating({ '1700-1800': 20, '1800-1900': 30 })).toBe(1900);
    });
});
