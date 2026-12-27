import { describe, expect, it } from 'vitest';
import { hasBadgePng, showGeneratedBadge, showLoudEntry } from './entryVisibility';

const day = (year: number, month: number, date: number) => new Date(year, month - 1, date);

describe('wrapped entry points', () => {
    it('shows the header and the banner only in season when the year is ready', () => {
        expect(showLoudEntry('ready', day(2026, 12, 1))).toBe(true);
        expect(showLoudEntry('ready', day(2027, 1, 31))).toBe(true);
        expect(showLoudEntry('ready', day(2026, 11, 30))).toBe(false);
        expect(showLoudEntry('ready', day(2027, 2, 1))).toBe(false);
        expect(showLoudEntry('none', day(2026, 12, 5))).toBe(false);
        expect(showLoudEntry('pending', day(2026, 12, 5))).toBe(false);
    });

    it('shows the generated badge all year when that year has no image', () => {
        expect(hasBadgePng(2023)).toBe(true);
        expect(hasBadgePng(2024)).toBe(true);
        expect(hasBadgePng(2025)).toBe(true);
        expect(hasBadgePng(2026)).toBe(false);
        expect(showGeneratedBadge('ready', 2026)).toBe(true);
        expect(showGeneratedBadge('ready', 2025)).toBe(false);
        expect(showGeneratedBadge('none', 2026)).toBe(false);
        expect(showGeneratedBadge('pending', 2026)).toBe(false);
        expect(showGeneratedBadge('ready', 2027)).toBe(true);
    });
});
