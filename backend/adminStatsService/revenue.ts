import { fromEpochDay, toEpochDay } from './usage';

/** How far back paid invoices are read again on each build, to pick up late payments. */
export const REVENUE_REFRESH_DAYS = 45;

/** Revenue per day, kept between builds so that only recent invoices are read again. */
export interface SavedRevenue {
    /** The first day that was read in full, as YYYY-MM-DD; missing before the first build. */
    through?: string;
    /** US cents paid, by the day (YYYY-MM-DD, UTC) the invoice was made. */
    cents: Record<string, number>;
}

/** A paid invoice, cut down to what the revenue needs. */
export interface PaidInvoice {
    /** When the invoice was made, in seconds since 1970. */
    created: number;
    /** What was paid, in the currency's smallest unit. */
    amountPaid: number;
    currency: string;
}

const dayOf = (seconds: number) => Math.floor(seconds / 86400);

/**
 * Returns the time, in seconds since 1970, from which invoices have to be
 * read again: everything on the first build, else the last stretch of days.
 */
export function revenueReadFrom(saved: SavedRevenue | undefined, now: Date): number {
    if (!saved?.through) return 0;
    return (dayOf(now.getTime() / 1000) - REVENUE_REFRESH_DAYS) * 86400;
}

/**
 * Replaces the days from `from` on with the invoices just read, and keeps the
 * days before it. Only US dollars are counted.
 */
export function mergeRevenue(
    saved: SavedRevenue | undefined,
    invoices: PaidInvoice[],
    from: number,
    now: Date,
): SavedRevenue {
    const firstDay = dayOf(from);
    const cents: Record<string, number> = {};
    for (const [day, amount] of Object.entries(saved?.cents ?? {})) {
        if (toEpochDay(day) < firstDay) cents[day] = amount;
    }
    for (const invoice of invoices) {
        if (invoice.currency !== 'usd' || invoice.amountPaid <= 0 || invoice.created < from) {
            continue;
        }
        const day = fromEpochDay(dayOf(invoice.created));
        cents[day] = (cents[day] ?? 0) + invoice.amountPaid;
    }
    return { through: fromEpochDay(dayOf(now.getTime() / 1000)), cents };
}

/** Returns the revenue in dollars for each day from firstDay on. */
export function dailyRevenue(saved: SavedRevenue, firstDay: string, days: number): number[] {
    const first = toEpochDay(firstDay);
    return Array.from(
        { length: days },
        (_, i) => (saved.cents[fromEpochDay(first + i)] ?? 0) / 100,
    );
}
