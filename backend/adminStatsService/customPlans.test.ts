import { describe, expect, it } from 'vitest';
import { computeCustomPlanStats } from './customPlans';
import { StatsUser } from './stats';

const requirements = [
    { id: 'polgar', name: 'Polgar Mates {{count}}', category: 'Tactics' },
    { id: 'classical', name: 'Play Classical Games', category: 'Games' },
];
const now = new Date('2026-12-02T12:00:00Z');

const users: StatsUser[] = [
    // Free, on their plan, two plans sharing a Dojo task.
    {
        username: 'free',
        updatedAt: '2026-12-01T00:00:00Z',
        activePlanId: 'p1',
        customPlans: [
            {
                id: 'p1',
                createdAt: '2026-11-20T10:00:00Z',
                buckets: [
                    { name: 'My tactics', category: 'Tactics', taskIds: ['polgar', 'own1'] },
                    { name: 'Games', taskIds: ['classical'] },
                    { name: 'Fun', taskIds: ['own2', 'own3'] },
                ],
            },
            {
                id: 'p2',
                createdAt: '2026-11-25T10:00:00Z',
                buckets: [{ name: 'Fun', taskIds: ['polgar'] }],
            },
        ],
    },
    // Paying now: has a plan picked, but sees the Dojo plan. Inactive.
    {
        username: 'paid',
        subscriptionStatus: 'SUBSCRIBED',
        updatedAt: '2026-09-01T00:00:00Z',
        activePlanId: 'p3',
        customPlans: [{ id: 'p3', createdAt: '2026-11-25T23:00:00Z', buckets: [] }],
    },
    // No plans.
    { username: 'none', customPlans: [] },
    { username: 'never' },
];

describe('computeCustomPlanStats', () => {
    const stats = computeCustomPlanStats(users, requirements, now);

    it('counts members and plans by kind of member', () => {
        expect(stats.all).toMatchObject({ members: 2, plans: 3, usingPlan: 1, active30: 1 });
        expect(stats.free).toMatchObject({ members: 1, plans: 2, usingPlan: 1 });
        expect(stats.paying).toMatchObject({ members: 1, plans: 1, usingPlan: 0, active30: 0 });
    });

    it('splits tasks into Dojo tasks and the member’s own', () => {
        expect(stats.all).toMatchObject({ buckets: 4, tasks: 6, dojoTasks: 3, customTasks: 3 });
    });

    it('groups plans by size', () => {
        expect(stats.sizes).toEqual([1, 1, 1, 0, 0, 0]);
    });

    it('counts plans and first plans by day', () => {
        expect(stats.created).toEqual([
            { day: '2026-11-20', plans: 1, members: 1 },
            { day: '2026-11-25', plans: 2, members: 1 },
        ]);
    });

    it('groups buckets by Dojo category', () => {
        expect(stats.buckets).toEqual([
            { name: 'Own bucket', buckets: 2, tasks: 3 },
            { name: 'Tactics', buckets: 1, tasks: 2 },
            { name: 'Games', buckets: 1, tasks: 1 },
        ]);
    });

    it('ranks the Dojo tasks in the most plans', () => {
        expect(stats.topTasks).toEqual([
            { name: 'Polgar Mates {{count}}', category: 'Tactics', plans: 2, members: 1 },
            { name: 'Play Classical Games', category: 'Games', plans: 1, members: 1 },
        ]);
    });
});
