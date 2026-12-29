import { describe, expect, it } from 'vitest';
import { periodCategories } from './UsageCharts';
import {
    customPlanRows,
    formatChange,
    formatHours,
    formatMonth,
    formatPercent,
    formatPeriod,
    formatPeriodLong,
    formatTaskName,
    formatTimezone,
    formatWeek,
    historyByPeriod,
    percent,
    periodKeys,
    periodOf,
    scoreChange,
    signupRows,
    snapshotWeekAgo,
    sourceSeries,
    starterRows,
    starterTrend,
    weekOf,
} from './statsFormat';

const counts = (signups: number) => ({
    signups,
    free: signups,
    paying: 0,
    churned: 0,
    complimentary: 0,
    onboarded: 0,
    active30: 0,
});
const month = (m: string, signups: number) => ({ month: m, ...counts(signups) });
const week = (w: string, signups: number) => ({ week: w, ...counts(signups) });

const now = new Date('2026-11-26T12:00:00Z'); // a Thursday

describe('signupRows by month', () => {
    it('fills months without signups, ending with the current month', () => {
        const result = signupRows(
            { months: [month('2026-09', 4), month('2026-11', 2)] },
            'month',
            4,
            now,
        );
        expect(result.map((m) => [m.key, m.signups, m.starterStarted])).toEqual([
            ['2026-08', 0, 0],
            ['2026-09', 4, 0],
            ['2026-10', 0, 0],
            ['2026-11', 2, 0],
        ]);
    });

    it('crosses year boundaries', () => {
        const result = signupRows({ months: [] }, 'month', 3, new Date('2026-01-15T00:00:00Z'));
        expect(result.map((m) => m.key)).toEqual(['2025-11', '2025-12', '2026-01']);
    });

    it('starts at the first signup for all months', () => {
        const result = signupRows({ months: [month('2026-08', 1)] }, 'month', 0, now);
        expect(result.map((m) => m.key)).toEqual(['2026-08', '2026-09', '2026-10', '2026-11']);
    });
});

describe('signupRows by week', () => {
    it('fills weeks without signups, ending with the current week', () => {
        const result = signupRows(
            { months: [], weeks: [week('2026-11-09', 3), week('2026-11-23', 1)] },
            'week',
            3,
            now,
        );
        expect(result.map((w) => [w.key, w.signups])).toEqual([
            ['2026-11-09', 3],
            ['2026-11-16', 0],
            ['2026-11-23', 1],
        ]);
    });

    it('works without weeks from an older backend', () => {
        expect(signupRows({ months: [] }, 'week', 2, now).map((w) => w.key)).toEqual([
            '2026-11-16',
            '2026-11-23',
        ]);
    });
});

describe('weeks', () => {
    it('finds the Monday of a week', () => {
        expect(weekOf(now)).toBe('2026-11-23');
        expect(weekOf(new Date('2026-11-23T00:00:00Z'))).toBe('2026-11-23');
        expect(weekOf(new Date('2026-11-29T23:00:00Z'))).toBe('2026-11-23');
        expect(weekOf(new Date('2026-01-01T00:00:00Z'))).toBe('2025-12-29');
    });

    const snapshot = (date: string, accounts: number) => ({
        date,
        accounts,
        free: 0,
        paying: 0,
        paid: 0,
        active7: 0,
        active30: 0,
    });

    it('keeps the last snapshot of each week', () => {
        const history = [
            snapshot('2026-11-20', 1),
            snapshot('2026-11-22', 2),
            snapshot('2026-11-23', 3),
            snapshot('2026-11-26', 4),
        ];
        expect(historyByPeriod(history, 'week').map((h) => [h.key, h.accounts])).toEqual([
            ['2026-11-16', 2],
            ['2026-11-23', 4],
        ]);
        expect(historyByPeriod(history, 'month').map((h) => [h.key, h.accounts])).toEqual([
            ['2026-11', 4],
        ]);
    });

    it('finds the snapshot from a week ago', () => {
        expect(snapshotWeekAgo([snapshot('2026-11-22', 1)], now)).toBeUndefined();
        expect(
            snapshotWeekAgo(
                [snapshot('2026-11-10', 0), snapshot('2026-11-18', 1), snapshot('2026-11-19', 2)],
                now,
            )?.accounts,
        ).toBe(2);
        expect(snapshotWeekAgo([snapshot('2026-11-10', 0)], now)).toBeUndefined();
    });

    it('formats changes', () => {
        expect(formatChange(110, 100)).toBe('+10 vs last week');
        expect(formatChange(1000, 2500)).toBe('-1,500 vs last week');
        expect(formatChange(5, 5)).toBe('0 vs last week');
        expect(formatChange(5, undefined)).toBeUndefined();
    });
});

