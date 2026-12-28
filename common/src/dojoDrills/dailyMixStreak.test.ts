import { describe, expect, it } from 'vitest';
import { answerDailyMixSchema, isTimezone } from './dailyMix';
import {
    DailyMixCompletion,
    dailyMixStreak,
    dailyMixStreakDays,
    dateInTimezone,
    isOnTime,
    openStreakDays,
    streakDueDay,
    streakWeekDay,
} from './dailyMixStreak';

const NEW_YORK = 'America/New_York';
const TOKYO = 'Asia/Tokyo';

/** A set of a day, finished at a moment. New York is 5 hours behind UTC in winter. */
const done = (date: string, finishedAt: string, timezone: string | undefined = NEW_YORK) =>
    ({ date, finishedAt, timezone }) satisfies DailyMixCompletion;

/** Finished at noon in New York on the day itself. */
const onDay = (date: string) => done(date, `${date}T17:00:00Z`);

/** The streak on a day, after finishing the given sets. */
const streakOn = (today: string, ...sets: DailyMixCompletion[]) =>
    dailyMixStreak(dailyMixStreakDays(sets), today);

const LAUNCH = [
    '2026-12-27',
    '2026-12-28',
    '2026-12-29',
    '2026-12-30',
    '2026-12-31',
    '2027-01-01',
    '2027-01-02',
];

describe('launch exception', () => {
    it('counts December 27 to January 2 until the end of January 2, in any order', () => {
        const onTheirDays = LAUNCH.map(onDay);
        const allOnTheLast = LAUNCH.map((date, i) => done(date, `2027-01-02T1${i}:00:00Z`));
        const backwards = LAUNCH.map((date, i) => done(date, `2027-01-02T1${9 - i}:00:00Z`));
        for (const sets of [onTheirDays, allOnTheLast, backwards]) {
            expect(streakOn('2027-01-02', ...sets)).toEqual({ current: 7, longest: 7 });
            expect(streakOn('2027-01-03', ...sets)).toEqual({ current: 7, longest: 7 });
            expect(streakOn('2027-01-03', ...sets, onDay('2027-01-03')).current).toBe(8);
            expect(streakOn('2027-01-04', ...sets).current).toBe(0);
        }
    });

    it('ends at midnight for the player', () => {
        for (const date of LAUNCH) {
            expect(isOnTime(done(date, '2027-01-03T04:59:59.999Z'))).toBe(true);
            expect(isOnTime(done(date, '2027-01-03T05:00:00Z'))).toBe(false);
            // By then, it has been January 3 in Tokyo for hours.
            expect(isOnTime(done(date, '2027-01-02T15:00:00Z', TOKYO))).toBe(false);
        }
        expect(isOnTime(done('2026-12-27', '2027-01-02T14:59:59Z', TOKYO))).toBe(true);
    });

    it('does not break a streak over days that can still be played', () => {
        const sets = ['2026-12-27', '2026-12-28', '2026-12-30'].map(onDay);
        expect(streakOn('2026-12-29', ...sets.slice(0, 1)).current).toBe(1);
        expect(streakOn('2027-01-02', ...sets).current).toBe(3);
        // The other days were never played, so now it is over.
        expect(streakOn('2027-01-03', ...sets)).toEqual({ current: 0, longest: 2 });
        const more = [...sets, ...LAUNCH.slice(4).map(onDay)];
        expect(streakOn('2027-01-03', ...more)).toEqual({ current: 4, longest: 4 });
    });

    it('does not reach January 3', () => {
        expect(isOnTime(done('2027-01-03', '2027-01-04T04:59:59Z'))).toBe(true);
        expect(isOnTime(done('2027-01-03', '2027-01-04T05:00:00Z'))).toBe(false);
    });

    it('lists the days that are still open', () => {
        expect(openStreakDays('2026-12-26')).toEqual([]);
        expect(openStreakDays('2026-12-27')).toEqual(LAUNCH.slice(0, 1));
        expect(openStreakDays('2026-12-29')).toEqual(LAUNCH.slice(0, 3));
        expect(openStreakDays('2027-01-02')).toEqual(LAUNCH);
        expect(openStreakDays('2027-01-03')).toEqual(['2027-01-03']);
        expect(streakDueDay('2026-12-28')).toBe('2027-01-02');
        expect(streakDueDay('2027-01-03')).toBe('2027-01-03');
    });
});

