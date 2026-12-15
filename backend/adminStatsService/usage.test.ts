import { describe, expect, it } from 'vitest';
import { AccountKind } from './stats';
import {
    decodeFacts,
    emptyUsage,
    encodeFacts,
    endOfLastFullDay,
    periodKey,
    queryUsage,
    toEpochDay,
    UsageEntry,
    UsageFactsBuilder,
    UsageQuery,
    UsageRequirement,
} from './usage';

const now = new Date('2026-12-02T12:00:00Z');
const cohorts = ['0-300', '300-400', '400-500'];

const kinds = new Map<string, AccountKind>([
    ['free1', 'free'],
    ['free2', 'free'],
    ['paid1', 'paying'],
    ['comp1', 'complimentary'],
]);

const requirements: UsageRequirement[] = [
    { id: 'tactics', name: 'Polgar Mates', category: 'Tactics', counts: { '0-300': 10 } },
    {
        id: 'games',
        name: 'Play Classical',
        category: 'Games + Analysis',
        counts: { ALL_COHORTS: 1 },
    },
    { id: 'endgame', name: 'Endgame Study', category: 'Endgame', counts: { '300-400': 5 } },
];

const entry = (overrides: Partial<UsageEntry>): UsageEntry => ({
    owner: 'free1',
    id: '2026-12-01_abc',
    requirementId: 'tactics',
    requirementName: 'Polgar Mates',
    requirementCategory: 'Tactics',
    isCustomRequirement: false,
    cohort: '0-300',
    totalCount: 10,
    previousCount: 0,
    newCount: 5,
    dojoPoints: 1.5,
    minutesSpent: 30,
    date: '2026-12-01T00:00:00Z',
    createdAt: '2026-12-01T10:00:00Z',
    ...overrides,
});

const entries: UsageEntry[] = [
    // Monday 2026-11-30 is the start of the current week.
    entry({}),
    entry({ previousCount: 5, newCount: 10, date: '2026-12-02T00:00:00Z' }),
    entry({ owner: 'free2', date: '2026-11-25T00:00:00Z', minutesSpent: 10, dojoPoints: 0.5 }),
    entry({
        owner: 'paid1',
        requirementId: 'games',
        requirementName: 'Play Classical',
        requirementCategory: 'Games + Analysis',
        cohort: '300-400',
        totalCount: 1,
        previousCount: 0,
        newCount: 1,
        minutesSpent: 90,
        dojoPoints: 2,
    }),
    entry({
        owner: 'paid1',
        requirementId: 'uuid-1',
        requirementName: 'Play Blitz',
        requirementCategory: 'Non-Dojo',
        isCustomRequirement: true,
        cohort: '300-400',
        totalCount: 1,
        minutesSpent: 20,
        dojoPoints: 0,
    }),
    entry({
        owner: 'free1',
        requirementId: 'uuid-2',
        requirementName: ' play blitz ',
        requirementCategory: 'Non-Dojo',
        isCustomRequirement: true,
        totalCount: 1,
        minutesSpent: 15,
        dojoPoints: 0,
        date: '2025-06-10T00:00:00Z',
    }),
    // Left out: not task progress, a deleted account, a date that cannot be right.
    entry({ requirementId: 'GameSubmission' }),
    entry({ requirementId: 'Graduation' }),
    entry({ owner: 'deleted' }),
    entry({ date: '2099-01-01T00:00:00Z' }),
];

function build(list = entries) {
    const builder = new UsageFactsBuilder(kinds, cohorts, requirements, now);
    list.forEach((e) => builder.add(e));
    return { builder, facts: builder.build() };
}

const query = (overrides: Partial<UsageQuery> = {}): UsageQuery => ({
    period: 'week',
    tier: 'all',
    cohort: '',
    window: 'all',
    ...overrides,
});

describe('periodKey', () => {
    it('returns the day, its Monday, month and year', () => {
        const day = toEpochDay('2026-12-02'); // a Wednesday
        expect(periodKey(day, 'day')).toBe('2026-12-02');
        expect(periodKey(day, 'week')).toBe('2026-11-30');
        expect(periodKey(toEpochDay('2026-11-30'), 'week')).toBe('2026-11-30');
        expect(periodKey(toEpochDay('2026-11-29'), 'week')).toBe('2026-11-23');
        expect(periodKey(day, 'month')).toBe('2026-12');
        expect(periodKey(day, 'year')).toBe('2026');
    });
});