describe('formatting', () => {
    it('formats percentages, months and weeks', () => {
        expect(formatPercent(percent(1, 3))).toBe('33.3%');
        expect(formatPercent(percent(1, 0))).toBe('–');
        expect(formatMonth('2026-11')).toBe('Nov 2026');
        expect(formatWeek('2026-11-23')).toBe('Nov 23');
        expect(formatWeek('2026-11-23', true)).toBe('Nov 23, 2026');
    });
});

describe('days and years', () => {
    const now = new Date('2026-12-02T12:00:00Z');

    it('lists day and year keys', () => {
        expect(periodKeys('day', 3, now)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02']);
        expect(periodKeys('year', 2, now)).toEqual(['2025', '2026']);
        expect(periodKeys('year', 0, now, '2023')).toEqual(['2023', '2024', '2025', '2026']);
    });

    it('fills signup days and years', () => {
        const row = { signups: 2, free: 2, paying: 0, churned: 0, complimentary: 0 };
        const periods = {
            months: [],
            days: [{ day: '2026-12-01', ...row, onboarded: 1, active30: 2 }],
            years: [{ year: '2025', ...row, onboarded: 1, active30: 2, sources: { Reddit: 2 } }],
        };
        expect(signupRows(periods, 'day', 2, now).map((r) => [r.key, r.signups])).toEqual([
            ['2026-12-01', 2],
            ['2026-12-02', 0],
        ]);
        const years = signupRows(periods, 'year', 0, now);
        expect(years.map((r) => [r.key, r.signups])).toEqual([
            ['2025', 2],
            ['2026', 0],
        ]);
        expect(sourceSeries(years)).toEqual([{ source: 'Reddit', data: [2, 0] }]);
    });

    it('keys and formats periods', () => {
        expect(periodOf(now, 'day')).toBe('2026-12-02');
        expect(periodOf(now, 'week')).toBe('2026-11-30');
        expect(periodOf(now, 'year')).toBe('2026');
        expect(formatPeriod('2026', 'year')).toBe('2026');
        expect(formatPeriodLong('2026-11-30', 'week')).toBe('Week of Nov 30, 2026');
        expect(formatHours(90)).toBe('1.5');
    });

    it('orders sources with the listed ones first', () => {
        const rows = signupRows(
            {
                months: [
                    {
                        month: '2026-12',
                        signups: 3,
                        free: 3,
                        paying: 0,
                        churned: 0,
                        complimentary: 0,
                        onboarded: 0,
                        active30: 0,
                        sources: { 'Not answered': 1, Other: 1, YouTube: 1 },
                    },
                ],
            },
            'month',
            1,
            now,
        );
        expect(sourceSeries(rows).map((s) => s.source)).toEqual([
            'YouTube',
            'Other',
            'Not answered',
        ]);
    });
});

describe('display names', () => {
    it('drops the count placeholder from task names', () => {
        expect(formatTaskName('Play {{count}} Classical Games')).toBe('Play Classical Games');
        expect(formatTaskName('Polgar M2s')).toBe('Polgar M2s');
    });

    it('shows saved offsets the usual way round', () => {
        expect(formatTimezone('Etc/GMT+5')).toBe('UTC-5');
        expect(formatTimezone('Etc/GMT-10')).toBe('UTC+10');
        expect(formatTimezone('Etc/GMT+0')).toBe('UTC');
        expect(formatTimezone('Europe/Berlin')).toBe('Europe/Berlin');
    });
});

describe('periodCategories', () => {
    it('lists the categories with hours, most first', () => {
        const zero = { members: 0, updates: 0, completed: 0, minutes: 0, points: 0 };
        const row = (key: string, categories?: Record<string, number>) => ({
            key,
            all: zero,
            dojo: zero,
            custom: zero,
            categories,
        });
        expect(
            periodCategories([
                row('2026-11', { Tactics: 30, Endgame: 10 }),
                row('2026-12', { Endgame: 50 }),
                row('2027-01'),
            ]),
        ).toEqual(['Endgame', 'Tactics']);
    });
});

describe('starterRows from the launch', () => {
    it('starts at the launch week whatever came before', () => {
        const rows = starterRows(
            [
                { week: '2026-10-05', free: 9, paying: 9 },
                { week: '2026-11-30', free: 1, paying: 2 },
            ],
            0,
            new Date('2026-12-02T12:00:00Z'),
            '2026-11-23',
        );
        expect(rows).toEqual([
            { week: '2026-11-23', free: 0, paying: 0 },
            { week: '2026-11-30', free: 1, paying: 2 },
        ]);
    });
});

describe('customPlanRows', () => {
    const days = [
        { day: '2026-11-20', plans: 1, members: 1 },
        { day: '2026-11-25', plans: 2, members: 1 },
        { day: '2026-12-01', plans: 1, members: 0 },
    ];
    const now = new Date('2026-12-02T12:00:00Z');

    it('adds days up into weeks from the first plan, with empty weeks', () => {
        expect(customPlanRows(days, 'week', now)).toEqual([
            { key: '2026-11-16', plans: 1, members: 1 },
            { key: '2026-11-23', plans: 2, members: 1 },
            { key: '2026-11-30', plans: 1, members: 0 },
        ]);
    });

    it('adds days up into months', () => {
        expect(customPlanRows(days, 'month', now)).toEqual([
            { key: '2026-11', plans: 3, members: 2 },
            { key: '2026-12', plans: 1, members: 0 },
        ]);
    });

    it('is empty without plans', () => {
        expect(customPlanRows([], 'week', now)).toEqual([]);
    });
});

describe('scoreChange', () => {
    it('gives the change and its share of the period before', () => {
        expect(scoreChange(112, 100)).toEqual({ text: '+12 (+12.0%)', direction: 'up' });
        expect(scoreChange(90, 100)).toEqual({ text: '−10 (−10.0%)', direction: 'down' });
    });

    it('leaves out the share when the period before was zero', () => {
        expect(scoreChange(3, 0)).toEqual({ text: '+3', direction: 'up' });
    });

    it('handles no change and unknown values', () => {
        expect(scoreChange(5, 5).direction).toBe('same');
        expect(scoreChange(5, null)).toEqual({ text: '–', direction: 'unknown' });
    });
});

describe('starterTrend', () => {
    const days = (before: number, now: number) => [
        ...new Array<number>(7).fill(before),
        ...new Array<number>(7).fill(now),
    ];
    const started = Array.from({ length: 14 }, (_, i) => (i < 7 ? i + 1 : 7 + (i - 6) * 2));

    it('compares the last 7 days with the 7 before', () => {
        const trend = starterTrend(days(10, 8), started);
        expect(trend?.direction).toBe('down');
        expect(trend?.title).toContain('down 20');
        expect(trend?.detail).toBe(
            'Last 7 days: 56 tasks completed, 14 members started. The 7 days before: 70 tasks, 7 started.',
        );
        expect(starterTrend(days(8, 10), started)?.title).toContain('up 25');
    });

    it('handles no change, an empty week before, and too little history', () => {
        expect(starterTrend(days(5, 5), started)?.direction).toBe('flat');
        expect(starterTrend(days(0, 5), started)?.title).toBe('Usage is up from the week before');
        expect(starterTrend(new Array<number>(13).fill(1), started)).toBeUndefined();
    });
});
