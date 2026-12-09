import {
    ADMIN_CONVERSION_DAYS,
    ADMIN_CONVERSION_MONTHS,
    ADMIN_PAID_TIERS,
    AdminFirstPaymentMetrics,
    AdminFirstPaymentMonth,
    AdminJourneyRenewal,
    AdminPaidTier,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import type Stripe from 'stripe';
import { toPaidTier, wixDay, WixExport } from './lifetime';
import { starterGroupOf } from './starterProgress';
import { StatsUser } from './stats';

const DAY_MS = 86_400_000;

interface Payment {
    paidAt: number;
    tier: AdminPaidTier;
    subscription: string;
    dueAt: number;
    interval?: 'month' | 'year';
}

export interface SubscriptionEnd {
    at: number;
    reason?: Stripe.Subscription.CancellationDetails.Reason | null;
}

interface PaymentTiming {
    createdAt: number;
    paidAt: number;
}

/** Keeps the UTC time of day and clamps to the last day of shorter months. */
export function monthDeadline(createdAt: number, months: number): number {
    const date = new Date(createdAt);
    const day = date.getUTCDate();
    date.setUTCMonth(date.getUTCMonth() + months + 1, 0);
    date.setUTCDate(Math.min(day, date.getUTCDate()));
    return date.getTime();
}

function metrics(payments: PaymentTiming[]): AdminFirstPaymentMetrics {
    const sorted = payments.map(({ paidAt, createdAt }) => (paidAt - createdAt) / DAY_MS);
    sorted.sort((a, b) => a - b);
    const count = sorted.length;
    const mid = Math.floor(count / 2);
    const withinDays: AdminFirstPaymentMetrics['withinDays'] = { 1: 0, 7: 0, 30: 0, 90: 0 };
    for (const threshold of ADMIN_CONVERSION_DAYS) {
        withinDays[threshold] = sorted.filter((days) => days <= threshold).length;
    }
    const withinMonths = { 6: 0, 12: 0, 24: 0 };
    for (const threshold of ADMIN_CONVERSION_MONTHS) {
        withinMonths[threshold] = payments.filter(
            ({ paidAt, createdAt }) => paidAt <= monthDeadline(createdAt, threshold),
        ).length;
    }
    return {
        count,
        averageDays: sorted.reduce((sum, days) => sum + days, 0) / count,
        medianDays: count % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid],
        withinDays,
        withinMonths,
    };
}

/** Scans paid invoices before picking the earliest payment for each account. A first
 * positive payment can arrive on a recurring invoice after a free trial or promotion.
 */
