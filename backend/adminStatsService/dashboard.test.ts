import { describe, expect, it } from 'vitest';
import { ActiveDays, buildDashboard } from './dashboard';
import { StripeSubscription, subscriptionHistory } from './lifetime';
import { StatsUser } from './stats';
import { toEpochDay } from './usage';

const now = new Date('2026-12-10T12:00:00Z');
const seconds = (date: string) => Date.parse(`${date}T12:00:00Z`) / 1000;

const users: StatsUser[] = [
    // Joined free, upgraded to Core a month later.
    {
        username: 'upgrader',
        createdAt: '2026-10-01T00:00:00Z',
        subscriptionStatus: 'SUBSCRIBED',
        subscriptionTier: 'BASIC',
        paymentInfo: { customerId: 'cus_1' },
    },
    // Subscribed to Sensei Review the day they joined.
    {
        username: 'direct',
        createdAt: '2026-11-01T00:00:00Z',
        subscriptionStatus: 'SUBSCRIBED',
        subscriptionTier: 'GAME_REVIEW',
        paymentInfo: { customerId: 'cus_2' },
    },
    // Free, began the Starter Plan and made a custom plan.
    {
        username: 'starter',
        createdAt: '2026-12-03T00:00:00Z',
        subscriptionStatus: 'NOT_SUBSCRIBED',
        dojoCohort: '0-300',
        tutorials: { [`starter:task1:10:${Date.parse('2026-12-05T10:00:00Z')}`]: true },
        customPlans: [{ id: 'p1', createdAt: '2026-12-07T00:00:00Z' }],
    },
    { username: 'quiet', createdAt: '2026-12-04T00:00:00Z', subscriptionStatus: 'NOT_SUBSCRIBED' },
];

const subscriptions: StripeSubscription[] = [
    { customer: 'cus_1', status: 'active', start: seconds('2026-11-01'), tier: 'BASIC' },
    { customer: 'cus_2', status: 'active', start: seconds('2026-11-01'), tier: 'GAME_REVIEW' },
];

