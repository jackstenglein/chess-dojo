import type Stripe from 'stripe';
import { describe, expect, it } from 'vitest';
import { readFirstPayments, readPaymentAnalytics } from './firstPayments';
import { StatsUser } from './stats';

const users: StatsUser[] = [
    {
        username: 'one',
        createdAt: '2026-01-01T12:00:00Z',
        paymentInfo: { customerId: 'cus_current' },
    },
    {
        username: 'two',
        createdAt: '2026-01-01T00:00:00Z',
        paymentInfo: { customerId: 'OVERRIDE', preservedCustomerId: 'cus_two' },
    },
    { username: 'three', createdAt: '2025-01-01T00:00:00Z', email: 'former@example.com' },
    { username: 'four', createdAt: '2026-02-01T00:00:00Z' },
    { username: 'five', createdAt: '2026-01-01T00:00:00Z' },
];

function invoice(date: string, customer: string, tier: string, username?: string) {
    return {
        subscription: 'sub_1',
        amount_paid: 1000,
        billing_reason: 'subscription_create',
        status_transitions: { paid_at: Date.parse(date) / 1000 },
        customer,
        subscription_details: { metadata: { username } },
        lines: {
            data: [
                {
                    subscription: 'sub_1',
                    type: 'subscription',
                    amount: 1000,
                    price: { recurring: { interval: 'month' }, metadata: { tier } },
                },
            ],
        },
    };
}

function stripeWith(...invoices: unknown[]): Stripe {
    return { invoices: { list: () => invoices } } as unknown as Stripe;
}