describe('endOfLastFullDay', () => {
    it('ends at the last moment of the day before', () => {
        expect(endOfLastFullDay(new Date('2026-12-15T00:15:00Z')).toISOString()).toBe(
            '2026-12-14T23:59:59.999Z',
        );
        expect(endOfLastFullDay(new Date('2026-12-15T00:00:00Z')).toISOString()).toBe(
            '2026-12-14T23:59:59.999Z',
        );
    });
});

describe('UsageFactsBuilder', () => {
    it('keeps task progress and skips the rest', () => {
        const { builder, facts } = build();
        expect(facts.rows).toBe(6);
        expect(builder.skipped).toBe(4);
        expect(facts.userKinds.length).toBe(3);
        // Sorted by day.
        expect([...facts.day]).toEqual([...facts.day].sort((a, b) => a - b));
    });

    it('groups custom tasks by category and name', () => {
        const { facts } = build();
        const custom = facts.tasks.filter((t) => t.custom);
        expect(custom).toHaveLength(1);
        expect(custom[0].name).toBe('Play Blitz');
    });

    it('treats old Non-Dojo entries without the custom flag as custom', () => {
        const { facts } = build([
            entry({
                requirementId: 'old',
                requirementName: 'Old',
                requirementCategory: 'Non-Dojo',
                isCustomRequirement: undefined,
            }),
        ]);
        expect(facts.tasks.find((t) => t.name === 'Old')?.custom).toBe(true);
    });

    it('survives being written and read back', () => {
        const { facts } = build();
        const decoded = decodeFacts(encodeFacts(facts));
        expect(decoded).toEqual(facts);
        expect(queryUsage(decoded, query(), now)).toEqual(queryUsage(facts, query(), now));
    });

    it('leaves out days after the build counts through', () => {
        const through = endOfLastFullDay(new Date('2026-12-15T00:15:00Z'));
        const builder = new UsageFactsBuilder(kinds, cohorts, requirements, through);
        builder.add(entry({ date: '2026-12-14T23:00:00Z' }));
        builder.add(entry({ date: '2026-12-15T00:05:00Z' }));
        const facts = builder.build();
        expect(facts.rows).toBe(1);
        expect(facts.startDay + facts.day[0]).toBe(toEpochDay('2026-12-14'));
    });

    it('builds with no entries', () => {
        const { facts } = build([]);
        const usage = queryUsage(decodeFacts(encodeFacts(facts)), query(), now);
        expect(usage.window.total.all.updates).toBe(0);
        expect(usage.firstDay).toBe('');
    });
});

