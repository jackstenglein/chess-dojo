import { describe, expect, it } from 'vitest';
import { usageEngagement } from './engagement';
import { AccountKind } from './stats';
import { decodeFacts, encodeFacts, toEpochDay, UsageEntry, UsageFactsBuilder } from './usage';

// Wednesday. The last full day is Tuesday 2026-12-01; its week began Monday 2026-11-30.
const now = new Date('2026-12-02T12:00:00Z');

const kinds = new Map<string, AccountKind>([
    ['free1', 'free'],
    ['free2', 'churned'],
    ['paid1', 'paying'],
    ['quiet', 'free'],
]);

const created = new Map<string, number>([
    ['free1', toEpochDay('2026-10-05')],
    ['free2', toEpochDay('2026-10-20')],
    ['paid1', toEpochDay('2026-10-10')],
    ['quiet', toEpochDay('2026-10-11')],
]);

const log = (owner: string, date: string, minutesSpent = 30): UsageEntry => ({
    owner,
    id: `${date}_${owner}`,
    requirementId: 'tactics',
    minutesSpent,
    date: `${date}T00:00:00Z`,
});

const entries: UsageEntry[] = [
    // free1: active in its first week, in November (month 2) and twice this week.
    log('free1', '2026-10-06', 20),
    log('free1', '2026-11-10', 60),
    log('free1', '2026-11-30', 30),
    log('free1', '2026-11-30', 15),
    log('free1', '2026-12-01', 45),
    // free2: last week only.
    log('free2', '2026-11-24', 10),
    // paid1: last week and this week.
    log('paid1', '2026-11-25', 100),
    log('paid1', '2026-12-01', 200),
    // Today is not over, so it is left out.
    log('paid1', '2026-12-02', 500),
];

function build(list = entries) {
    const builder = new UsageFactsBuilder(kinds, [], [], now, created);
    list.forEach((e) => builder.add(e));
    return builder.build();
}

describe('usageEngagement', () => {
    const engagement = usageEngagement(build());
    const week = (key: string) => engagement.weeks.find((w) => w.key === key);

    it('ends on the last full day', () => {
        expect(engagement.endDay).toBe('2026-12-01');
        expect(engagement.days.at(-1)?.key).toBe('2026-12-01');
        expect(engagement.weeks.at(-1)?.key).toBe('2026-11-30');
        expect(engagement.months.at(-1)?.key).toBe('2026-12');
        expect(engagement.months[0].key).toBe('2026-10');
    });

    it('counts each member once a year', () => {
        expect(engagement.years).toHaveLength(1);
        expect(engagement.years?.[0]).toMatchObject({ key: '2026' });
        expect(engagement.years?.[0].free.active).toBe(2);
        expect(engagement.years?.[0].paid.active).toBe(1);
    });

    it('counts active members and minutes, free and paid apart', () => {
        const row = week('2026-11-30');
        expect(row?.free).toMatchObject({ active: 1, minutes: 90, medianMinutes: 90 });
        expect(row?.paid).toMatchObject({ active: 1, minutes: 200, medianMinutes: 200 });
        expect(row?.medianMinutes).toBe(145);
    });

    it('buckets members by how many days they were active', () => {
        const row = week('2026-11-30');
        // free1 was active on two days: the 2-3 days bucket.
        expect(row?.free.days).toEqual([0, 1, 0]);
        expect(row?.free.activeDays).toBe(2);
        expect(row?.paid.days).toEqual([1, 0, 0]);
    });

    it('splits active members into new, returning and back after a gap', () => {
        const last = week('2026-11-23');
        expect(last?.free).toMatchObject({ fresh: 1, returning: 0, back: 0 });
        expect(last?.paid).toMatchObject({ fresh: 1, returning: 0, back: 0 });

        const current = week('2026-11-30');
        // free1 was last active the week of Nov 9; paid1 was active last week.
        expect(current?.free).toMatchObject({ fresh: 0, returning: 0, back: 1 });
        expect(current?.paid).toMatchObject({ fresh: 0, returning: 1, back: 0 });
        // free2 was active last week and not this week.
        expect(current?.free.lapsed).toBe(1);
        expect(current?.paid.lapsed).toBe(0);
        // free1 went quiet after the week of Nov 9.
        expect(week('2026-11-16')?.free.lapsed).toBe(1);
    });

    it('measures retention by sign-up month, counting accounts that never logged', () => {
        expect(engagement.retention).toHaveLength(1);
        const [october] = engagement.retention;
        expect(october.month).toBe('2026-10');
        expect(october.free.members).toBe(3);
        expect(october.paid.members).toBe(1);
        // First week: free1 logged the day after signing up. Month 2 (days 30-59) has
        // not passed for everyone who signed up in October, and neither have the rest.
        expect(october.free.active).toEqual([1, null, null, null, null]);
        expect(october.paid.active).toEqual([0, null, null, null, null]);
    });

    it('fills later windows once they have passed', () => {
        const later = new Date('2027-01-15T12:00:00Z');
        const builder = new UsageFactsBuilder(kinds, [], [], later, created);
        entries.forEach((e) => builder.add(e));
        const [october] = usageEngagement(builder.build()).retention;
        // Month 2: free1 (Nov 10 and Nov 30) and free2 (Nov 24); paid1 (Nov 25).
        expect(october.free.active).toEqual([1, 2, null, null, null]);
        expect(october.paid.active).toEqual([0, 1, null, null, null]);
    });

    it('survives the facts being written and read back', () => {
        const facts = build();
        expect(decodeFacts(encodeFacts(facts))).toEqual(facts);
        expect(usageEngagement(decodeFacts(encodeFacts(facts)))).toEqual(engagement);
    });

    it('returns nothing without activity', () => {
        const empty = usageEngagement(build([]));
        expect(empty.days).toEqual([]);
        expect(empty.weeks).toEqual([]);
        expect(empty.months).toEqual([]);
        expect(empty.years).toEqual([]);
    });
});