describe('first subscription payments', () => {
    it('uses the first paid invoice across customers, including the first charge after a free trial', async () => {
        const stripe = stripeWith(
            invoice('2026-02-07T00:00:00Z', 'cus_current', 'GAME_REVIEW'),
            { ...invoice('2026-01-01T12:01:00Z', 'cus_old', 'GAME_REVIEW', 'one'), amount_paid: 0 },
            {
                ...invoice('2026-01-02T12:00:00Z', 'cus_old', 'LECTURE', 'one'),
                billing_reason: 'subscription_cycle',
            },
            invoice('2026-01-08T00:00:00Z', 'cus_two', 'BASIC'),
            invoice('2026-01-09T00:00:00Z', 'cus_five', 'BASIC', 'five'),
        );
        const [january, later] = await readFirstPayments(
            stripe,
            users,
            undefined,
            new Date('2026-03-01'),
        );
        expect(later).toBeUndefined();
        expect(january.month).toBe('2026-01');
        expect(january.all).toEqual({
            count: 3,
            averageDays: 16 / 3,
            medianDays: 7,
            withinDays: { 1: 1, 7: 2, 30: 3, 90: 3 },
            withinMonths: { 6: 3, 12: 3, 24: 3 },
        });
        expect(january.tiers.LECTURE?.averageDays).toBe(1);
        expect(january.tiers.BASIC?.medianDays).toBe(7.5);
        expect(january.tiers.GAME_REVIEW).toBeUndefined();
    });

    it('uses calendar anniversaries for longer windows, including shorter months and leap days', async () => {
        const accounts = [
            { username: 'six', createdAt: '2025-08-31T12:00:00Z' },
            { username: 'twelve', createdAt: '2025-02-28T12:00:00Z' },
            { username: 'twoYears', createdAt: '2024-02-29T12:00:00Z' },
            { username: 'overTwoYears', createdAt: '2024-02-29T11:59:59Z' },
        ];
        const stripe = stripeWith(
            ...accounts.map(({ username }) =>
                invoice('2026-02-28T12:00:00Z', `cus_${username}`, 'BASIC', username),
            ),
        );
        const [february] = await readFirstPayments(
            stripe,
            accounts,
            undefined,
            new Date('2026-03-01'),
        );
        expect(february.all.count).toBe(4);
        expect(february.all.withinMonths).toEqual({ 6: 1, 12: 2, 24: 3 });
        expect(february.tiers.BASIC?.withinMonths).toEqual(february.all.withinMonths);
    });

    it('uses the paid plan line to identify the account and tier on a mixed invoice', async () => {
        const firstPayment = invoice('2026-02-02T00:00:00Z', 'cus_old', 'LECTURE');
        const paidPlan = {
            ...firstPayment.lines.data[0],
            metadata: { username: 'one', originalTier: 'LECTURE' },
            price: { recurring: { interval: 'month' }, metadata: {} },
        };
        const freePlan = {
            ...firstPayment.lines.data[0],
            discount_amounts: [{ amount: 1000 }],
        };
        const stripe = stripeWith(invoice('2026-03-02T00:00:00Z', 'cus_current', 'GAME_REVIEW'), {
            ...firstPayment,
            lines: { data: [freePlan, paidPlan] },
        });

        const months = await readFirstPayments(stripe, users, undefined, new Date('2026-04-01'));
        expect(months.map((month) => month.month)).toEqual(['2026-02']);
        expect(months[0].tiers.LECTURE?.count).toBe(1);
        expect(months[0].all.medianDays).toBe(31.5);
    });

    it('classifies mature first renewals by due month and separates cancellation from payment issues', async () => {
        const dueAt = Date.parse('2026-03-01');
        const firstInvoice = (username: string) => {
            const source = invoice('2026-02-01', `cus_${username}`, 'LECTURE', username);
            return {
                ...source,
                status: 'paid',
                subscription: `sub_${username}`,
                lines: {
                    data: [
                        {
                            ...source.lines.data[0],
                            period: { start: Date.parse('2026-02-01') / 1000, end: dueAt / 1000 },
                            price: {
                                recurring: { interval: 'month', interval_count: 1 },
                                metadata: { tier: 'LECTURE' },
                            },
                        },
                    ],
                },
            };
        };
        const renewal = (username: string, paid: boolean) => {
            const first = firstInvoice(username);
            return {
                ...first,
                status: paid ? 'paid' : 'open',
                billing_reason: 'subscription_cycle',
                amount_paid: paid ? 1000 : 0,
                attempt_count: 1,
                status_transitions: { paid_at: paid ? dueAt / 1000 : null },
                lines: {
                    data: [
                        {
                            ...first.lines.data[0],
                            period: { start: dueAt / 1000, end: Date.parse('2026-04-01') / 1000 },
                        },
                    ],
                },
            };
        };
        const accounts = ['renewed', 'failed', 'canceled', 'other'].map((username) => ({
            username,
            createdAt: '2026-01-01',
        }));
        const stripe = {
            invoices: {
                list: () => [
                    renewal('renewed', true),
                    renewal('failed', false),
                    ...accounts.map(({ username }) => firstInvoice(username)),
                ],
            },
        } as unknown as Stripe;
        const canceled = new Map([
            [
                'sub_canceled',
                {
                    at: dueAt,
                    reason: 'cancellation_requested' as const,
                },
            ],
        ]);
        const immature = await readPaymentAnalytics(
            stripe,
            accounts,
            undefined,
            new Date('2026-03-10'),
            canceled,
        );
        expect(immature.renewals).toEqual([]);
        const mature = await readPaymentAnalytics(
            stripe,
            accounts,
            undefined,
            new Date('2026-03-20'),
            canceled,
        );
        expect(mature.renewals).toEqual([
            {
                month: '2026-03',
                interval: 'month',
                tier: 'LECTURE',
                renewed: 1,
                failed: 1,
                canceled: 1,
                other: 1,
            },
        ]);
        expect(mature.firstPaidAt.get('renewed')).toBe(Date.parse('2026-02-01'));
    });

    it('excludes known historical Wix subscribers and payments predating account creation', async () => {
        const stripe = stripeWith(
            invoice('2026-02-07T00:00:00Z', 'cus_three', 'BASIC', 'three'),
            invoice('2026-03-07T00:00:00Z', 'cus_four', 'BASIC', 'four'),
            invoice('2026-01-31T23:59:59Z', 'cus_four', 'BASIC', 'four'),
        );
        const wix = {
            exportedAt: '2026-03-01',
            subscriptions: [
                {
                    email: 'Former@example.com',
                    start: '6/1/2025',
                    end: 'Unknown',
                    status: 'Canceled',
                },
            ],
        };
        await expect(
            readFirstPayments(stripe, users, wix, new Date('2026-04-01')),
        ).resolves.toEqual([]);
    });
});
