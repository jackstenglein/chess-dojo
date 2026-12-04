import { describe, expect, it } from 'vitest';
import {
    LifetimeBuilder,
    normalizeUnit,
    ratingChange,
    StripeSubscription,
    subscriptionHistory,
} from './lifetime';
import { StatsUser } from './stats';
import { toEpochDay, UsageEntry } from './usage';

const now = new Date('2026-12-02T12:00:00Z');
const seconds = (date: string) => Date.parse(`${date}T12:00:00Z`) / 1000;
const day = toEpochDay;

const users: StatsUser[] = [
    {
        username: 'stripe1',
        createdAt: '2025-01-01T00:00:00Z',
        subscriptionStatus: 'SUBSCRIBED',
        paymentInfo: { customerId: 'cus_1' },
        ratingHistories: {
            FIDE: [
                { date: '2025-12-01T00:00:00Z', rating: 1500 },
                { date: '2026-03-01T00:00:00Z', rating: 1560 },
                { date: '2026-08-01T00:00:00Z', rating: 1700 },
                { date: '2026-11-01T00:00:00Z', rating: 1650 },
            ],
            CHESSCOM: [
                { date: '2026-02-01T00:00:00Z', rating: 1400 },
                { date: '2026-05-01T00:00:00Z', rating: 1350 },
            ],
        },
    },
    {
        username: 'wix1',
        createdAt: '2024-01-10T00:00:00Z',
        subscriptionStatus: 'CANCELED',
        paymentInfo: { customerId: 'WIX', updatedAt: '2024-03-10T00:00:00Z' },
    },
    {
        username: 'comp1',
        createdAt: '2024-01-10T00:00:00Z',
        subscriptionStatus: 'SUBSCRIBED',
        paymentInfo: { customerId: 'OVERRIDE' },
    },
    {
        username: 'lost1',
        createdAt: '2024-01-10T00:00:00Z',
        subscriptionStatus: 'CANCELED',
        paymentInfo: { customerId: 'cus_missing' },
    },
    { username: 'free1', createdAt: '2024-01-10T00:00:00Z', subscriptionStatus: 'NOT_SUBSCRIBED' },
];

const subscriptions: StripeSubscription[] = [
    // Subscribed Jan to June, then again from October.
    {
        customer: 'cus_old',
        username: 'stripe1',
        status: 'canceled',
        start: seconds('2026-01-01'),
        end: seconds('2026-06-30'),
    },
    { customer: 'cus_1', status: 'active', start: seconds('2026-10-01'), end: null },
    // Never paid.
    {
        customer: 'cus_1',
        status: 'incomplete_expired',
        start: seconds('2025-06-01'),
        end: seconds('2025-06-02'),
    },
    // Nobody's.
    { customer: 'cus_nobody', status: 'active', start: seconds('2026-01-01') },
];

describe('subscriptionHistory', () => {
    const history = subscriptionHistory(users, subscriptions, now);

    it('reads periods from Stripe by username, else by customer', () => {
        expect(history.periods.get('stripe1')).toEqual([
            { start: day('2026-01-01'), end: day('2026-06-30'), tier: 'BASIC' },
            { start: day('2026-10-01'), end: day('2026-12-02'), tier: 'BASIC' },
        ]);
    });

    it('estimates members who paid through Wix', () => {
        expect(history.periods.get('wix1')).toEqual([
            { start: day('2024-01-10'), end: day('2024-03-10'), tier: 'BASIC' },
        ]);
    });

    it('leaves out complimentary and free members, and counts those without dates', () => {
        expect(history.periods.has('comp1')).toBe(false);
        expect(history.periods.has('free1')).toBe(false);
        expect(history.periods.has('lost1')).toBe(false);
        expect(history.sources).toEqual({ stripe: 1, estimated: 1, unknown: 1 });
    });

    it('uses the Wix export in place of the estimates, matched by email', () => {
        const wixUsers = [
            { username: 'a', email: 'A@x.com', subscriptionStatus: 'SUBSCRIBED' },
            { username: 'b', wixEmail: 'b@x.com', subscriptionStatus: 'NOT_SUBSCRIBED' },
            { username: 'c', email: 'c@x.com', subscriptionStatus: 'NOT_SUBSCRIBED' },
        ] as never[];
        const withWix = subscriptionHistory(wixUsers, [], now, {
            exportedAt: '2026-11-01T00:00:00Z',
            subscriptions: [
                { email: 'a@x.com', status: 'Active', start: '5/2/2022', end: 'Unknown' },
                { email: 'B@x.com ', status: 'Canceled', start: '1/10/2023', end: '3/10/2023' },
                { email: 'b@x.com', status: 'Active', start: '6/1/2026', end: 'Unknown' },
                {
                    email: 'c@x.com',
                    status: 'Canceled',
                    start: '1/1/2024',
                    end: 'Unknown',
                    name: 'Training Program - Yearly',
                },
                { email: 'nobody@x.com', status: 'Active', start: '1/1/2024', end: 'Unknown' },
            ],
        });
        expect(withWix.periods.get('a')).toEqual([
            { start: day('2022-05-02'), end: day('2026-12-02'), tier: 'BASIC' },
        ]);
        expect(withWix.periods.get('b')).toEqual([
            { start: day('2023-01-10'), end: day('2023-03-10'), tier: 'BASIC' },
            { start: day('2026-06-01'), end: day('2026-11-01'), tier: 'BASIC' },
        ]);
        expect(withWix.periods.get('c')).toEqual([
            { start: day('2024-01-01'), end: day('2024-12-31'), tier: 'BASIC' },
        ]);
        expect(withWix.sources).toEqual({ stripe: 0, estimated: 0, unknown: 0, wix: 3 });
        expect(withWix.starts).toHaveLength(4);
    });

    it('joins overlapping subscriptions', () => {
        const joined = subscriptionHistory(
            users,
            [
                {
                    customer: 'cus_1',
                    status: 'canceled',
                    start: seconds('2026-01-01'),
                    end: seconds('2026-03-01'),
                },
                { customer: 'cus_1', status: 'active', start: seconds('2026-02-01') },
            ],
            now,
        );
        expect(joined.periods.get('stripe1')).toEqual([
            { start: day('2026-01-01'), end: day('2026-12-02'), tier: 'BASIC' },
        ]);
    });
});

