import { describe, expect, it } from 'vitest';
import { subscriptionHistory } from './lifetime';
import { buildCustomPlanUsage, buildStarterProgress, starterGroupOf } from './starterProgress';
import { StatsUser } from './stats';

const now = new Date('2026-12-05T12:00:00Z');
const at = (date: string) => Date.parse(`${date}T12:00:00Z`);

describe('starterGroupOf', () => {
    it('groups cohorts by their lower bound', () => {
        expect(starterGroupOf('0-300')).toBe('0-500');
        expect(starterGroupOf('400-500')).toBe('0-500');
        expect(starterGroupOf('500-600')).toBe('500-1000');
        expect(starterGroupOf('1900-2000')).toBe('1500-2000');
        expect(starterGroupOf('2000-2100')).toBe('2000+');
        expect(starterGroupOf('2400+')).toBe('2000+');
        expect(starterGroupOf('NO_COHORT')).toBeUndefined();
        expect(starterGroupOf(undefined)).toBeUndefined();
    });
});

describe('buildStarterProgress', () => {
    const users: StatsUser[] = [
        // Joined before the launch: left out, though they began the plan.
        {
            username: 'old',
            createdAt: '2026-12-01T00:00:00Z',
            dojoCohort: '300-400',
            tutorials: { StarterPlanStarted: true },
        },
        // Joined after the launch and never began the plan.
        { username: 'idle', createdAt: '2026-12-02T09:00:00Z', dojoCohort: '300-400' },
        // Joined after the launch; did one task that day and one two days later.
        {
            username: 'starter',
            createdAt: '2026-12-03T08:00:00Z',
            dojoCohort: '0-300',
            tutorials: {
                [`starter:a:10:${at('2026-12-03')}`]: true,
                [`starter:b:10:${at('2026-12-05')}`]: true,
            },
        },
        // Began the plan without doing a task; subscribed from Dec 4 on.
        {
            username: 'payer',
            createdAt: '2026-12-02T10:00:00Z',
            dojoCohort: '1200-1300',
            subscriptionStatus: 'SUBSCRIBED',
            paymentInfo: { customerId: 'cus_1' },
            tutorials: { StarterPlanStarted: true },
        },
        // No training cohort: left out.
        { username: 'nocohort', createdAt: '2026-12-03T00:00:00Z', dojoCohort: 'NO_COHORT' },
    ];
    const history = subscriptionHistory(
        users,
        [{ customer: 'cus_1', status: 'active', start: at('2026-12-04') / 1000, tier: 'BASIC' }],
        now,
    );
    const plans = new Map([
        ['old', { size: 4, done: 4, doneTimes: [] }],
        // Four tasks: one done before through other progress, two marked done.
        ['starter', { size: 4, done: 3, doneTimes: [at('2026-12-03'), at('2026-12-05')] }],
        ['payer', { size: 5, done: 0, doneTimes: [] }],
    ]);
    const progress = buildStarterProgress(users, history, plans, now);

    it('starts on the launch day', () => {
        expect(progress.firstDay).toBe('2026-12-02');
        expect(progress.series.free['0-500'].members).toHaveLength(4);
    });

    it('counts only members who joined from the launch on, started or not', () => {
        expect(progress.series.free['0-500'].members).toEqual([1, 2, 2, 2]);
        expect(progress.series.free['0-500'].started).toEqual([0, 1, 1, 1]);
    });

    it('adds up the share of the plan done by each day', () => {
        expect(progress.series.free['0-500'].percentSum).toEqual([0, 50, 50, 75]);
        expect(progress.series.free['0-500'].tasks).toEqual([0, 1, 0, 1]);
    });

    it('moves a member to paid on the days they were subscribed', () => {
        expect(progress.series.free['1000-1500'].members).toEqual([1, 1, 0, 0]);
        expect(progress.series.free['1000-1500'].started).toEqual([1, 1, 0, 0]);
        expect(progress.series.paid['1000-1500'].members).toEqual([0, 0, 1, 1]);
        expect(progress.series.paid['1000-1500'].started).toEqual([0, 0, 1, 1]);
        expect(progress.series.paid['1000-1500'].percentSum).toEqual([0, 0, 0, 0]);
    });
});

describe('buildCustomPlanUsage', () => {
    const users: StatsUser[] = [
        { username: 'old', createdAt: '2025-01-01T00:00:00Z', dojoCohort: '300-400' },
        // Made two plans, one of them the day the numbers start.
        {
            username: 'planner',
            createdAt: '2026-11-01T00:00:00Z',
            dojoCohort: '0-300',
            customPlans: [
                { id: 'p2', createdAt: '2026-12-05T09:00:00Z' },
                { id: 'p1', createdAt: '2026-12-03T09:00:00Z' },
            ],
        },
        // Made a plan the day before subscribing.
        {
            username: 'payer',
            createdAt: '2026-12-04T00:00:00Z',
            dojoCohort: '2400+',
            subscriptionStatus: 'SUBSCRIBED',
            paymentInfo: { customerId: 'cus_1' },
            customPlans: [{ id: 'p3', createdAt: '2026-12-04T10:00:00Z' }],
        },
        // No training cohort: left out, plan and all.
        {
            username: 'nocohort',
            createdAt: '2026-11-01T00:00:00Z',
            customPlans: [{ id: 'p4', createdAt: '2026-11-20T00:00:00Z' }],
        },
    ];
    const history = subscriptionHistory(
        users,
        [{ customer: 'cus_1', status: 'active', start: at('2026-12-05') / 1000, tier: 'BASIC' }],
        now,
    );
    const usage = buildCustomPlanUsage(users, history, now);

    it('starts the day the first plan was made', () => {
        expect(usage.firstDay).toBe('2026-12-03');
    });

    it('counts plans, first plans and members with a plan', () => {
        const free = usage.series.free['0-500'];
        expect(free.members).toEqual([2, 2, 2]);
        expect(free.withPlan).toEqual([1, 1, 1]);
        expect(free.plans).toEqual([1, 0, 1]);
        expect(free.firstPlans).toEqual([1, 0, 0]);
    });

    it('counts a plan under the tier the member had that day', () => {
        expect(usage.series.free['2000+'].plans).toEqual([0, 1, 0]);
        expect(usage.series.free['2000+'].withPlan).toEqual([0, 1, 0]);
        expect(usage.series.paid['2000+'].withPlan).toEqual([0, 0, 1]);
        expect(usage.series.paid['2000+'].plans).toEqual([0, 0, 0]);
    });
});
