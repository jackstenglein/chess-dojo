import { describe, expect, it } from 'vitest';
import { MemberJourneyBuilder } from './memberJourney';

const users = [
    { username: 'active', dojoCohort: '1200-1300', createdAt: '2026-12-03T00:00:00Z' },
    { username: 'starter', dojoCohort: '1400-1500', createdAt: '2026-12-03T00:00:00Z' },
    { username: 'recent', createdAt: '2026-12-28T00:00:00Z' },
];
const history = {
    periods: new Map(),
    starts: [],
    sources: { stripe: 0, wix: 0, estimated: 0, unknown: 0 },
};

describe('member journey', () => {
    it('uses sign-up denominators with sufficient follow-up and separates the retention paths', () => {
        const journey = new MemberJourneyBuilder(
            users,
            history,
            Date.parse('2027-01-02'),
            new Map(),
        );
        journey.add({
            owner: 'active',
            requirementId: 'game',
            requirementCategory: 'Games',
            createdAt: '2026-12-05T00:00:00Z',
            previousCount: 0,
            newCount: 1,
            totalCount: 1,
        });
        journey.add({
            owner: 'starter',
            requirementId: 'late',
            createdAt: '2026-12-24T00:00:00Z',
            minutesSpent: 8,
        });
        journey.addStarter(users[1], [
            { name: 'Welcome', category: 'Welcome', doneAt: Date.parse('2026-12-04') },
            { name: 'Play', category: 'Games' },
        ]);
        const result = journey.build({
            firstPaidAt: new Map([['active', Date.parse('2026-12-08')]]),
            renewals: [],
        });
        const [december] = result.ratingGroups.all!;
        expect(december.conversion).toEqual({
            7: { eligible: 2, count: 1 },
            30: { eligible: 2, count: 1 },
            90: { eligible: 0, count: 0 },
        });
        expect(result.ratingGroups['1000-1500']?.[0].activation).toEqual({ count: 2, eligible: 2 });
        expect(result.ratingGroups['1500-2000']).toBeUndefined();
        expect(result.starterTasks['1000-1500']).toEqual(result.starterTasks.all);
        expect(december.activation).toEqual({ count: 2, eligible: 2 });
        expect(december.firstTasks).toEqual({ Games: 1, Welcome: 1 });
        expect(december.retention).toEqual({
            starter: { count: 1, eligible: 1 },
            other: { count: 0, eligible: 1 },
        });
        expect(result.starterTasks.all).toEqual([
            {
                name: 'Welcome',
                assigned: 1,
                eligible: 1,
                completed: 1,
                completedWithin7Days: 1,
                medianDays: 0,
            },
            {
                name: 'Play',
                assigned: 1,
                eligible: 1,
                completed: 0,
                completedWithin7Days: 0,
                medianDays: null,
            },
        ]);
    });
});
