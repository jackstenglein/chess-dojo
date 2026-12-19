import { describe, expect, it } from 'vitest';
import {
    drillGradeIsCorrect,
    drillXpForGrade,
    formatPositionClock,
    formatRunClock,
    formatSessionMinutes,
} from './drillXp';

describe('drillXpForGrade', () => {
    it('awards 10 for first-try correct', () => {
        expect(drillXpForGrade({ revealed: false, attempts: 1 })).toBe(10);
    });

    it('awards 3 after a miss', () => {
        expect(drillXpForGrade({ revealed: false, attempts: 2 })).toBe(3);
    });

    it('awards 0 when revealed', () => {
        expect(drillXpForGrade({ revealed: true, attempts: 1 })).toBe(0);
    });
});

describe('drillGradeIsCorrect', () => {
    it('counts non-revealed rating ≥3 as correct', () => {
        expect(drillGradeIsCorrect({ revealed: false, rating: 3 })).toBe(true);
        expect(drillGradeIsCorrect({ revealed: false, rating: 4 })).toBe(true);
        expect(drillGradeIsCorrect({ revealed: true, rating: 1 })).toBe(false);
        expect(drillGradeIsCorrect({ revealed: false, rating: 1 })).toBe(false);
    });
});

describe('clock formatters', () => {
    it('formats run and position clocks', () => {
        expect(formatRunClock(48_000)).toBe('0:48');
        expect(formatRunClock(125_000)).toBe('2:05');
        expect(formatPositionClock(16_500)).toBe('0:16');
        expect(formatPositionClock(65_000)).toBe('1:05');
        expect(formatSessionMinutes(45_000)).toBe('0 min');
        expect(formatSessionMinutes(125_000)).toBe('2 min');
    });
});
