import { describe, expect, it } from 'vitest';
import { computeStarterStats, StarterRequirement, starterStepOf, starterTaskIds } from './starter';
import { StatsUser } from './stats';

const all = { ALL_COHORTS: 1 };
const requirements: StarterRequirement[] = [
    {
        id: 'intro',
        name: 'Intro',
        category: 'Welcome to the Dojo',
        isFree: true,
        sortPriority: '00.01',
        counts: all,
        status: 'ACTIVE',
    },
    {
        id: 'discord',
        name: 'Join the Discord',
        category: 'Welcome to the Dojo',
        isFree: true,
        sortPriority: '00.02',
        counts: all,
        status: 'ACTIVE',
    },
    {
        id: 'partner',
        name: 'Read How to Find a Training Partner',
        category: 'Welcome to the Dojo',
        isFree: true,
        counts: all,
        status: 'ACTIVE',
    },
    {
        id: 'make1100',
        name: 'Watch How to Make 1100',
        category: 'Welcome to the Dojo',
        isFree: true,
        sortPriority: '00.03',
        counts: { '1000-1100': 1 },
        status: 'ACTIVE',
    },
    {
        id: '38f46441-7a4e-4506-8632-166bcbe78baf',
        name: 'Play {{count}} Classical Games',
        category: 'Games + Analysis',
        isFree: true,
        counts: all,
        status: 'ACTIVE',
    },
    {
        id: '4d23d689-1284-46e6-b2a2-4b4bfdc37174',
        name: 'Annotate {{count}} Classical Games',
        category: 'Games + Analysis',
        isFree: true,
        counts: all,
        status: 'ACTIVE',
    },
    {
        id: 'algo1',
        name: 'Complete Algorithm #1',
        category: 'Endgame',
        isFree: true,
        sortPriority: '04.01',
        counts: all,
        status: 'ACTIVE',
    },
    {
        id: 'algo2',
        name: 'Complete Algorithm #2',
        category: 'Endgame',
        isFree: false,
        sortPriority: '04.02',
        counts: all,
        status: 'ACTIVE',
    },
    {
        id: 'master',
        name: 'Study Master Games',
        category: 'Middlegames + Strategy',
        isFree: false,
        counts: { '1000-1100': 1 },
        status: 'ACTIVE',
    },
    {
        id: 'guide',
        name: 'Read the Master Games Guide',
        category: 'Middlegames + Strategy',
        counts: all,
        status: 'ACTIVE',
    },
    {
        id: 'old',
        name: 'Old intro',
        category: 'Welcome to the Dojo',
        counts: all,
        status: 'ARCHIVED',
    },
    { id: 'tactics', name: 'Polgar Mates', category: 'Tactics', counts: all, status: 'ACTIVE' },
];

const user = (overrides: Partial<StatsUser>): StatsUser => ({
    username: 'u',
    dojoCohort: '1000-1100',
    ...overrides,
});

describe('starterStepOf', () => {
    it('finds the tasks of the Starter Plan', () => {
        expect(starterTaskIds(requirements)).toEqual([
            'intro',
            'discord',
            'make1100',
            '38f46441-7a4e-4506-8632-166bcbe78baf',
            '4d23d689-1284-46e6-b2a2-4b4bfdc37174',
            'algo1',
            'algo2',
            'master',
        ]);
        expect(starterStepOf(requirements[2])).toBeUndefined();
    });
});

describe('computeStarterStats', () => {
    const users: StatsUser[] = [
        // Free, 3 of 6: two marked on the plan, one already in real progress.
        user({
            username: 'free',
            tutorials: { 'starter:intro:5:1': true, 'starter:discord:10:2': true },
            progress: { algo1: { counts: { '1000-1100': 1 } } },
        }),
        // Paying, finished with all 7 done; chose the second algorithm.
        user({
            username: 'paid',
            subscriptionStatus: 'SUBSCRIBED',
            tutorials: {
                StarterPlan: true,
                'starter:intro:1:1': true,
                'starter:discord:1:1': true,
                'starter:make1100:1:1': true,
                'starter:38f46441-7a4e-4506-8632-166bcbe78baf:60:1': true,
                'starter:4d23d689-1284-46e6-b2a2-4b4bfdc37174:30:1': true,
                'starter:algo2:20:1': true,
                'starter:master:15:1': true,
            },
        }),
        // Free, skipped with nothing done; undid a task done in real progress.
        user({
            username: 'skipped',
            dojoCohort: '1200-1300',
            tutorials: { StarterPlan: true, 'starterUndone:intro': true },
            progress: { intro: { counts: { ALL_COHORTS: 1 } } },
        }),
        // Not counted: never began, or no cohort.
        user({ username: 'none', tutorials: { Other: true } }),
        user({ username: 'nocohort', dojoCohort: 'NO_COHORT', tutorials: { StarterPlan: true } }),
    ];
    const stats = computeStarterStats(users, requirements, 0);

    it('counts members who began, left and completed it', () => {
        expect(stats.all).toMatchObject({ started: 3, finished: 2, completed: 1 });
        expect(stats.free).toMatchObject({ started: 2, finished: 1, completed: 0 });
        expect(stats.paying).toMatchObject({ started: 1, finished: 1, completed: 1 });
    });

    it('counts tasks done against each member’s own plan', () => {
        // free: 3 of 6; paid: 7 of 7; skipped (no cohort video): 0 of 5.
        expect(stats.all).toMatchObject({ tasksDone: 10, tasksTotal: 18, minutes: 143 });
        expect(stats.all.percentSum).toBeCloseTo(50 + 100 + 0);
        expect(stats.free).toMatchObject({ tasksDone: 3, tasksTotal: 11 });
        expect(stats.all.distribution).toEqual([1, 0, 0, 1, 0, 1]);
    });

    it('counts each step in plan order', () => {
        expect(
            stats.steps.map((s) => [s.name, s.done, s.members, s.freeDone, s.freeMembers]),
        ).toEqual([
            ['Intro', 2, 3, 1, 2],
            ['Join the Discord', 2, 3, 1, 2],
            ['Watch How to Make [your next rating]', 1, 2, 0, 1],
            ['Play a classical game', 1, 3, 0, 2],
            ['Annotate a classical game', 1, 3, 0, 2],
            ['Complete an endgame algorithm position', 2, 3, 1, 2],
            ['Study master games', 1, 1, 0, 0],
        ]);
    });
});

describe('computeStarterStats since the launch', () => {
    const since = Date.parse('2026-12-02T05:00:00.000Z');
    const count = (overrides: Partial<StatsUser>) =>
        computeStarterStats([user(overrides)], requirements, since).all.started;

    it('leaves out members who only used it before the launch', () => {
        expect(
            count({
                createdAt: '2026-11-20T00:00:00.000Z',
                tutorials: { [`starter:intro:5:${since - 1}`]: true },
            }),
        ).toBe(0);
    });

    it('counts members who joined from the launch on', () => {
        expect(
            count({ createdAt: '2026-12-02T05:00:00.000Z', tutorials: { StarterPlan: true } }),
        ).toBe(1);
    });

    it('counts earlier members who marked a task done after the launch', () => {
        expect(
            count({
                createdAt: '2026-01-01T00:00:00.000Z',
                tutorials: { [`starter:intro:5:${since + 1}`]: true },
            }),
        ).toBe(1);
    });
});