it('counts a streak in weeks of seven days', () => {
    expect([0, 1, 6, 7, 8, 14, 15, 31].map(streakWeekDay)).toEqual([0, 1, 6, 7, 1, 7, 1, 3]);
});

describe('consecutive days', () => {
    const days = ['2027-01-29', '2027-01-30', '2027-01-31', '2027-02-01', '2027-02-02'];

    it('adds up day by day, over the end of a month', () => {
        days.forEach((today, i) => {
            const sets = days.slice(0, i + 1).map(onDay);
            expect(streakOn(today, ...sets)).toEqual({ current: i + 1, longest: i + 1 });
        });
    });

    it('is not broken while today can still be played', () => {
        const sets = days.map(onDay);
        expect(streakOn('2027-02-03', ...sets)).toEqual({ current: 5, longest: 5 });
        expect(streakOn('2027-02-04', ...sets)).toEqual({ current: 0, longest: 5 });
    });

    it('knows February 29', () => {
        const sets = ['2028-02-28', '2028-02-29', '2028-03-01'].map(onDay);
        expect(streakOn('2028-03-01', ...sets).current).toBe(3);
    });

    it('is zero without any sets', () => {
        expect(streakOn('2026-12-29')).toEqual({ current: 0, longest: 0 });
        expect(streakOn('2027-01-29')).toEqual({ current: 0, longest: 0 });
    });
});

describe('missed days', () => {
    it('starts over, and keeps the longest streak', () => {
        const sets = ['2027-01-12', '2027-01-13', '2027-01-14', '2027-01-16'].map(onDay);
        expect(streakOn('2027-01-16', ...sets)).toEqual({ current: 1, longest: 3 });
    });

    it('can pass the longest streak again', () => {
        const sets = ['2027-01-12', '2027-01-14', '2027-01-15', '2027-01-16'].map(onDay);
        expect(streakOn('2027-01-16', ...sets)).toEqual({ current: 3, longest: 3 });
    });
});

describe('sets of past days', () => {
    it('do not repair a streak', () => {
        const sets = [
            onDay('2027-01-12'),
            onDay('2027-01-14'),
            done('2027-01-13', '2027-01-14T17:30:00Z'),
        ];
        expect(streakOn('2027-01-14', ...sets)).toEqual({ current: 1, longest: 1 });
    });

    it('do not count for today either', () => {
        const sets = [onDay('2027-01-12'), done('2027-01-12', '2027-01-13T17:00:00Z')];
        expect(streakOn('2027-01-14', ...sets)).toEqual({ current: 0, longest: 1 });
    });

    it('do not count if they are finished just after midnight', () => {
        expect(dailyMixStreakDays([done('2027-01-13', '2027-01-14T05:00:01Z')])).toEqual([]);
    });
});

describe('repeat completions', () => {
    it('counts a day once, however many of its sets are finished', () => {
        const sets = [
            done('2027-01-12', '2027-01-12T15:00:00Z'),
            done('2027-01-12', '2027-01-12T16:00:00Z'),
            done('2027-01-12', '2027-01-12T17:00:00Z'),
        ];
        expect(dailyMixStreakDays(sets)).toEqual(['2027-01-12']);
        expect(streakOn('2027-01-12', ...sets)).toEqual({ current: 1, longest: 1 });
    });

    it('keeps a day that was on time when another set of it is finished later', () => {
        const late = done('2027-01-12', '2027-01-19T15:00:00Z');
        expect(dailyMixStreakDays([late, onDay('2027-01-12')])).toEqual(['2027-01-12']);
    });
});

