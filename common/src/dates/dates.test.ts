import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { getTimeZonedDate } from './dates';

// The UTC+0 bug only shows on a machine that is not on UTC, and CI runs on UTC.
beforeAll(() => {
    vi.stubEnv('TZ', 'Europe/Rome');
});

afterAll(() => {
    vi.unstubAllEnvs();
});

/** The date and time that the local getters of date read, as YYYY-MM-DD HH:mm. */
function localTime(date: Date): string {
    const pad = (n: number) => `${n}`.padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

describe('getTimeZonedDate', () => {
    // 00:20 on Dec 8 in Rome, which is still Dec 7 in UTC.
    const instant = new Date('2026-12-07T23:20:00.000Z');

    it('reads the time in the given timezone', () => {
        expect(localTime(getTimeZonedDate(instant, 'Etc/GMT+5'))).toBe('2026-12-07 18:20');
        expect(localTime(getTimeZonedDate(instant, 'Etc/GMT-3'))).toBe('2026-12-08 02:20');
    });

    it('reads the UTC+0 setting as UTC', () => {
        expect(localTime(getTimeZonedDate(instant, 'Etc/GMT+0'))).toBe('2026-12-07 23:20');
    });

    it('converts a UTC+0 time back to UTC', () => {
        const time = new Date(2026, 11, 7, 23, 20);
        expect(getTimeZonedDate(time, 'Etc/GMT+0', 'forward').toISOString()).toBe(
            '2026-12-07T23:20:00.000Z',
        );
    });

    it('keeps the machine timezone without a known setting', () => {
        expect(localTime(getTimeZonedDate(instant))).toBe('2026-12-08 00:20');
        expect(localTime(getTimeZonedDate(instant, 'DEFAULT'))).toBe('2026-12-08 00:20');
    });
});
