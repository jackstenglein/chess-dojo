import { describe, expect, it } from 'vitest';
import {
    earlierYears,
    inSeason,
    isPostmortemNotReady,
    latestExistingYear,
    postmortemRedirectYear,
    recapYear,
} from './recapYear';

const day = (year: number, month: number, date: number) => new Date(year, month - 1, date);

describe('recapYear', () => {
    it('is the current year in December and the previous year from January to November', () => {
        expect(recapYear(day(2026, 12, 5))).toBe(2026);
        expect(recapYear(day(2026, 12, 1))).toBe(2026);
        expect(recapYear(day(2026, 12, 31))).toBe(2026);
        expect(recapYear(day(2027, 1, 1))).toBe(2026);
        expect(recapYear(day(2027, 1, 20))).toBe(2026);
        expect(recapYear(day(2027, 1, 31))).toBe(2026);
        expect(recapYear(day(2027, 2, 1))).toBe(2026);
        expect(recapYear(day(2026, 11, 30))).toBe(2025);
        expect(recapYear(day(2027, 11, 30))).toBe(2026);
        expect(recapYear(day(2027, 12, 1))).toBe(2027);
    });

    it('stays on the previous year through a leap day', () => {
        expect(recapYear(day(2024, 2, 29))).toBe(2023);
        expect(recapYear(day(2028, 2, 29))).toBe(2027);
    });
});

describe('inSeason', () => {
    it('is true from December 1 through January 31 and false on either side', () => {
        expect(inSeason(day(2026, 11, 30))).toBe(false);
        expect(inSeason(day(2026, 12, 1))).toBe(true);
        expect(inSeason(day(2026, 12, 31))).toBe(true);
        expect(inSeason(day(2027, 1, 1))).toBe(true);
        expect(inSeason(day(2027, 1, 31))).toBe(true);
        expect(inSeason(day(2027, 2, 1))).toBe(false);
        expect(inSeason(day(2024, 2, 29))).toBe(false);
        expect(inSeason(day(2028, 2, 29))).toBe(false);
    });
});

describe('isPostmortemNotReady', () => {
    const missing = { isAxiosError: true, response: { status: 404 } };
    const december = day(2026, 12, 5);

    it('is a 404 for the recap year or later', () => {
        expect(isPostmortemNotReady('2026', missing, december)).toBe(true);
        expect(isPostmortemNotReady('2027', missing, december)).toBe(true);
        expect(isPostmortemNotReady('2025', missing, december)).toBe(false);
        expect(isPostmortemNotReady('2026', missing, day(2026, 11, 30))).toBe(true);
        expect(isPostmortemNotReady('2025', missing, day(2026, 11, 30))).toBe(true);
        expect(isPostmortemNotReady('2024', missing, day(2026, 11, 30))).toBe(false);
    });

    it('rejects a non-404, a bad year, and a plain error', () => {
        expect(
            isPostmortemNotReady(
                '2026',
                { isAxiosError: true, response: { status: 500 } },
                december,
            ),
        ).toBe(false);
        expect(isPostmortemNotReady('2026', new Error('missing'), december)).toBe(false);
        expect(isPostmortemNotReady('2026a', missing, december)).toBe(false);
        expect(isPostmortemNotReady('nope', missing, december)).toBe(false);
    });
});

describe('postmortem redirect year', () => {
    const now = day(2026, 12, 5);

    it('uses the recap year when it answers and the year before when it does not', () => {
        expect(postmortemRedirectYear(now, true)).toBe(2026);
        expect(postmortemRedirectYear(now, false)).toBe(2025);
        expect(postmortemRedirectYear(day(2027, 1, 20), false)).toBe(2025);
        expect(postmortemRedirectYear(day(2026, 11, 30), true)).toBe(2025);
    });
});

describe('latest existing year', () => {
    it('walks backward and stops at the first year that exists', async () => {
        const seen: number[] = [];
        const found = await latestExistingYear(2027, (year) => {
            seen.push(year);
            return Promise.resolve(year === 2025);
        });
        expect(found).toBe(2025);
        expect(seen).toEqual([2026, 2025]);
    });

    it('returns null when none of the earlier years exist', async () => {
        expect(await latestExistingYear(2026, () => Promise.resolve(false))).toBeNull();
        expect(earlierYears(2026)).toHaveLength(8);
        expect(earlierYears(Number.NaN)).toEqual([]);
    });

    it('stops when the caller cancels', async () => {
        let cancelled = false;
        const found = await latestExistingYear(
            2026,
            () => {
                cancelled = true;
                return Promise.resolve(false);
            },
            () => cancelled,
        );
        expect(found).toBeNull();
    });
});