describe('time zones', () => {
    it('goes by midnight where the player is', () => {
        // The same moment is January 13 in New York and January 14 in Tokyo.
        const at = '2027-01-13T16:00:00Z';
        expect(isOnTime(done('2027-01-13', at))).toBe(true);
        expect(isOnTime(done('2027-01-14', at))).toBe(false);
        expect(isOnTime(done('2027-01-13', at, TOKYO))).toBe(false);
        expect(isOnTime(done('2027-01-14', at, TOKYO))).toBe(true);
    });

    it('works at both ends of the Earth, and with odd offsets', () => {
        expect(isOnTime(done('2027-01-15', '2027-01-14T10:00:00Z', 'Pacific/Kiritimati'))).toBe(
            true,
        );
        expect(isOnTime(done('2027-01-15', '2027-01-14T09:59:59Z', 'Pacific/Kiritimati'))).toBe(
            false,
        );
        expect(isOnTime(done('2027-01-15', '2027-01-16T10:59:59Z', 'Pacific/Pago_Pago'))).toBe(
            true,
        );
        expect(isOnTime(done('2027-01-15', '2027-01-16T11:00:00Z', 'Pacific/Pago_Pago'))).toBe(
            false,
        );
        expect(dateInTimezone(new Date('2027-01-13T18:15:00Z'), 'Asia/Kathmandu')).toBe(
            '2027-01-14',
        );
    });

    it('handles days of 23 and 25 hours', () => {
        // The clocks go forward on March 14 and back on November 7, 2027.
        expect(isOnTime(done('2027-03-14', '2027-03-15T03:59:59Z'))).toBe(true);
        expect(isOnTime(done('2027-03-14', '2027-03-15T04:00:00Z'))).toBe(false);
        expect(isOnTime(done('2027-11-07', '2027-11-08T04:59:59Z'))).toBe(true);
        expect(isOnTime(done('2027-11-07', '2027-11-08T05:00:00Z'))).toBe(false);
        const sets = [
            done('2027-03-13', '2027-03-14T04:59:00Z'),
            done('2027-03-14', '2027-03-15T03:59:00Z'),
            done('2027-03-15', '2027-03-16T03:59:00Z'),
        ];
        expect(streakOn('2027-03-15', ...sets).current).toBe(3);
    });

    it('goes on when the player travels', () => {
        const east = [
            onDay('2027-01-12'),
            onDay('2027-01-13'),
            done('2027-01-14', '2027-01-14T10:00:00Z', TOKYO),
        ];
        expect(streakOn('2027-01-14', ...east).current).toBe(3);
        // Back in New York, it is still the day before the last one that counts.
        expect(streakOn('2027-01-13', ...east).current).toBe(3);
    });

    it('does not bring back a day that is over by moving west', () => {
        const sets = [
            done('2027-01-12', '2027-01-12T03:00:00Z', TOKYO),
            // January 13 was missed in Tokyo. In New York, it goes on for hours.
            done('2027-01-14', '2027-01-13T16:00:00Z', TOKYO),
            done('2027-01-13', '2027-01-13T17:00:00Z', NEW_YORK),
        ];
        expect(dailyMixStreakDays(sets)).toEqual(['2027-01-12', '2027-01-14']);
        expect(streakOn('2027-01-14', ...sets).current).toBe(1);
    });

    it('takes a day that is on somewhere if the time zone is unknown', () => {
        const at = (date: string, finishedAt: string) =>
            isOnTime({ date, finishedAt, timezone: undefined });
        expect(at('2026-12-27', '2027-01-03T11:59:59Z')).toBe(true);
        expect(at('2026-12-27', '2027-01-03T12:00:00Z')).toBe(false);
        expect(at('2027-01-13', '2027-01-12T10:00:00Z')).toBe(true);
        expect(at('2027-01-13', '2027-01-12T09:59:59Z')).toBe(false);
        expect(at('2027-01-13', '2027-01-14T12:00:00Z')).toBe(false);
    });
});

describe('answerDailyMixSchema', () => {
    const answer = { date: '2027-01-12', level: 'easy', index: 7, move: 'e2e4', ms: 1000 };

    it('takes a time zone, and an answer without a usable one', () => {
        expect(isTimezone('Europe/Oslo')).toBe(true);
        expect(isTimezone('Nowhere/Land')).toBe(false);
        expect(answerDailyMixSchema.parse({ ...answer, timezone: TOKYO }).timezone).toBe(TOKYO);
        for (const timezone of [undefined, '', 'Nowhere/Land', 5]) {
            const parsed = answerDailyMixSchema.parse({ ...answer, timezone });
            expect(parsed.timezone).toBeUndefined();
            expect(parsed.move).toBe('e2e4');
        }
    });

    it('does not take a time from the player', () => {
        const parsed = answerDailyMixSchema.parse({
            ...answer,
            finishedAt: '2027-01-12T12:00:00Z',
        });
        expect(parsed).not.toHaveProperty('finishedAt');
    });
});