describe('queryUsage', () => {
    const { facts } = build();

    it('totals everything overall, split into Dojo and custom tasks', () => {
        const { total } = queryUsage(facts, query(), now).window;
        expect(total.all).toEqual({
            members: 3,
            updates: 6,
            completed: 4,
            minutes: 195,
            points: 5.5,
        });
        expect(total.dojo).toEqual({
            members: 3,
            updates: 4,
            completed: 2,
            minutes: 160,
            points: 5.5,
        });
        expect(total.custom).toEqual({
            members: 2,
            updates: 2,
            completed: 2,
            minutes: 35,
            points: 0,
        });
    });

    it('lists each period up to now, with empty ones', () => {
        const { periods, firstDay } = queryUsage(facts, query(), now);
        expect(firstDay).toBe('2025-06-10');
        expect(periods[0].key).toBe('2025-06-09');
        expect(periods.at(-1)?.key).toBe('2026-11-30');
        expect(periods.at(-1)?.all).toMatchObject({ members: 2, updates: 4, minutes: 170 });
        expect(periods.at(-2)?.all).toMatchObject({ members: 1, updates: 1, minutes: 10 });
        expect(periods.at(-3)?.all.updates).toBe(0);

        const years = queryUsage(facts, query({ period: 'year' }), now).periods;
        expect(years.map((y) => [y.key, y.all.updates])).toEqual([
            ['2025', 1],
            ['2026', 5],
        ]);
        const days = queryUsage(facts, query({ period: 'day' }), now).periods;
        expect(days).toHaveLength(120);
        expect(days.at(-1)?.key).toBe('2026-12-02');
        expect(days.at(-1)?.all.updates).toBe(1);
    });

    it('counts a member once per period however often they log', () => {
        const months = queryUsage(facts, query({ period: 'month', tier: 'free' }), now).periods;
        expect(months.at(-1)).toMatchObject({ key: '2026-12', all: { members: 1, updates: 2 } });
        expect(months.at(-2)).toMatchObject({ key: '2026-11', all: { members: 1, updates: 1 } });
    });

    it('gives each period its kinds of member and categories', () => {
        const weeks = queryUsage(facts, query({ tier: 'free' }), now).periods;
        // Every kind, whatever kind was asked for.
        expect(weeks.at(-1)?.tiers).toEqual({
            free: { members: 1, minutes: 60 },
            paying: { members: 1, minutes: 110 },
            churned: { members: 0, minutes: 0 },
            complimentary: { members: 0, minutes: 0 },
        });
        // Only the kind asked for.
        expect(weeks.at(-1)?.categories).toEqual({ Tactics: 60 });
        expect(weeks.at(-3)?.categories).toEqual({});

        const all = queryUsage(facts, query(), now).periods;
        expect(all.at(-1)?.categories).toEqual({
            Tactics: 60,
            'Games + Analysis': 90,
            'Non-Dojo': 20,
        });
    });

    it('filters by kind of member', () => {
        const free = queryUsage(facts, query({ tier: 'free' }), now).window;
        expect(free.total.all).toMatchObject({ members: 2, updates: 4, minutes: 85 });
        // The breakdown by kind ignores the filter.
        expect(free.tiers.map((t) => [t.name, t.all.members])).toEqual([
            ['free', 2],
            ['paying', 1],
            ['churned', 0],
            ['complimentary', 0],
        ]);
        // The breakdown by cohort follows it.
        expect(free.cohorts.map((c) => [c.name, c.all.updates])).toEqual([
            ['0-300', 4],
            ['300-400', 0],
            ['400-500', 0],
        ]);
    });

    it('filters by cohort', () => {
        const usage = queryUsage(facts, query({ cohort: '300-400' }), now).window;
        expect(usage.total.all).toMatchObject({ members: 1, updates: 2, minutes: 110 });
        expect(usage.cohorts.map((c) => c.all.updates)).toEqual([4, 2, 0]);
        expect(usage.tiers.map((t) => t.all.updates)).toEqual([0, 2, 0, 0]);
    });

    it('breaks down one window', () => {
        const usage = queryUsage(facts, query({ window: '2026-11-23' }), now).window;
        expect(usage.key).toBe('2026-11-23');
        expect(usage.total.all).toMatchObject({ members: 1, updates: 1, minutes: 10 });
        expect(usage.categories.map((c) => c.name)).toEqual(['Tactics']);
    });

    it('falls back to overall for a window that is not a period', () => {
        expect(queryUsage(facts, query({ window: '2026-11' }), now).window.key).toBe('all');
    });

    it('breaks down by category, most minutes first', () => {
        const { categories } = queryUsage(facts, query(), now).window;
        expect(categories.map((c) => [c.name, c.all.minutes, c.all.members])).toEqual([
            ['Games + Analysis', 90, 1],
            ['Tactics', 70, 2],
            ['Non-Dojo', 35, 2],
        ]);
        expect(categories[2].custom.updates).toBe(2);
        expect(categories[2].dojo.updates).toBe(0);
    });

    it('ranks the most and least popular tasks', () => {
        const usage = queryUsage(facts, query(), now).window;
        expect(usage.topTasks.map((t) => [t.name, t.members, t.updates])).toEqual([
            ['Polgar Mates', 2, 3],
            ['Play Classical', 1, 1],
        ]);
        expect(usage.bottomTasks.map((t) => [t.name, t.members])).toEqual([
            ['Endgame Study', 0],
            ['Play Classical', 1],
            ['Polgar Mates', 2],
        ]);
        expect(usage.topCustomTasks.map((t) => [t.name, t.members, t.minutes])).toEqual([
            ['Play Blitz', 2, 35],
        ]);
        expect(usage.dojoTasks).toBe(3);
        expect(usage.dojoTasksUsed).toBe(2);
    });

    it('only calls tasks open to the cohort least popular', () => {
        const usage = queryUsage(facts, query({ cohort: '0-300' }), now).window;
        expect(usage.bottomTasks.map((t) => t.name)).toEqual(['Play Classical', 'Polgar Mates']);
        expect(usage.dojoTasks).toBe(2);
    });
});

describe('emptyUsage', () => {
    it('has no build time', () => {
        expect(emptyUsage(query()).builtAt).toBeNull();
    });
});