describe('ratingChange', () => {
    const fide = users[0].ratingHistories?.FIDE ?? [];

    it('compares the rating at the start with the last one in the period', () => {
        // 1500 before Jan 1; 1560 is the last by June 30.
        expect(ratingChange(fide, { start: day('2026-01-01'), end: day('2026-06-30') })).toBe(60);
        // 1700 before Oct 1; 1650 by Dec 2.
        expect(ratingChange(fide, { start: day('2026-10-01'), end: day('2026-12-02') })).toBe(-50);
    });

    it('starts from the first rating in the period when there is none before', () => {
        const history = users[0].ratingHistories?.CHESSCOM ?? [];
        expect(ratingChange(history, { start: day('2026-01-01'), end: day('2026-06-30') })).toBe(
            -50,
        );
    });

    it('is unknown without two ratings to compare', () => {
        expect(
            ratingChange(fide, { start: day('2025-01-01'), end: day('2025-12-15') }),
        ).toBeUndefined();
        expect(ratingChange([], { start: 0, end: 10 })).toBeUndefined();
    });
});

describe('LifetimeBuilder', () => {
    const entry = (overrides: Partial<UsageEntry>): UsageEntry => ({
        owner: 'stripe1',
        requirementId: 'book',
        totalCount: 100,
        previousCount: 0,
        newCount: 20,
        minutesSpent: 60,
        date: '2026-02-01T00:00:00Z',
        ...overrides,
    });

    it('adds up what members did while subscribed', () => {
        const builder = new LifetimeBuilder(
            subscriptionHistory(users, subscriptions, now),
            new Map([['book', ' Pages']]),
            now,
        );
        [
            entry({}),
            // Finishes the book.
            entry({
                previousCount: 20,
                newCount: 100,
                minutesSpent: 30,
                date: '2026-03-01T00:00:00Z',
            }),
            // Its own unit wins over the task's.
            entry({
                requirementId: 'tactics',
                progressBarSuffix: 'Exercises',
                totalCount: 50,
                newCount: 10,
                date: '2026-11-01T00:00:00Z',
            }),
            entry({ requirementId: 'Graduation', minutesSpent: 0, date: '2026-04-01T00:00:00Z' }),
            // Not subscribed in August.
            entry({ date: '2026-08-01T00:00:00Z' }),
            entry({ requirementId: 'Graduation', date: '2026-08-01T00:00:00Z' }),
            // Never subscribed.
            entry({ owner: 'free1' }),
            // Wix estimate.
            entry({ owner: 'wix1', date: '2024-02-01T00:00:00Z', minutesSpent: 15 }),
        ].forEach((e) => builder.add(e));
        users.forEach((user) => builder.addRatings(user));

        const totals = builder.build();
        expect(totals).toMatchObject({
            members: 2,
            minutes: 60 + 30 + 60 + 15,
            tasksCompleted: 1,
            graduations: 1,
            units: { Pages: 120, Exercises: 10 },
            // FIDE +60 and -50, Chess.com -50.
            ratingPoints: -40,
            ratingBySystem: { FIDE: 10, CHESSCOM: -50 },
            ratingMembers: 1,
            sources: { stripe: 1, estimated: 1, unknown: 1 },
        });
        expect(totals.memberDays).toBe(181 + 63 + 61);
    });
});

describe('normalizeUnit', () => {
    it('trims and capitalizes', () => {
        expect(normalizeUnit(' Pages')).toBe('Pages');
        expect(normalizeUnit('chapters')).toBe('Chapters');
        expect(normalizeUnit(undefined)).toBe('');
    });
});