export async function readPaymentAnalytics(
    stripe: Stripe,
    users: StatsUser[],
    wix: WixExport | undefined,
    now: Date,
    subscriptionEnds?: ReadonlyMap<string, SubscriptionEnd>,
): Promise<{
    months: AdminFirstPaymentMonth[];
    firstPaidAt: Map<string, number>;
    renewals: AdminJourneyRenewal[];
}> {
    const byUsername = new Map(users.map((user) => [user.username, user]));
    const byCustomer = new Map<string, StatsUser>();
    for (const user of users) {
        for (const id of [user.paymentInfo?.customerId, user.paymentInfo?.preservedCustomerId]) {
            if (id?.startsWith('cus_')) byCustomer.set(id, user);
        }
    }

    const first = new Map<StatsUser, Payment>();
    const cycles = new Map<string, { paidAt: number; attempted: boolean }>();
    for await (const invoice of stripe.invoices.list(
        subscriptionEnds ? { limit: 100 } : { status: 'paid', limit: 100 },
    )) {
        const subscription =
            typeof invoice.subscription === 'string'
                ? invoice.subscription
                : invoice.subscription?.id;
        const paidAt = (invoice.status_transitions.paid_at ?? 0) * 1000;
        if (subscriptionEnds && subscription && invoice.billing_reason === 'subscription_cycle') {
            const charge = invoice.lines.data.find(
                (line) => line.type === 'subscription' && !line.proration,
            );
            const start = charge?.period?.start;
            const key = `${subscription}:${start}`;
            const cycle = cycles.get(key);
            const successful = invoice.status === 'paid' && !invoice.paid_out_of_band;
            if (start)
                cycles.set(key, {
                    paidAt: Math.min(
                        cycle?.paidAt ?? Infinity,
                        successful && paidAt > 0 ? paidAt : Infinity,
                    ),
                    attempted:
                        !!cycle?.attempted ||
                        (invoice.attempt_count > 0 &&
                            (invoice.status === 'open' || invoice.status === 'uncollectible')),
                });
        }
        if (
            !subscription ||
            invoice.paid_out_of_band ||
            invoice.amount_paid <= 0 ||
            paidAt <= 0 ||
            paidAt > now.getTime()
        )
            continue;

        const customer =
            typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id;
        const metadata = invoice.subscription_details?.metadata;

        const isPaidPlan = (line: Stripe.InvoiceLineItem) =>
            !!line.subscription &&
            !!line.price?.recurring &&
            line.amount >
                (line.discount_amounts ?? []).reduce((sum, discount) => sum + discount.amount, 0);
        let plan = invoice.lines.data.find(isPaidPlan);
        if (!plan && invoice.lines.has_more) {
            for await (const line of stripe.invoices.listLineItems(invoice.id, { limit: 100 })) {
                if (isPaidPlan(line)) {
                    plan = line;
                    break;
                }
            }
        }
        if (!plan) continue;
        const user =
            byUsername.get(metadata?.username ?? '') ??
            byUsername.get(plan.metadata?.username ?? '') ??
            (customer && byCustomer.get(customer));
        if (!user || (first.get(user)?.paidAt ?? Infinity) <= paidAt) continue;
        const recurring = plan.price?.recurring;
        first.set(user, {
            paidAt,
            subscription,
            dueAt: (plan.period?.end ?? 0) * 1000,
            interval:
                recurring?.interval_count === 1 &&
                (recurring.interval === 'month' || recurring.interval === 'year')
                    ? recurring.interval
                    : undefined,
            tier: toPaidTier(
                plan.price?.metadata.tier ?? metadata?.originalTier ?? plan.metadata?.originalTier,
            ),
        });
    }

    // Wix has subscription start dates. Use them to identify known prior
    // subscribers without using those dates as successful payment timestamps.
    const wixStarts = new Map<string, number>();
    for (const subscription of wix?.subscriptions ?? []) {
        const start = wixDay(subscription.start) * DAY_MS;
        if (!Number.isFinite(start)) continue;
        const email = subscription.email.trim().toLowerCase();
        wixStarts.set(email, Math.min(wixStarts.get(email) ?? Infinity, start));
    }

    const months = new Map<string, Record<AdminPaidTier, PaymentTiming[]>>();
    const firstPaidAt = new Map<string, number>();
    const renewals = new Map<string, AdminJourneyRenewal>();
    for (const [user, { paidAt, tier, subscription, dueAt, interval }] of first) {
        const createdAt = Date.parse(user.createdAt ?? '');
        if (
            !Number.isFinite(createdAt) ||
            paidAt < createdAt ||
            user.paymentInfo?.customerId === 'WIX'
        )
            continue;
        const paidThroughWix = [user.email, user.wixEmail].some(
            (email) => email && (wixStarts.get(email.trim().toLowerCase()) ?? Infinity) <= paidAt,
        );
        if (paidThroughWix) continue;
        firstPaidAt.set(user.username, paidAt);
        const deadline = dueAt + 14 * DAY_MS;
        if (subscriptionEnds && interval && dueAt > paidAt && deadline <= now.getTime()) {
            const month = new Date(dueAt).toISOString().slice(0, 7);
            const ratingGroup = starterGroupOf(user.dojoCohort);
            const key = `${month}:${tier}:${interval}:${ratingGroup ?? ''}`;
            const row = renewals.get(key) ?? {
                month,
                ratingGroup,
                tier,
                interval,
                renewed: 0,
                canceled: 0,
                failed: 0,
                other: 0,
            };
            const cycle = cycles.get(`${subscription}:${dueAt / 1000}`);
            const end = subscriptionEnds.get(subscription);
            const ended = end && end.at <= deadline;
            if (cycle && cycle.paidAt <= deadline) row.renewed++;
            else if (cycle?.attempted || (ended && end.reason === 'payment_failed')) row.failed++;
            else if (ended && end.reason === 'cancellation_requested') row.canceled++;
            else row.other++;
            renewals.set(key, row);
        }
        const key = new Date(paidAt).toISOString().slice(0, 7);
        let month = months.get(key);
        if (!month) {
            month = { BASIC: [], LECTURE: [], GAME_REVIEW: [] };
            months.set(key, month);
        }
        month[tier].push({ paidAt, createdAt });
    }

    const paymentMonths = [...months.keys()].sort().map((month) => {
        const payments = months.get(month)!;
        const tiers: AdminFirstPaymentMonth['tiers'] = {};
        for (const tier of ADMIN_PAID_TIERS) {
            if (payments[tier].length) tiers[tier] = metrics(payments[tier]);
        }
        return { month, all: metrics(ADMIN_PAID_TIERS.flatMap((tier) => payments[tier])), tiers };
    });
    return { months: paymentMonths, firstPaidAt, renewals: [...renewals.values()] };
}

export async function readFirstPayments(
    stripe: Stripe,
    users: StatsUser[],
    wix: WixExport | undefined,
    now: Date,
): Promise<AdminFirstPaymentMonth[]> {
    return (await readPaymentAnalytics(stripe, users, wix, now)).months;
}
