import { AdminUsagePeriodRow } from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import { describe, expect, it } from 'vitest';
import { trainingRows } from './TrainingStats';
import {
    accountsByPeriod,
    activityRows,
    dailyWindow,
    isComplete,
    lastFullDay,
    shareOfAccounts,
    snapshotRows,
    TREND_RANGES,
    trendOf,
    trendWindow,
} from './trends';

const range = (label: string) => TREND_RANGES.find((r) => r.label === label) ?? TREND_RANGES[0];

describe('complete periods', () => {
    it('ends on the day before the numbers were built', () => {
        expect(lastFullDay('2026-12-28T00:20:00Z')).toBe('2026-12-27');
    });

    it('leaves out the week and month that are still running', () => {
        // 2026-12-27 is a Sunday, so its week is over but its month is not.
        expect(isComplete('2026-12-21', 'week', '2026-12-27')).toBe(true);
        expect(isComplete('2026-12-28', 'week', '2026-12-27')).toBe(false);
        expect(isComplete('2026-12', 'month', '2026-12-27')).toBe(false);
        expect(isComplete('2026-12', 'month', '2026-12-31')).toBe(true);
        expect(isComplete('2026-12-28', 'day', '2026-12-27')).toBe(false);
    });
});

describe('trendWindow', () => {
    const rows = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'].map((key) => ({
        key,
    }));
    const keys = (list?: { key: string }[]) => list?.map((row) => row.key);

    it('takes the last complete periods and as many before them', () => {
        const window = trendWindow(rows, { period: 'month', count: 2 }, '2026-12-27');
        expect(keys(window.rows)).toEqual(['2026-10', '2026-11']);
        expect(keys(window.before)).toEqual(['2026-08', '2026-09']);
    });

    it('compares with nothing when there is not enough before', () => {
        const window = trendWindow(rows, { period: 'month', count: 3 }, '2026-12-27');
        expect(window.rows).toHaveLength(3);
        expect(window.before).toBeUndefined();
        expect(
            trendWindow(rows, { period: 'month', count: 0 }, '2026-12-27').before,
        ).toBeUndefined();
    });
});

describe('trendOf', () => {
    it('gives the change as a percentage of what it was', () => {
        expect(trendOf(108, 100)).toEqual({ direction: 'up', size: '8%' });
        expect(trendOf(50, 200)).toEqual({ direction: 'down', size: '75%' });
        expect(trendOf(100, 100)).toEqual({ direction: 'flat', size: '' });
    });

    it('gives points for percentages', () => {
        expect(trendOf(12.5, 10, true)).toEqual({ direction: 'up', size: '2.5 pts' });
    });

    it('handles nothing before', () => {
        expect(trendOf(5, 0)).toEqual({ direction: 'up', size: '' });
        expect(trendOf(5, undefined)).toBeUndefined();
        expect(trendOf(null, 5)).toBeUndefined();
    });
});

const usage = (key: string, members: number, minutes: number): AdminUsagePeriodRow => {
    const metrics = { members, minutes, updates: members, completed: members, points: members };
    return { key, all: metrics, dojo: metrics, custom: metrics, categories: { Tactics: minutes } };
};

describe('free and paid activity', () => {
    const all = [usage('2026-11', 10, 600), usage('2026-12', 8, 300)];
    const paying = [usage('2026-12', 3, 100)];

    it('counts everyone who does not pay as free', () => {
        const rows = activityRows(all, paying);
        expect(rows.map((r) => [r.free.members, r.paid.members])).toEqual([
            [10, 0],
            [5, 3],
        ]);
    });

    it('splits the hours of a category the same way', () => {
        const tactics = (who: 'everyone' | 'free' | 'paid') =>
            trainingRows(all, paying, who).map((row) => row.categories.Tactics);
        expect(tactics('everyone')).toEqual([600, 300]);
        expect(tactics('free')).toEqual([600, 200]);
        expect(tactics('paid')).toEqual([0, 100]);
    });
});

describe('dailyWindow', () => {
    it('uses days while there are too few weeks, without the day in progress', () => {
        const window = dailyWindow('2026-12-02', 20, range('3M'));
        expect(window.period).toBe('day');
        expect(window.rows).toHaveLength(19);
        expect(window.rows[18]).toEqual({ key: '2026-12-20', from: 18, to: 18 });
    });

    it('keeps the grouping of the range once there is enough', () => {
        const window = dailyWindow('2026-01-01', 361, range('1Y'));
        expect(window.period).toBe('month');
        expect(window.rows.map((row) => row.key)).toHaveLength(11);
        expect(window.rows[0]).toEqual({ key: '2026-01', from: 0, to: 30 });
    });
});

describe('totals over time', () => {
    it('leaves out a share of accounts that would be over 100%', () => {
        expect(shareOfAccounts(5, 20)).toBe(25);
        expect(shareOfAccounts(20, 5)).toBeNull();
        expect(shareOfAccounts(0, 0)).toBeNull();
    });

    it('works back from the accounts there are now', () => {
        const month = { free: 0, churned: 0, complimentary: 0, onboarded: 0, active30: 0 };
        const rows = accountsByPeriod(
            {
                months: [
                    { ...month, month: '2026-11', signups: 5, paying: 2 },
                    { ...month, month: '2026-12', signups: 4, paying: 1 },
                ],
            },
            'month',
            new Date('2026-12-28T00:00:00Z'),
            { free: 6, paid: 3 },
        );
        expect(rows).toEqual([
            { key: '2026-11', free: 3, paid: 2 },
            { key: '2026-12', free: 6, paid: 3 },
        ]);
    });

    it('shows snapshots by a shorter period while there are few', () => {
        const history = Array.from({ length: 35 }, (_, i) => ({
            date: new Date(Date.UTC(2026, 10, 24 + i)).toISOString().slice(0, 10),
            accounts: i,
            free: i,
            paying: 0,
            paid: 0,
            active7: 0,
            active30: 0,
        }));
        expect(snapshotRows(history, range('1Y')).period).toBe('week');
        expect(snapshotRows(history, range('1M')).rows).toHaveLength(30);
        expect(snapshotRows(history.slice(0, 5), range('3M')).period).toBe('day');
    });
});
