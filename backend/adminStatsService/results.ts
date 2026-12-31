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
/** The most time counted for one attempt in a tactics trainer: a longer one was left open. */
const MAX_ATTEMPT_SECONDS = 2 * 60 * 60;
/**
 * How many times over a member's progress on one task can count: members do
 * repeat books, but a few log far more than any number of passes.
 */
const MAX_TASK_PASSES = 3;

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

/** Something a member did in the Vision Trainer, as saved by the drills service. */
export interface VisionEvent {
    username?: string;
    /** When it happened, in ISO 8601. */
    at?: string;
    type?: string;
    /** The time spent, for events of type time. */
    ms?: number;
}

/** Reads a recorded set's completion time. Older records only have a session timestamp. */
export function forgerSetCompletedAt(set: unknown[], sessionTime?: number): string | undefined {
    const timing = set[5] as { end?: number; puzzleMs?: unknown[] } | null | undefined;
    if (timing?.puzzleMs && timing.puzzleMs.length !== 10) return undefined;
    const time = timing?.end ?? sessionTime;
    if (!time || !Number.isFinite(time)) return undefined;
    const date = new Date(time);
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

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
    private readonly paidCategories = new Map<string, Daily>();
    private readonly freeCategories = new Map<string, Daily>();
    private readonly tactics = Object.fromEntries(
        ADMIN_TACTICS_TOOLS.map((tool) => [tool, { paid: new Map(), free: new Map() }]),
    ) as Record<AdminTacticsTool, Record<'paid' | 'free', Daily>>;
    private readonly tacticsSeconds = Object.fromEntries(
        ADMIN_TACTICS_TOOLS.map((tool) => [tool, { paid: new Map(), free: new Map() }]),
    ) as Record<AdminTacticsTool, Record<'paid' | 'free', Daily>>;
    /** Progress on the Dojo's own tasks, by member and task, until it is capped and added up. */
    private readonly progress = new Map<string, { day: number; gained: number; size: number }[]>();
    private ratingMembers = 0;
    private readonly dayCache = new Map<string, number>();

    /**
     * @param history When each member was subscribed, and in which tier.
     * @param taskUnits The unit of each Dojo task, by its id.
     * @param now The time the numbers are built.
     * @param taskSizes The largest count each Dojo task asks for, by its id.
     */
    constructor(
        private readonly history: SubscriptionHistory,
        private readonly taskUnits: Map<string, string>,
        private readonly now: Date,
        private readonly taskSizes = new Map<string, number>(),
    ) {}

    private periodOn(username: string, day: number): SubscribedPeriod | undefined {
        return this.history.periods
            .get(username)
            ?.find((period) => day >= period.start && day <= period.end);
    }

    /**
     * Adds one attempt in a tactics trainer.
     * @param createdAt When it was made, in ISO 8601.
     * @param seconds How long it took; no more than MAX_ATTEMPT_SECONDS is counted.
     */
    addTactic(
        tool: AdminTacticsTool,
        username: string | undefined,
        createdAt: string | undefined,
        seconds = 0,
    ) {
        const day = createdAt ? toDay(Date.parse(createdAt)) : NaN;
        if (Number.isNaN(day) || day < EARLIEST_DAY || day > toDay(this.now.getTime())) return;
        const tier = !!username && !!this.periodOn(username, day) ? 'paid' : 'free';
        if (tool !== 'forger') bump(this.tactics[tool][tier], day, 1);
        if (seconds > 0) {
            bump(this.tacticsSeconds[tool][tier], day, Math.min(seconds, MAX_ATTEMPT_SECONDS));
        }
    }

    /**
     * Adds something a member did in the Vision Trainer: a finished puzzle or run, or
     * time spent there. Anything else, such as opening a drill, is left out.
     */
    addVision(event: VisionEvent) {
        const day = event.at ? toDay(Date.parse(event.at)) : NaN;
        if (Number.isNaN(day) || day < EARLIEST_DAY || day > toDay(this.now.getTime())) return;
        const tier = !!event.username && !!this.periodOn(event.username, day) ? 'paid' : 'free';
        if (event.type === 'puzzle' || event.type === 'run') {
            bump(this.tactics.vision[tier], day, 1);
        } else if (event.type === 'time' && event.ms) {
            const seconds = Math.min(event.ms / 1000, MAX_ATTEMPT_SECONDS);
            bump(this.tacticsSeconds.vision[tier], day, seconds);
        }
    }

    addForgerSet(username: string | undefined, completedAt: string) {
        const day = toDay(Date.parse(completedAt));
        if (Number.isNaN(day) || day < EARLIEST_DAY || day > toDay(this.now.getTime())) return;
        const tier = !!username && !!this.periodOn(username, day) ? 'paid' : 'free';
        bump(this.tactics.forger[tier], day, 1);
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
        if (!SKIPPED_UNITS.has(unit) && gained > 0) {
            const key = `${entry.owner}\n${entry.requirementId}`;
            let events = this.progress.get(key);
            if (!events) this.progress.set(key, (events = []));
            events.push({
                day,
                gained,
                size: Math.max(this.taskSizes.get(entry.requirementId) ?? 0, total),
            });
        }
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

    /**
     * Adds up the progress by unit, counting for each member no more than
     * three passes through a task: the earliest progress counts first.
     */
    private capProgress(): Map<string, Daily> {
        const units = new Map<string, Daily>();
        for (const [key, events] of this.progress) {
            const unit = normalizeUnit(this.taskUnits.get(key.slice(key.indexOf('\n') + 1)));
            const size = Math.max(...events.map((event) => event.size));
            let left = size > 0 ? size * MAX_TASK_PASSES : Infinity;
            for (const event of events.sort((a, b) => a.day - b.day)) {
                const counted = Math.min(event.gained, left);
                if (counted <= 0) break;
                bump(named(units, unit), event.day, counted);
                left -= counted;
            }
        }
        return units;
    }

    build(): AdminResults {
        const today = toDay(this.now.getTime());
        const units = this.capProgress();
        const groups = [
            ...Object.values(this.minutes),
            ...Object.values(this.tasksCompleted),
            ...Object.values(this.graduations),
            ...Object.values(this.ratingPoints),
            ...this.ratingBySystem.values(),
            ...units.values(),
            ...this.paidCategories.values(),
            ...this.freeCategories.values(),
            ...Object.values(this.tactics).flatMap((tool) => [tool.paid, tool.free]),
            ...Object.values(this.tacticsSeconds).flatMap((tool) => [tool.paid, tool.free]),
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
        /** A daily count of seconds, in minutes to one decimal. */
        const minutes = (daily: Daily) => {
            const values = new Array<number>(length).fill(0);
            for (const [day, value] of daily) {
                if (day >= first && day <= today) values[day - first] = Math.round(value / 6) / 10;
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
            units: arrays(units),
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
            forgerCountUnit: 'sets',
            tacticsMinutes: Object.fromEntries(
                ADMIN_TACTICS_TOOLS.map((tool) => [
                    tool,
                    {
                        paid: minutes(this.tacticsSeconds[tool].paid),
                        free: minutes(this.tacticsSeconds[tool].free),
                    },
                ]),
            ) as AdminResults['tactics'],
            sources: this.history.sources,
        };
    }
}
