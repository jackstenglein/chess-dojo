import { describe, expect, it } from 'vitest';
import { computeAccountScorecard, SCORE_SERIES_DAYS, ScorecardBuilder } from './scorecard';
import { StatsUser } from './stats';

const DAY_MS = 24 * 60 * 60 * 1000;
const day = (date: string) => Date.parse(`${date}T00:00:00Z`) / DAY_MS;

describe('ScorecardBuilder', () => {
    const end = day('2026-12-02');

    it('ends on the last full day', () => {
        expect(ScorecardBuilder.lastFullDay(new Date('2026-12-03T05:00:00Z'))).toBe(end);
    });

    it('sums amounts into each window and the window before', () => {
        const card = new ScorecardBuilder(end);
        card.add('x', end, 2); // yesterday
        card.add('x', end - 1, 3); // the day before
        card.add('x', end - 6); // still in the last 7 days
        card.add('x', end - 7, 10); // the 7 days before
        card.add('x', end - 60, 99); // too old for any window
        card.add('x', end + 1, 99); // today is not a full day yet
        const { metrics, series } = card.build();
        expect(metrics.x).toEqual([
            { current: 2, previous: 3 },
            { current: 6, previous: 10 },
            { current: 16, previous: 0 },
        ]);
        expect(series.x).toHaveLength(SCORE_SERIES_DAYS);
        expect(series.x.slice(-2)).toEqual([3, 2]);
    });

    it('counts a member once per window', () => {
        const card = new ScorecardBuilder(end);
        card.addMember('m', [end, end - 1, end - 2]);
        card.addMember('m', [end - 8]);
        expect(card.build().metrics.m).toEqual([
            { current: 1, previous: 1 },
            { current: 1, previous: 1 },
            { current: 2, previous: 0 },
        ]);
    });

    it('compares totals with the same total days earlier', () => {
        const card = new ScorecardBuilder(end);
        card.setLevel('t', end, 110);
        card.setLevel('t', end - 1, 108);
        card.setLevel('t', end - 7, 100);
        expect(card.build().metrics.t).toEqual([
            { current: 110, previous: 108 },
            { current: 110, previous: 100 },
            { current: 110, previous: null },
        ]);
    });
});

describe('computeAccountScorecard', () => {
    const now = new Date('2026-12-03T05:00:00Z');
    const users: StatsUser[] = [
        {
            username: 'a',
            createdAt: '2026-12-02T10:00:00Z',
            tutorials: {
                [`starter:t1:5:${Date.parse('2026-12-02T11:00:00Z')}`]: true,
                [`starter:t2:5:${Date.parse('2026-12-02T12:00:00Z')}`]: true,
            },
            customPlans: [{ id: 'p', createdAt: '2026-11-28T00:00:00Z', buckets: [] }],
        },
        { username: 'b', createdAt: '2026-12-01T10:00:00Z' },
        { username: 'c', createdAt: '2026-12-03T01:00:00Z' }, // today: not counted yet
    ];
    const snapshot = (date: string, accounts: number) => ({
        date,
        accounts,
        free: accounts - 1,
        paying: 1,
        paid: 1,
        active7: 0,
        active30: 0,
    });
    const card = computeAccountScorecard(
        users,
        [snapshot('2026-12-01', 1), snapshot('2026-12-02', 2)],
        now,
    );

    it('counts sign-ups, Starter Plan members and custom plans', () => {
        expect(card.endDay).toBe('2026-12-02');
        expect(card.metrics.signups[0]).toEqual({ current: 1, previous: 1 });
        expect(card.metrics.signups[1]).toEqual({ current: 2, previous: 0 });
        expect(card.metrics.starterMembers[0]).toEqual({ current: 1, previous: 0 });
        expect(card.metrics.customPlans[1]).toEqual({ current: 1, previous: 0 });
    });

    it('takes totals from the snapshots', () => {
        expect(card.metrics.accounts[0]).toEqual({ current: 2, previous: 1 });
        expect(card.metrics.accounts[1]).toEqual({ current: 2, previous: null });
        expect(card.metrics.paying[0]).toEqual({ current: 1, previous: 1 });
    });
});
