import { describe, expect, it } from 'vitest';
import { dojoRushScoreToRating } from './exam';

describe('dojoRushScoreToRating', () => {
    it('floors scores 0-3 at 0 and keeps cohorts below 2000 linear through score 23', () => {
        expect(dojoRushScoreToRating(0)).toBe(0);
        expect(dojoRushScoreToRating(3)).toBe(0);
        expect(dojoRushScoreToRating(4)).toBe(50);
        expect(dojoRushScoreToRating(7)).toBe(350);
        expect(dojoRushScoreToRating(8)).toBe(450);
        expect(dojoRushScoreToRating(22)).toBe(1850);
        expect(dojoRushScoreToRating(23)).toBe(1950);
    });

    it('tapers upper-end scores through 35 -> 2400 and 40 -> 2750', () => {
        expect(dojoRushScoreToRating(24)).toBe(1988);
        expect(dojoRushScoreToRating(27)).toBe(2100);
        expect(dojoRushScoreToRating(31)).toBe(2250);
        expect(dojoRushScoreToRating(35)).toBe(2400);
        expect(dojoRushScoreToRating(36)).toBe(2470);
        expect(dojoRushScoreToRating(40)).toBe(2750);
        expect(dojoRushScoreToRating(41)).toBe(2820);
    });
});
