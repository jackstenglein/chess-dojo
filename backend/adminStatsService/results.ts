import {
    ADMIN_PAID_TIERS,
    ADMIN_RESULT_CATEGORIES,
    ADMIN_TACTICS_TOOLS,
    AdminPaidTier,
    AdminResults,
    AdminTacticsTool,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import { normalizeUnit, SubscribedPeriod, SubscriptionHistory, toPaidTier } from './lifetime';
import { StatsUser } from './stats';
import { fromEpochDay, toEpochDay, UsageEntry } from './usage';

const DAY_MS = 24 * 60 * 60 * 1000;
const toDay = (ms: number) => Math.floor(ms / DAY_MS);
const EARLIEST_DAY = toEpochDay('2020-01-01');
/** Units that measure time or a score rather than something done. */
const SKIPPED_UNITS = new Set(['', 'Minutes', 'Hours', 'Score', '%', 'Rating', 'Points']);
const CATEGORIES = new Set<string>(ADMIN_RESULT_CATEGORIES);
const OTHER_CATEGORY = 'Other';
/** No single entry counts for more than a day; a few are logged with impossible times. */
const MAX_ENTRY_MINUTES = 24 * 60;

/** A number for each day something happened. */
type Daily = Map<number, number>;
const bump = (daily: Daily, day: number, amount: number) =>
    daily.set(day, (daily.get(day) ?? 0) + amount);
const byTier = <T>(make: () => T) =>
    Object.fromEntries(ADMIN_PAID_TIERS.map((tier) => [tier, make()])) as Record<AdminPaidTier, T>;
const named = (dailies: Map<string, Daily>, name: string) => {
    let daily = dailies.get(name);
    if (!daily) dailies.set(name, (daily = new Map()));
    return daily;
};

/**
 * Adds up, day by day, what members did while they had a paid subscription:
 * time logged, tasks completed, graduations, progress by unit and rating points
 * gained. Time by category is also kept for members who were not subscribed.
 */
export class ResultsBuilder {
    private readonly minutes = byTier<Daily>(() => new Map());
    private readonly tasksCompleted = byTier<Daily>(() => new Map());
    private readonly graduations = byTier<Daily>(() => new Map());
    private readonly ratingPoints = byTier<Daily>(() => new Map());
    private readonly ratingBySystem = new Map<string, Daily>();
    private readonly units = new Map<string, Daily>();
    private readonly paidCategories = new Map<string, Daily>();
    private readonly freeCategories = new Map<string, Daily>();
    private readonly tactics = Object.fromEntries(
        ADMIN_TACTICS_TOOLS.map((tool) => [tool, { paid: new Map(), free: new Map() }]),
    ) as Record<AdminTacticsTool, Record<'paid' | 'free', Daily>>;
    private ratingMembers = 0;
    private readonly dayCache = new Map<string, number>();

    /**
     * @param history When each member was subscribed, and in which tier.
     * @param taskUnits The unit of each Dojo task, by its id.
     * @param now The time the numbers are built.
     */
    constructor(
        private readonly history: SubscriptionHistory,
        private readonly taskUnits: Map<string, string>,
        private readonly now: Date,
    ) {}

    private periodOn(username: string, day: number): SubscribedPeriod | undefined {
        return this.history.periods
            .get(username)
            ?.find((period) => day >= period.start && day <= period.end);
    }

    /** Adds one attempt in a tactics trainer, made at the given ISO time. */
    addTactic(tool: AdminTacticsTool, username: string | undefined, createdAt: string | undefined) {
        const day = createdAt ? toDay(Date.parse(createdAt)) : NaN;
        if (Number.isNaN(day) || day < EARLIEST_DAY || day > toDay(this.now.getTime())) return;
        const paid = !!username && !!this.periodOn(username, day);
        bump(this.tactics[tool][paid ? 'paid' : 'free'], day, 1);
    }

    /** Adds a timeline entry. */
    add(entry: UsageEntry) {
        if (!entry.owner) return;
        const date = (entry.date || entry.createdAt || entry.id || '').slice(0, 10);
        let day = this.dayCache.get(date);
        if (day === undefined) {
            day = toDay(Date.parse(`${date}T00:00:00Z`));
            this.dayCache.set(date, day);
        }
        if (Number.isNaN(day) || day < EARLIEST_DAY || day > toDay(this.now.getTime())) return;

        const period = this.periodOn(entry.owner, day);
        if (entry.requirementId === 'Graduation') {
            if (period) bump(this.graduations[toPaidTier(period.tier)], day, 1);
            return;
        }
        if (!entry.requirementId || entry.requirementId === 'GameSubmission') return;

        const minutes = Math.min(MAX_ENTRY_MINUTES, Math.max(0, entry.minutesSpent ?? 0));
        if (minutes > 0) {
            const category = CATEGORIES.has(entry.requirementCategory ?? '')
                ? (entry.requirementCategory ?? '')
                : OTHER_CATEGORY;
            bump(named(period ? this.paidCategories : this.freeCategories, category), day, minutes);
        }
        if (!period) return;

        const tier = toPaidTier(period.tier);
        if (minutes > 0) bump(this.minutes[tier], day, minutes);
        const total = entry.totalCount ?? 0;
        const previous = entry.previousCount ?? 0;
        const next = entry.newCount ?? 0;
        if (total > 0 && previous < total && next >= total) bump(this.tasksCompleted[tier], day, 1);

        // Only the Dojo's own tasks: members name the units of their custom tasks themselves.
        const unit = entry.isCustomRequirement
            ? ''
            : normalizeUnit(this.taskUnits.get(entry.requirementId));
        let gained = next - previous;
        if (total > 0) gained = Math.min(gained, total);
        if (!SKIPPED_UNITS.has(unit) && gained > 0) bump(named(this.units, unit), day, gained);
    }

    /**
     * Adds a member's rating changes while subscribed. Each change counts on
     * the day the new rating was recorded, measured from the rating the member
     * had when the subscription started, or the first one recorded during it.
     */
    addRatings(user: Pick<StatsUser, 'username' | 'ratingHistories'>) {
        const periods = this.history.periods.get(user.username);
        if (!periods || !user.ratingHistories) return;
        let measured = false;
        for (const [system, history] of Object.entries(user.ratingHistories)) {
            if (!Array.isArray(history)) continue;
            const points = history
                .map((point) => ({
                    day: point.date ? toDay(Date.parse(point.date)) : NaN,
                    rating: point.rating ?? 0,
                }))
                .filter((point) => !Number.isNaN(point.day) && point.rating > 0)
                .sort((a, b) => a.day - b.day);
            for (const period of periods) {
                const tier = toPaidTier(period.tier);
                let last: (typeof points)[number] | undefined;
                for (const point of points) {
                    if (point.day > period.end) break;
                    if (point.day > period.start && last && point.day > last.day) {
                        const change = point.rating - last.rating;
                        measured = true;
                        if (change !== 0 && point.day >= EARLIEST_DAY) {
                            bump(this.ratingPoints[tier], point.day, change);
                            bump(named(this.ratingBySystem, system), point.day, change);
                        }
                    }
                    last = point;
                }
            }
        }
        if (measured) this.ratingMembers++;
    }

    build(): AdminResults {
        const today = toDay(this.now.getTime());
        const groups = [
            ...Object.values(this.minutes),
            ...Object.values(this.tasksCompleted),
            ...Object.values(this.graduations),
            ...Object.values(this.ratingPoints),
            ...this.ratingBySystem.values(),
            ...this.units.values(),
            ...this.paidCategories.values(),
            ...this.freeCategories.values(),
            ...Object.values(this.tactics).flatMap((tool) => [tool.paid, tool.free]),
        ];
        let first = today;
        for (const daily of groups) for (const day of daily.keys()) first = Math.min(first, day);

        const length = today - first + 1;
        const array = (daily: Daily) => {
            const values = new Array<number>(length).fill(0);
            for (const [day, value] of daily) {
                if (day >= first && day <= today) values[day - first] = Math.round(value);
            }
            return values;
        };
        const arrays = (dailies: Map<string, Daily>) =>
            Object.fromEntries([...dailies].map(([name, daily]) => [name, array(daily)]));
        const tiers = (dailies: Record<AdminPaidTier, Daily>) =>
            Object.fromEntries(
                ADMIN_PAID_TIERS.map((tier) => [tier, array(dailies[tier])]),
            ) as Record<AdminPaidTier, number[]>;

        return {
            builtAt: this.now.toISOString(),
            firstDay: fromEpochDay(first),
            days: length,
            members: this.history.periods.size,
            minutes: tiers(this.minutes),
            tasksCompleted: tiers(this.tasksCompleted),
            graduations: tiers(this.graduations),
            ratingPoints: tiers(this.ratingPoints),
            ratingBySystem: arrays(this.ratingBySystem),
            ratingMembers: this.ratingMembers,
            units: arrays(this.units),
            categoryMinutes: {
                paid: arrays(this.paidCategories),
                free: arrays(this.freeCategories),
            },
            tactics: Object.fromEntries(
                ADMIN_TACTICS_TOOLS.map((tool) => [
                    tool,
                    { paid: array(this.tactics[tool].paid), free: array(this.tactics[tool].free) },
                ]),
            ) as AdminResults['tactics'],
            sources: this.history.sources,
        };
    }
}
