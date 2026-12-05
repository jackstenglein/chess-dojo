import { describe, expect, it } from 'vitest';
import { getTimeTicks } from './RatingHistoryChart';

function dates(start: string, end: string) {
    return getTimeTicks(new Date(start), new Date(end));
}

describe('getTimeTicks', () => {
    it('uses weekly Mondays for three months', () => {
        const { ticks } = dates('2026-09-03T12:00:00', '2026-12-02T12:00:00');
        expect(ticks.length).toBe(13);
        for (const tick of ticks) {
            expect(tick.getDay()).toBe(1);
        }
        expect(ticks[1].getTime() - ticks[0].getTime()).toBe(7 * 24 * 60 * 60 * 1000);
    });

    it('uses month starts for a year, with the year on the first and January', () => {
        const { ticks, format } = dates('2025-12-03T12:00:00', '2026-12-02T12:00:00');
        expect(ticks.map((t) => [t.getMonth(), t.getDate()])).toEqual(
            Array.from({ length: 12 }, (_, i) => [i, 1]),
        );
        expect(format(ticks[0])).toMatch(/2026/);
        expect(format(ticks[1])).not.toMatch(/\d/);
    });

    it('uses quarters for three years', () => {
        const { ticks, format } = dates('2023-12-03T12:00:00', '2026-12-02T12:00:00');
        expect(new Set(ticks.map((t) => t.getMonth()))).toEqual(new Set([0, 3, 6, 9]));
        expect(format(ticks[0])).toMatch(/2024/);
    });

    it('uses years for long histories, spaced so there are at most about ten', () => {
        const { ticks, format } = dates('1998-04-19T12:00:00', '2026-12-02T12:00:00');
        expect(ticks.length).toBeLessThanOrEqual(11);
        expect(ticks.every((t) => t.getMonth() === 0 && t.getDate() === 1)).toBe(true);
        expect(format(ticks[0])).toBe(`${ticks[0].getFullYear()}`);
    });
});
