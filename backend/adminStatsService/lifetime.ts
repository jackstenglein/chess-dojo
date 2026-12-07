import {
    ADMIN_PAID_TIERS,
    AdminLifetime,
    AdminPaidTier,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import { StatsUser } from './stats';
import { UsageEntry } from './usage';

const DAY_MS = 24 * 60 * 60 * 1000;

/** A stretch a member was subscribed, in days since 1970-01-01 (UTC), both included. */
export interface SubscribedPeriod {
    start: number;
    end: number;
    /** The tier subscribed to. Missing means Core. */
    tier?: AdminPaidTier;
}

/** Returns the paid tier a saved tier name stands for; anything unknown is Core. */
export function toPaidTier(tier: string | undefined): AdminPaidTier {
    return ADMIN_PAID_TIERS.find((t) => t === tier) ?? 'BASIC';
}

/** The fields of a Stripe subscription the periods are built from. */
export interface StripeSubscription {
    /** The Stripe customer id. */
    customer: string;
    /** The username saved in the subscription's metadata at checkout. */
    username?: string;
    status: string;
    /** When the subscription started, in seconds since 1970. */
    start: number;
    /** When it ended, in seconds since 1970; missing while it is running. */
    end?: number | null;
    /** The tier saved on the subscription's price. */
    tier?: string;
}

/** A subscription bought on the old Wix site, from an export of its subscriptions report. */
export interface WixSubscription {
    email: string;
    /** Active or Canceled. */
    status: string;
    /** When it started, as M/D/YYYY. */
    start: string;
    /** When it ended, as M/D/YYYY, or Unknown. */
    end: string;
    /** The plan's name; a yearly plan has Year in it. */
    name?: string;
}

/** The subscriptions exported from Wix, and when. */
export interface WixExport {
    exportedAt: string;
    subscriptions: WixSubscription[];
}

/** Returns the day of a M/D/YYYY date, or NaN. */
export function wixDay(date: string): number {
    const [month, day, year] = date.split('/').map(Number);
    return year && month && day ? toDay(Date.UTC(year, month - 1, day)) : NaN;
}

/** Subscriptions that never became paid. */
const UNPAID_STATUSES = new Set(['incomplete', 'incomplete_expired']);
/** Customer ids that are not Stripe customers. */
const WIX_CUSTOMER = 'WIX';
const OVERRIDE_CUSTOMER = 'OVERRIDE';

/** Units that measure time or a score rather than something done. */
const SKIPPED_UNITS = new Set(['', 'Minutes', 'Hours', 'Score']);

const toDay = (ms: number) => Math.floor(ms / DAY_MS);

/** Sorts the periods and joins those of one tier that overlap or touch. */
function mergePeriods(periods: SubscribedPeriod[]): SubscribedPeriod[] {
    const sorted = [...periods].sort((a, b) => a.start - b.start);
    const merged: SubscribedPeriod[] = [];
    for (const period of sorted) {
        const last = merged.findLast((m) => toPaidTier(m.tier) === toPaidTier(period.tier));
        if (last && period.start <= last.end + 1) {
            last.end = Math.max(last.end, period.end);
        } else {
            merged.push({ ...period });
        }
    }
    return merged;
}

/** When each member was subscribed, and where those dates came from. */
export interface SubscriptionHistory {
    periods: Map<string, SubscribedPeriod[]>;
    /** Every paid subscription started: its day and tier. */
    starts: { day: number; tier: AdminPaidTier }[];
    sources: AdminLifetime['sources'];
}

/**
 * Works out when each member had a paid subscription. Stripe subscriptions are
 * matched to a member by the username saved on the subscription, else by the
 * customer id on the account. Members who paid through Wix have no dates
 * anywhere, so theirs are estimated: from signing up until now if they are
 * still subscribed, else until their subscription last changed. Members who
 * are subscribed now but are not in Stripe count from when their subscription
 * last changed. Complimentary access is not a paid subscription and is left out.
 *
 * With an export of the Wix subscriptions, those are matched to members by
 * email and used as they are, in place of the estimates. One still active in
 * the export runs until now if the member is still subscribed, else until the
 * export was made. One that ended without an end date counts for one billing
 * period.
 */
export function subscriptionHistory(
    users: StatsUser[],
    subscriptions: StripeSubscription[],
    now: Date,
    wix?: WixExport,
): SubscriptionHistory {
    const today = toDay(now.getTime());
    const usernames = new Set(users.map((user) => user.username));
    const byCustomer = new Map<string, string>();
    for (const user of users) {
        const customer = user.paymentInfo?.customerId;
        if (customer && customer !== WIX_CUSTOMER && customer !== OVERRIDE_CUSTOMER) {
            byCustomer.set(customer, user.username);
        }
    }

    const found = new Map<string, SubscribedPeriod[]>();
    const starts: SubscriptionHistory['starts'] = [];
    for (const subscription of subscriptions) {
        if (UNPAID_STATUSES.has(subscription.status)) continue;
        const username =
            subscription.username && usernames.has(subscription.username)
                ? subscription.username
                : byCustomer.get(subscription.customer);
        if (!username) continue;
        const start = toDay(subscription.start * 1000);
        const end = subscription.end ? toDay(subscription.end * 1000) : today;
        if (end < start) continue;
        let periods = found.get(username);
        if (!periods) found.set(username, (periods = []));
        const tier = toPaidTier(subscription.tier);
        periods.push({ start, end: Math.min(end, today), tier });
        starts.push({ day: start, tier });
    }

    const sources: SubscriptionHistory['sources'] = {
        stripe: found.size,
        estimated: 0,
        unknown: 0,
    };

    if (wix) {
        const byEmail = new Map<string, StatsUser>();
        for (const user of users) {
            for (const email of [user.email, user.wixEmail]) {
                if (email) byEmail.set(email.trim().toLowerCase(), user);
            }
        }
        const exported = Math.min(toDay(Date.parse(wix.exportedAt)), today);
        const matched = new Set<string>();
        for (const subscription of wix.subscriptions) {
            const user = byEmail.get(subscription.email.trim().toLowerCase());
            const start = wixDay(subscription.start);
            if (!user || Number.isNaN(start) || start > today) continue;
            let end = wixDay(subscription.end);
            if (Number.isNaN(end)) {
                if (subscription.status === 'Active') {
                    end = user.subscriptionStatus === 'SUBSCRIBED' ? today : exported;
                } else {
                    end = start + (/year/i.test(subscription.name ?? '') ? 365 : 30);
                }
            }
            end = Math.min(end, today);
            if (end < start) continue;
            let periods = found.get(user.username);
            if (!periods) found.set(user.username, (periods = []));
            periods.push({ start, end, tier: 'BASIC' });
            starts.push({ day: start, tier: 'BASIC' });
            matched.add(user.username);
        }
        sources.wix = matched.size;
    }

    for (const user of users) {
        if (found.has(user.username)) continue;
        const paid =
            user.subscriptionStatus === 'SUBSCRIBED' || user.subscriptionStatus === 'CANCELED';
        const customer = user.paymentInfo?.customerId;
        if (!paid || customer === OVERRIDE_CUSTOMER) continue;

        const start = user.createdAt ? toDay(Date.parse(user.createdAt)) : NaN;
        const changed = user.paymentInfo?.updatedAt
            ? toDay(Date.parse(user.paymentInfo.updatedAt))
            : NaN;
        const subscribed = user.subscriptionStatus === 'SUBSCRIBED';
        const tier = toPaidTier(user.subscriptionTier);
        let period: SubscribedPeriod | undefined;
        if (customer === WIX_CUSTOMER) {
            period = { start, end: subscribed ? today : changed, tier };
        } else if (subscribed) {
            period = { start: changed, end: today, tier };
        }
        if (!period || !(period.end >= period.start)) {
            sources.unknown++;
            continue;
        }
        found.set(user.username, [period]);
        starts.push({ day: period.start, tier });
        sources.estimated++;
    }

    const periods = new Map<string, SubscribedPeriod[]>();
    for (const [username, list] of found) periods.set(username, mergePeriods(list));
    return { periods, starts, sources };
}

/** Returns the unit of a task as it is counted, e.g. " pages" as "Pages". */
export function normalizeUnit(suffix: string | undefined): string {
    const unit = (suffix ?? '').trim();
    return unit ? unit[0].toUpperCase() + unit.slice(1).toLowerCase() : '';
}

/**
 * Returns the rating points gained (or lost, as a negative number) over the
 * period: the last rating known by its end, less the rating the member had
 * when it started, or the first one recorded during it. Undefined when the
 * history does not hold two ratings to compare.
 */
export function ratingChange(
    history: { date?: string; rating?: number }[],
    period: SubscribedPeriod,
): number | undefined {
    const points = history
        .map((point) => ({
            day: point.date ? toDay(Date.parse(point.date)) : NaN,
            rating: point.rating ?? 0,
        }))
        .filter((point) => !Number.isNaN(point.day) && point.rating > 0)
        .sort((a, b) => a.day - b.day);

    let first: (typeof points)[number] | undefined;
    let last: (typeof points)[number] | undefined;
    for (const point of points) {
        if (point.day > period.end) break;
        // The latest rating from before the period, else the earliest within it.
        if (point.day <= period.start || !first) first = point;
        last = point;
    }
    if (!first || !last || last.day <= first.day) return undefined;
    return last.rating - first.rating;
}

/** Adds up what members did while they were subscribed. */
export class LifetimeBuilder {
    private minutes = 0;
    private tasksCompleted = 0;
    private graduations = 0;
    private ratingPoints = 0;
    private ratingMembers = 0;
    private readonly ratingBySystem: Record<string, number> = {};
    private readonly units: Record<string, number> = {};
    private readonly dayCache = new Map<string, number>();

    /**
     * @param history When each member was subscribed.
     * @param taskUnits The unit of each Dojo task, by its id.
     * @param now The time the totals are built.
     */
    constructor(
        private readonly history: SubscriptionHistory,
        private readonly taskUnits: Map<string, string>,
        private readonly now: Date,
    ) {}

    private subscribedOn(username: string, day: number): boolean {
        const periods = this.history.periods.get(username);
        return !!periods && periods.some((period) => day >= period.start && day <= period.end);
    }

    /** Adds a timeline entry, if its member was subscribed on its day. */
    add(entry: UsageEntry) {
        if (!entry.owner || !this.history.periods.has(entry.owner)) return;
        const date = (entry.date || entry.createdAt || entry.id || '').slice(0, 10);
        let day = this.dayCache.get(date);
        if (day === undefined) {
            day = toDay(Date.parse(`${date}T00:00:00Z`));
            this.dayCache.set(date, day);
        }
        if (Number.isNaN(day) || !this.subscribedOn(entry.owner, day)) return;

        if (entry.requirementId === 'Graduation') {
            this.graduations++;
            return;
        }
        if (!entry.requirementId || entry.requirementId === 'GameSubmission') return;

        this.minutes += Math.max(0, entry.minutesSpent ?? 0);
        const total = entry.totalCount ?? 0;
        const previous = entry.previousCount ?? 0;
        const next = entry.newCount ?? 0;
        if (total > 0 && previous < total && next >= total) this.tasksCompleted++;

        const unit = normalizeUnit(
            entry.progressBarSuffix ?? this.taskUnits.get(entry.requirementId),
        );
        if (!SKIPPED_UNITS.has(unit) && next > previous) {
            this.units[unit] = (this.units[unit] ?? 0) + (next - previous);
        }
    }

    /** Adds a member's rating changes over the times they were subscribed. */
    addRatings(user: Pick<StatsUser, 'username' | 'ratingHistories'>) {
        const periods = this.history.periods.get(user.username);
        if (!periods || !user.ratingHistories) return;
        let measured = false;
        for (const [system, history] of Object.entries(user.ratingHistories)) {
            if (!Array.isArray(history)) continue;
            for (const period of periods) {
                const change = ratingChange(history, period);
                if (change === undefined) continue;
                measured = true;
                this.ratingPoints += change;
                this.ratingBySystem[system] = (this.ratingBySystem[system] ?? 0) + change;
            }
        }
        if (measured) this.ratingMembers++;
    }

    build(): AdminLifetime {
        let memberDays = 0;
        for (const periods of this.history.periods.values()) {
            for (const period of periods) memberDays += period.end - period.start + 1;
        }
        return {
            builtAt: this.now.toISOString(),
            members: this.history.periods.size,
            memberDays,
            ratingPoints: this.ratingPoints,
            ratingBySystem: this.ratingBySystem,
            ratingMembers: this.ratingMembers,
            minutes: Math.round(this.minutes),
            tasksCompleted: this.tasksCompleted,
            graduations: this.graduations,
            units: this.units,
            sources: this.history.sources,
        };
    }
}