describe('buildDashboard', () => {
    const history = subscriptionHistory(users, subscriptions, now);
    const activeDays = new ActiveDays(history);
    const log = (owner: string, date: string, requirementId = 'tactics') =>
        activeDays.add({ owner, requirementId, date: `${date}T00:00:00Z` });
    log('upgrader', '2026-10-15'); // before subscribing
    log('upgrader', '2026-11-20');
    log('upgrader', '2026-12-02');
    log('direct', '2026-12-02', 'Graduation'); // not progress on a task
    log('starter', '2026-12-06'); // never subscribed

    const dashboard = buildDashboard(
        users,
        history,
        activeDays.days,
        new Map([['starter', 40]]),
        now,
    );
    const index = (date: string) => toEpochDay(date) - toEpochDay(dashboard.firstDay);

    it('covers every day from the first sign-up', () => {
        expect(dashboard.firstDay).toBe('2026-10-01');
        expect(dashboard.freeSignups).toHaveLength(index('2026-12-10') + 1);
    });

    it('counts free sign-ups, leaving out members who subscribed that day', () => {
        expect(dashboard.freeSignups[index('2026-10-01')]).toBe(1);
        expect(dashboard.freeSignups[index('2026-11-01')]).toBe(0);
        expect(dashboard.freeSignups[index('2026-12-03')]).toBe(1);
        expect(dashboard.freeSignups.reduce((a, b) => a + b)).toBe(3);
    });

    it('counts free sign-ups who upgraded later, by the day they joined', () => {
        expect(dashboard.freeConverted[index('2026-10-01')]).toBe(1);
        expect(dashboard.freeConverted.reduce((a, b) => a + b)).toBe(1);
    });

    it('counts paid sign-ups by tier on the day the subscription began', () => {
        expect(dashboard.paidSignups.BASIC[index('2026-11-01')]).toBe(1);
        expect(dashboard.paidSignups.GAME_REVIEW[index('2026-11-01')]).toBe(1);
        expect(dashboard.paidSignups.LECTURE.reduce((a, b) => a + b)).toBe(0);
    });

    it('tracks free members and plan adoption day by day', () => {
        expect(dashboard.freeMembers[index('2026-10-31')]).toBe(1);
        expect(dashboard.freeMembers[index('2026-11-01')]).toBe(0);
        expect(dashboard.freeMembers[index('2026-12-10')]).toBe(2);
        expect(dashboard.starterMembers[index('2026-12-04')]).toBe(0);
        expect(dashboard.starterMembers[index('2026-12-05')]).toBe(1);
        expect(dashboard.customMembers[index('2026-12-06')]).toBe(0);
        expect(dashboard.customMembers[index('2026-12-07')]).toBe(1);
    });

    it('tracks plan adoption among the members who joined since each launch', () => {
        const { starter, custom } = dashboard.planAdoption ?? {};
        expect(custom?.firstDay).toBe('2026-11-26');
        expect(custom?.members).toHaveLength(15);
        // The two free members who joined in December; the one from October is left out.
        expect(custom?.members.slice(-1)).toEqual([2]);
        expect(custom?.adopted.slice(-5)).toEqual([0, 1, 1, 1, 1]);
        expect(starter?.firstDay).toBe('2026-12-02');
        expect(starter?.members).toEqual([0, 1, 2, 2, 2, 2, 2, 2, 2]);
        expect(starter?.adopted).toEqual([0, 0, 0, 1, 1, 1, 1, 1, 1]);
    });

    it('sums Starter Plan completion by sign-up day', () => {
        expect(dashboard.freeStarters[index('2026-12-03')]).toBe(1);
        expect(dashboard.freeStarterPercent[index('2026-12-03')]).toBe(40);
    });

    it('counts paid members and the active ones per period and tier', () => {
        const months = dashboard.activity.month;
        expect(months.keys).toEqual(['2026-10', '2026-11', '2026-12']);
        expect(months.members.BASIC).toEqual([0, 1, 1]);
        expect(months.active.BASIC).toEqual([0, 1, 1]);
        expect(months.members.GAME_REVIEW).toEqual([0, 1, 1]);
        expect(months.active.GAME_REVIEW).toEqual([0, 0, 0]);
        expect(dashboard.activity.year.active.BASIC).toEqual([1]);
        const days = dashboard.activity.day;
        expect(days.active.BASIC[index('2026-10-15')]).toBe(0);
        expect(days.active.BASIC[index('2026-11-20')]).toBe(1);
    });
});

describe('buildDashboard cancellations', () => {
    // Paid for Core, moved straight to Workshop, then canceled.
    const leaver: StatsUser = {
        username: 'leaver',
        createdAt: '2026-10-05T00:00:00Z',
        subscriptionStatus: 'CANCELED',
        paymentInfo: { customerId: 'cus_3' },
    };
    const ended = (start: string, end: string, tier: string): StripeSubscription => ({
        customer: 'cus_3',
        status: 'canceled',
        start: seconds(start),
        end: seconds(end),
        tier,
    });
    const all = [...users, leaver];
    const history = subscriptionHistory(
        all,
        [
            ...subscriptions,
            ended('2026-10-05', '2026-10-20', 'BASIC'),
            ended('2026-10-20', '2026-11-15', 'LECTURE'),
        ],
        now,
    );
    const dashboard = buildDashboard(all, history, new Map(), new Map(), now);
    const index = (date: string) => toEpochDay(date) - toEpochDay(dashboard.firstDay);
    const total = (values?: number[]) => values?.reduce((a, b) => a + b);

    it('counts one on the day the last subscription ended, by its tier', () => {
        expect(dashboard.paidCancellations?.LECTURE[index('2026-11-15')]).toBe(1);
        expect(total(dashboard.paidCancellations?.LECTURE)).toBe(1);
    });

    it('leaves out a change of tier and subscriptions still running', () => {
        expect(total(dashboard.paidCancellations?.BASIC)).toBe(0);
        expect(total(dashboard.paidCancellations?.GAME_REVIEW)).toBe(0);
    });
});
