import {
    ADMIN_SCORE_WINDOWS,
    ADMIN_USAGE_OVERALL,
    AdminScorecard,
    AdminUsageGroupRow,
    AdminUsageMetrics,
    AdminUsagePeriod,
    AdminUsagePeriodRow,
    AdminUsageSplit,
    AdminUsageTaskRow,
    AdminUsageTier,
    GetAdminUsageResponse,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import { ScorecardBuilder } from './scorecard';
import { AccountKind } from './stats';

/**
 * Training plan usage is computed from "facts": one compact row per timeline
 * entry (who logged progress, on what task, in which cohort, on which day, and
 * how many minutes and points). A nightly job builds the facts from the whole
 * timeline table and saves them as one file; the usage endpoint loads the file
 * and counts whatever slice the admin page asks for.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** The kinds of account, in the order they are numbered in the facts. */
export const USAGE_KINDS: readonly AccountKind[] = ['free', 'paying', 'churned', 'complimentary'];

/** Timeline entries that are not progress on a task. */
export const NON_TASK_REQUIREMENTS = new Set(['GameSubmission', 'Graduation']);
const NON_DOJO_CATEGORY = 'Non-Dojo';

/** The row flags. */
const FLAG_CUSTOM = 1;
const FLAG_COMPLETED = 2;

/** How many periods to return; 0 returns every one. */
export const USAGE_PERIOD_LIMITS: Record<AdminUsagePeriod, number> = {
    day: 120,
    week: 104,
    month: 0,
    year: 0,
};
/** How many tasks the most and least popular lists hold. */
export const USAGE_TASK_LIMIT = 30;

/** A task in the facts. Custom tasks with the same category and name are one task. */
export interface UsageTask {
    id: string;
    name: string;
    category: string;
    custom: boolean;
    /** For a current Dojo task, the indexes of the cohorts it is open to. */
    cohorts?: number[];
}

/** The fields of a timeline entry the facts are built from. */
export interface UsageEntry {
    owner?: string;
    id?: string;
    requirementId?: string;
    requirementName?: string;
    requirementCategory?: string;
    isCustomRequirement?: boolean;
    cohort?: string;
    totalCount?: number;
    previousCount?: number;
    newCount?: number;
    dojoPoints?: number;
    minutesSpent?: number;
    progressBarSuffix?: string;
    date?: string;
    createdAt?: string;
}

/** The fields of a requirement the facts need. */
export interface UsageRequirement {
    id: string;
    /** The largest count the task asks of any cohort; 0 or missing when it has none. */
    size?: number;
    name?: string;
    category?: string;
    counts?: Record<string, number>;
    /** What the task counts, e.g. Pages. */
    unit?: string;
}

/** Every timeline entry as columns, sorted by day. */
export interface UsageFacts {
    /** When the facts were built, in ISO 8601. */
    builtAt: string;
    /** The day (in days since 1970-01-01 UTC) that day 0 of the rows is. */
    startDay: number;
    cohorts: string[];
    tasks: UsageTask[];
    /** The kind of each member, as an index into USAGE_KINDS. */
    userKinds: Uint8Array;
    /** The day each member signed up, in days since 1970-01-01 (UTC), or -1 if unknown. */
    userCreated: Int32Array;
    /** Accounts created in each month (YYYY-MM), logged training or not: [free, paid]. */
    signups: Record<string, [number, number]>;
    rows: number;
    day: Uint16Array;
    user: Uint32Array;
    task: Uint32Array;
    cohort: Uint8Array;
    flags: Uint8Array;
    minutes: Int32Array;
    points: Float32Array;
}

type NumberArray = Uint8Array | Uint16Array | Uint32Array | Int32Array | Float32Array;

/** A typed array that grows as values are pushed. */
class Column<T extends NumberArray> {
    length = 0;
    constructor(
        private data: T,
        private readonly create: (size: number) => T,
    ) {}

    push(value: number) {
        if (this.length === this.data.length) {
            const bigger = this.create(this.data.length * 2);
            bigger.set(this.data);
            this.data = bigger;
        }
        this.data[this.length++] = value;
    }

    /** Returns the values in the given row order. */
    reorder(order: Uint32Array): T {
        const result = this.create(order.length);
        for (let i = 0; i < order.length; i++) {
            result[i] = this.data[order[i]];
        }
        return result;
    }

    get(index: number): number {
        return this.data[index];
    }
}

const column = <T extends NumberArray>(create: (size: number) => T) =>
    new Column(create(1024), create);

/** Returns the days since 1970-01-01 (UTC) of a YYYY-MM-DD date, or NaN. */
export function toEpochDay(date: string): number {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
    return Math.floor(Date.parse(`${date}T00:00:00Z`) / DAY_MS);
}

/**
 * Returns the last moment of the last whole UTC day before a time. The nightly
 * build counts up to it, so the newest day is never one that has only just begun.
 */
export function endOfLastFullDay(time: Date): Date {
    return new Date(Math.floor(time.getTime() / DAY_MS) * DAY_MS - 1);
}

/** Returns the YYYY-MM-DD date of a number of days since 1970-01-01 (UTC). */
export function fromEpochDay(day: number): string {
    return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/** Returns the key of the period a day falls in: the day, its Monday, its month or its year. */
export function periodKey(epochDay: number, period: AdminUsagePeriod): string {
    if (period === 'week') {
        // 1970-01-01 was a Thursday, so day 4 was the first Monday.
        return fromEpochDay(epochDay - ((((epochDay - 4) % 7) + 7) % 7));
    }
    const date = fromEpochDay(epochDay);
    if (period === 'month') return date.slice(0, 7);
    if (period === 'year') return date.slice(0, 4);
    return date;
}

/** Collects timeline entries into facts. */
export class UsageFactsBuilder {
    private readonly cohorts: string[];
    private readonly cohortIndex = new Map<string, number>();
    private readonly tasks: UsageTask[] = [];
    private readonly taskIndex = new Map<string, number>();
    private readonly userIndex = new Map<string, number>();
    private readonly userKinds: number[] = [];
    private readonly userCreated: number[] = [];
    private readonly dayCache = new Map<string, number>();
    private readonly maxDay: number;

    private readonly day = column((n) => new Int32Array(n));
    private readonly user = column((n) => new Uint32Array(n));
    private readonly task = column((n) => new Uint32Array(n));
    private readonly cohort = column((n) => new Uint8Array(n));
    private readonly flags = column((n) => new Uint8Array(n));
    private readonly minutes = column((n) => new Int32Array(n));
    private readonly points = column((n) => new Float32Array(n));

    /** Entries left out: their owner's account is gone, or they are not progress on a task. */
    skipped = 0;

    /**
     * @param kinds What each account is now, by username.
     * @param cohorts The cohorts, in order.
     * @param requirements The current Dojo tasks.
     * @param now The time the facts are built.
     * @param created The day each account was created (days since 1970-01-01 UTC), by username.
     */
    constructor(
        private readonly kinds: Map<string, AccountKind>,
        cohorts: readonly string[],
        requirements: UsageRequirement[],
        private readonly now: Date,
        private readonly created = new Map<string, number>(),
    ) {
        this.cohorts = [...cohorts];
        this.cohorts.forEach((cohort, i) => this.cohortIndex.set(cohort, i));
        this.maxDay = Math.floor(now.getTime() / DAY_MS);

        for (const requirement of requirements) {
            const open = Object.keys(requirement.counts ?? {});
            this.taskIndex.set(requirement.id, this.tasks.length);
            this.tasks.push({
                id: requirement.id,
                name: requirement.name ?? requirement.id,
                category: requirement.category ?? '',
                custom: false,
                cohorts: open.includes('ALL_COHORTS')
                    ? this.cohorts.map((_, i) => i)
                    : open.flatMap((cohort) => this.cohortIndex.get(cohort) ?? []),
            });
        }
    }

    /** Adds a timeline entry. */
    add(entry: UsageEntry) {
        const kind = entry.owner ? this.kinds.get(entry.owner) : undefined;
        const day = this.entryDay(entry);
        if (
            !entry.owner ||
            !kind ||
            !entry.requirementId ||
            NON_TASK_REQUIREMENTS.has(entry.requirementId) ||
            Number.isNaN(day)
        ) {
            this.skipped++;
            return;
        }

        const task = this.entryTask(entry);
        const total = entry.totalCount ?? 0;
        const completed =
            total > 0 && (entry.previousCount ?? 0) < total && (entry.newCount ?? 0) >= total;

        this.day.push(day);
        this.user.push(this.entryUser(entry.owner, kind));
        this.task.push(task);
        this.cohort.push(this.entryCohort(entry.cohort ?? ''));
        this.flags.push(
            (this.tasks[task].custom ? FLAG_CUSTOM : 0) | (completed ? FLAG_COMPLETED : 0),
        );
        this.minutes.push(Math.round(entry.minutesSpent ?? 0));
        this.points.push(entry.dojoPoints ?? 0);
    }

    /** Returns the day the progress was for: the date the member gave, else when it was logged. */
    private entryDay(entry: UsageEntry): number {
        const date = (entry.date || entry.createdAt || entry.id || '').slice(0, 10);
        let day = this.dayCache.get(date);
        if (day === undefined) {
            day = toEpochDay(date);
            // Dates before the Dojo existed are typos; later days are counted by a later build.
            if (day < toEpochDay('2020-01-01') || day > this.maxDay) day = NaN;
            this.dayCache.set(date, day);
        }
        return day;
    }

    private entryUser(owner: string, kind: AccountKind): number {
        let index = this.userIndex.get(owner);
        if (index === undefined) {
            index = this.userKinds.length;
            this.userIndex.set(owner, index);
            this.userKinds.push(USAGE_KINDS.indexOf(kind));
            this.userCreated.push(this.created.get(owner) ?? -1);
        }
        return index;
    }

    private entryCohort(cohort: string): number {
        let index = this.cohortIndex.get(cohort);
        if (index === undefined) {
            index = this.cohorts.length;
            if (index > 255) return 255;
            this.cohortIndex.set(cohort, index);
            this.cohorts.push(cohort);
        }
        return index;
    }

    private entryTask(entry: UsageEntry): number {
        const id = entry.requirementId ?? '';
        const known = this.taskIndex.get(id);
        if (known !== undefined) return known;

        // Entries from before isCustomRequirement was saved: a Non-Dojo task
        // that is not a Dojo task is a member's own.
        const category = entry.requirementCategory || NON_DOJO_CATEGORY;
        const custom = entry.isCustomRequirement ?? category === NON_DOJO_CATEGORY;
        const name = (entry.requirementName ?? '').trim() || id;
        const key = custom ? `custom:${category}\u0000${name.toLowerCase()}` : id;

        let index = this.taskIndex.get(key);
        if (index === undefined) {
            index = this.tasks.length;
            this.taskIndex.set(key, index);
            this.tasks.push({ id: key, name, category, custom });
        }
        return index;
    }

    /** Returns the facts, sorted by day. */
    build(): UsageFacts {
        const rows = this.day.length;
        let startDay = Infinity;
        let endDay = -Infinity;
        for (let i = 0; i < rows; i++) {
            const day = this.day.get(i);
            if (day < startDay) startDay = day;
            if (day > endDay) endDay = day;
        }
        if (rows === 0) startDay = endDay = Math.floor(this.now.getTime() / DAY_MS);

        // Counting sort by day.
        const starts = new Uint32Array(endDay - startDay + 2);
        for (let i = 0; i < rows; i++) starts[this.day.get(i) - startDay + 1]++;
        for (let d = 1; d < starts.length; d++) starts[d] += starts[d - 1];
        const order = new Uint32Array(rows);
        const day = new Uint16Array(rows);
        for (let i = 0; i < rows; i++) {
            const d = this.day.get(i) - startDay;
            const position = starts[d]++;
            order[position] = i;
            day[position] = d;
        }

        const signups: Record<string, [number, number]> = {};
        for (const [username, createdDay] of this.created) {
            const kind = this.kinds.get(username);
            if (!kind || createdDay < 0) continue;
            const month = (signups[fromEpochDay(createdDay).slice(0, 7)] ??= [0, 0]);
            month[kind === 'paying' ? 1 : 0]++;
        }

        return {
            builtAt: this.now.toISOString(),
            startDay,
            cohorts: this.cohorts,
            tasks: this.tasks,
            userKinds: Uint8Array.from(this.userKinds),
            userCreated: Int32Array.from(this.userCreated),
            signups,
            rows,
            day,
            user: this.user.reorder(order),
            task: this.task.reorder(order),
            cohort: this.cohort.reorder(order),
            flags: this.flags.reorder(order),
            minutes: this.minutes.reorder(order),
            points: this.points.reorder(order),
        };
    }
}

const MAGIC = 'DJU1';
/** The columns in file order, widest first so each starts on a multiple of its size. */
const COLUMNS = [
    'user',
    'task',
    'minutes',
    'points',
    'day',
    'cohort',
    'flags',
    'userKinds',
] as const;

/** Returns the facts as bytes: a JSON header, then each column. */
export function encodeFacts(facts: UsageFacts): Buffer {
    const header = Buffer.from(
        JSON.stringify({
            builtAt: facts.builtAt,
            startDay: facts.startDay,
            cohorts: facts.cohorts,
            tasks: facts.tasks,
            rows: facts.rows,
            users: facts.userKinds.length,
            version: 2,
            signups: facts.signups,
        }),
    );
    const prefix = Buffer.alloc(8);
    prefix.write(MAGIC, 0, 'latin1');
    prefix.writeUInt32LE(header.length, 4);
    return Buffer.concat([
        prefix,
        header,
        ...COLUMNS.map((name) => {
            const data = facts[name];
            return Buffer.from(data.buffer, data.byteOffset, data.byteLength);
        }),
        Buffer.from(
            facts.userCreated.buffer,
            facts.userCreated.byteOffset,
            facts.userCreated.byteLength,
        ),
    ]);
}

/** Reads facts written by encodeFacts. */
export function decodeFacts(bytes: Buffer): UsageFacts {
    if (bytes.subarray(0, 4).toString('latin1') !== MAGIC) {
        throw new Error('Not a usage facts file');
    }
    const headerLength = bytes.readUInt32LE(4);
    const header = JSON.parse(bytes.subarray(8, 8 + headerLength).toString()) as Pick<
        UsageFacts,
        'builtAt' | 'startDay' | 'cohorts' | 'tasks' | 'rows'
    > & { users: number; version?: number; signups?: Record<string, [number, number]> };

    let offset = 8 + headerLength;
    /** Copies the next column out, so it is aligned whatever the header's length. */
    const read = (byteLength: number): ArrayBuffer => {
        const copy = new ArrayBuffer(byteLength);
        new Uint8Array(copy).set(bytes.subarray(offset, offset + byteLength));
        offset += byteLength;
        return copy;
    };

    const { rows, users, version, signups, ...rest } = header;
    return {
        ...rest,
        signups: signups ?? {},
        rows,
        user: new Uint32Array(read(rows * 4)),
        task: new Uint32Array(read(rows * 4)),
        minutes: new Int32Array(read(rows * 4)),
        points: new Float32Array(read(rows * 4)),
        day: new Uint16Array(read(rows * 2)),
        cohort: new Uint8Array(read(rows)),
        flags: new Uint8Array(read(rows)),
        userKinds: new Uint8Array(read(users)),
        // Files from before sign-up dates were saved end here.
        userCreated:
            (version ?? 1) >= 2 ? new Int32Array(read(users * 4)) : new Int32Array(users).fill(-1),
    };
}

const METRICS = 4; // updates, completed, minutes, points; members are counted apart

/**
 * Sums activity for a number of groups (periods, categories, tasks and so on),
 * and counts the distinct members of each.
 */
class GroupTotals {
    private readonly sums: Float64Array;
    private readonly members: Uint32Array;
    private readonly seen: Uint8Array;

    /**
     * @param groups The number of groups.
     * @param users The number of members.
     * @param splits 3 to also count Dojo and custom tasks apart, or 1.
     */
    constructor(
        groups: number,
        private readonly users: number,
        private readonly splits: 1 | 3,
    ) {
        this.sums = new Float64Array(groups * splits * METRICS);
        this.members = new Uint32Array(groups * splits);
        this.seen = new Uint8Array(groups * splits * users);
    }

    add(group: number, user: number, flags: number, minutes: number, points: number) {
        this.addTo(group * this.splits, user, flags, minutes, points);
        if (this.splits === 3) {
            const split = flags & FLAG_CUSTOM ? 2 : 1;
            this.addTo(group * 3 + split, user, flags, minutes, points);
        }
    }

    private addTo(slot: number, user: number, flags: number, minutes: number, points: number) {
        const at = slot * METRICS;
        this.sums[at]++;
        if (flags & FLAG_COMPLETED) this.sums[at + 1]++;
        this.sums[at + 2] += minutes;
        this.sums[at + 3] += points;
        const seenAt = slot * this.users + user;
        if (!this.seen[seenAt]) {
            this.seen[seenAt] = 1;
            this.members[slot]++;
        }
    }

    metrics(group: number, split = 0): AdminUsageMetrics {
        const slot = group * this.splits + split;
        const at = slot * METRICS;
        return {
            members: this.members[slot],
            updates: this.sums[at],
            completed: this.sums[at + 1],
            minutes: this.sums[at + 2],
            points: Math.round(this.sums[at + 3] * 100) / 100,
        };
    }

    split(group: number): AdminUsageSplit {
        return {
            all: this.metrics(group, 0),
            dojo: this.metrics(group, 1),
            custom: this.metrics(group, 2),
        };
    }
}

/** What the admin page asks the usage stats for. */
export interface UsageQuery {
    period: AdminUsagePeriod;
    tier: AdminUsageTier;
    /** A cohort, or empty for every cohort. */
    cohort: string;
    /** The key of the period to break down, or ADMIN_USAGE_OVERALL. */
    window: string;
}

/**
 * Counts the facts for one query: the activity of each period, and the
 * breakdowns (categories, cohorts, kinds of member, tasks) of one window.
 * @param facts The facts.
 * @param query What to count.
 * @param now The current time; periods run up to it.
 */
export function queryUsage(
    facts: UsageFacts,
    query: UsageQuery,
    now: Date,
): Omit<GetAdminUsageResponse, 'builtAt'> {
    const users = facts.userKinds.length;
    const tierIndex = query.tier === 'all' ? -1 : USAGE_KINDS.indexOf(query.tier);
    const cohortIndex = query.cohort ? facts.cohorts.indexOf(query.cohort) : -1;
    const anyCohort = !query.cohort;

    // The period each day falls in. Days are numbered from the first day with
    // progress, and run to today so that periods without progress show as zero.
    const today = Math.floor(now.getTime() / DAY_MS);
    const lastDay = facts.rows ? facts.day[facts.rows - 1] : 0;
    const dayCount = Math.max(lastDay, today - facts.startDay) + 1;
    const bucketOfDay = new Int32Array(dayCount);
    const keys: string[] = [];
    for (let d = 0; d < dayCount; d++) {
        const key = periodKey(facts.startDay + d, query.period);
        if (keys[keys.length - 1] !== key) keys.push(key);
        bucketOfDay[d] = keys.length - 1;
    }
    const limit = USAGE_PERIOD_LIMITS[query.period];
    const firstBucket = limit ? Math.max(0, keys.length - limit) : 0;

    let windowBucket = -1;
    if (query.window !== ADMIN_USAGE_OVERALL) {
        windowBucket = keys.indexOf(query.window);
    }
    const windowKey = windowBucket < 0 ? ADMIN_USAGE_OVERALL : query.window;

    const categoryNames: string[] = [];
    const categoryIndex = new Map<string, number>();
    const taskCategory = new Int32Array(facts.tasks.length);
    /** The position of each Dojo task among the Dojo tasks, or -1 for a custom task. */
    const dojoIndex = new Int32Array(facts.tasks.length).fill(-1);
    const dojoTasks: number[] = [];
    facts.tasks.forEach((task, i) => {
        let category = categoryIndex.get(task.category);
        if (category === undefined) {
            category = categoryNames.length;
            categoryIndex.set(task.category, category);
            categoryNames.push(task.category);
        }
        taskCategory[i] = category;
        if (!task.custom) {
            dojoIndex[i] = dojoTasks.length;
            dojoTasks.push(i);
        }
    });

    const bucketCount = keys.length - firstBucket;
    const periods = new GroupTotals(bucketCount, users, 3);
    const periodTiers = new GroupTotals(bucketCount * USAGE_KINDS.length, users, 1);
    const periodCategories = new GroupTotals(bucketCount * categoryNames.length, users, 1);
    const total = new GroupTotals(1, users, 3);
    const categories = new GroupTotals(categoryNames.length, users, 3);
    const cohorts = new GroupTotals(facts.cohorts.length, users, 3);
    const tiers = new GroupTotals(USAGE_KINDS.length, users, 3);
    const dojo = new GroupTotals(dojoTasks.length, users, 1);
    /** Custom tasks are many and each has few members, so they are counted sparsely. */
    const custom = new Map<number, AdminUsageMetrics>();
    const customSeen = new Set<number>();

    for (let i = 0; i < facts.rows; i++) {
        const user = facts.user[i];
        const kind = facts.userKinds[user];
        const cohort = facts.cohort[i];
        const tierOk = tierIndex < 0 || kind === tierIndex;
        const cohortOk = anyCohort || cohort === cohortIndex;
        if (!tierOk && !cohortOk) continue;

        const bucket = bucketOfDay[facts.day[i]];
        const flags = facts.flags[i];
        const minutes = facts.minutes[i];
        const points = facts.points[i];
        const both = tierOk && cohortOk;

        if (bucket >= firstBucket) {
            const at = bucket - firstBucket;
            if (cohortOk) {
                periodTiers.add(at * USAGE_KINDS.length + kind, user, flags, minutes, points);
            }
            if (both) {
                periods.add(at, user, flags, minutes, points);
                periodCategories.add(
                    at * categoryNames.length + taskCategory[facts.task[i]],
                    user,
                    flags,
                    minutes,
                    points,
                );
            }
        }
        if (windowBucket >= 0 && bucket !== windowBucket) continue;

        if (tierOk) cohorts.add(cohort, user, flags, minutes, points);
        if (cohortOk) tiers.add(kind, user, flags, minutes, points);
        if (!both) continue;

        const task = facts.task[i];
        total.add(0, user, flags, minutes, points);
        categories.add(taskCategory[task], user, flags, minutes, points);
        if (dojoIndex[task] >= 0) {
            dojo.add(dojoIndex[task], user, flags, minutes, points);
            continue;
        }

        let metrics = custom.get(task);
        if (!metrics) {
            metrics = { members: 0, updates: 0, completed: 0, minutes: 0, points: 0 };
            custom.set(task, metrics);
        }
        metrics.updates++;
        if (flags & FLAG_COMPLETED) metrics.completed++;
        metrics.minutes += minutes;
        metrics.points += points;
        const seen = task * users + user;
        if (!customSeen.has(seen)) {
            customSeen.add(seen);
            metrics.members++;
        }
    }

    const periodRows: AdminUsagePeriodRow[] = [];
    for (let b = firstBucket; b < keys.length; b++) {
        const at = b - firstBucket;
        const tierRows: Record<string, { members: number; minutes: number }> = {};
        USAGE_KINDS.forEach((kind, k) => {
            const { members, minutes } = periodTiers.metrics(at * USAGE_KINDS.length + k);
            tierRows[kind] = { members, minutes };
        });
        const categoryRows: Record<string, number> = {};
        categoryNames.forEach((name, c) => {
            const { minutes } = periodCategories.metrics(at * categoryNames.length + c);
            if (minutes > 0) categoryRows[name] = minutes;
        });
        periodRows.push({
            key: keys[b],
            ...periods.split(at),
            tiers: tierRows,
            categories: categoryRows,
        });
    }

    const groupRows = (names: readonly string[], totals: GroupTotals): AdminUsageGroupRow[] =>
        names.map((name, i) => ({ name, ...totals.split(i) }));
    const taskRow = (task: number, metrics: AdminUsageMetrics): AdminUsageTaskRow => ({
        id: facts.tasks[task].id,
        name: facts.tasks[task].name,
        category: facts.tasks[task].category,
        custom: facts.tasks[task].custom,
        ...metrics,
    });
    const mostPopular = (a: AdminUsageTaskRow, b: AdminUsageTaskRow) =>
        b.members - a.members || b.updates - a.updates || a.name.localeCompare(b.name);

    const dojoRows = dojoTasks.map((task, i) => taskRow(task, dojo.metrics(i)));
    /** Current Dojo tasks open to the cohort asked for; only these can be "least popular". */
    const openRows = dojoRows.filter((_, i) => {
        const open = facts.tasks[dojoTasks[i]].cohorts;
        return open && (anyCohort ? open.length > 0 : open.includes(cohortIndex));
    });

    return {
        period: query.period,
        tier: query.tier,
        cohort: query.cohort,
        firstDay: facts.rows ? fromEpochDay(facts.startDay) : '',
        periods: periodRows,
        window: {
            key: windowKey,
            total: total.split(0),
            categories: groupRows(categoryNames, categories)
                .filter((row) => row.all.updates > 0)
                .sort((a, b) => b.all.minutes - a.all.minutes || a.name.localeCompare(b.name)),
            cohorts: groupRows(facts.cohorts, cohorts),
            tiers: groupRows(USAGE_KINDS, tiers),
            topTasks: dojoRows
                .filter((row) => row.updates > 0)
                .sort(mostPopular)
                .slice(0, USAGE_TASK_LIMIT),
            bottomTasks: [...openRows]
                .sort(
                    (a, b) =>
                        a.members - b.members ||
                        a.updates - b.updates ||
                        a.name.localeCompare(b.name),
                )
                .slice(0, USAGE_TASK_LIMIT),
            topCustomTasks: [...custom.entries()]
                .map(([task, metrics]) =>
                    taskRow(task, { ...metrics, points: Math.round(metrics.points * 100) / 100 }),
                )
                .sort(mostPopular)
                .slice(0, USAGE_TASK_LIMIT),
            dojoTasks: openRows.length,
            dojoTasksUsed: openRows.filter((row) => row.updates > 0).length,
        },
    };
}

/**
 * The training side of the scorecard: members who logged training (all, free,
 * paying), tasks completed and minutes logged. Ends on the last full day
 * before the facts were built.
 */
export function usageScorecard(facts: UsageFacts): AdminScorecard {
    const endDay = ScorecardBuilder.lastFullDay(new Date(facts.builtAt));
    const card = new ScorecardBuilder(endDay);
    const memberKeys = ['activeMembers', 'activeFree', 'activePaying'];
    card.declare(...memberKeys, 'tasksCompleted', 'minutes');

    const free = USAGE_KINDS.indexOf('free');
    const paying = USAGE_KINDS.indexOf('paying');
    const firstDay = endDay - 2 * Math.max(...ADMIN_SCORE_WINDOWS) + 1;
    const days = new Map<number, Set<number>>();
    for (let row = facts.rows - 1; row >= 0; row--) {
        const day = facts.startDay + facts.day[row];
        if (day < firstDay) break; // rows are sorted by day
        if (day > endDay) continue;
        if (facts.flags[row] & FLAG_COMPLETED) card.add('tasksCompleted', day);
        card.add('minutes', day, facts.minutes[row]);
        const user = facts.user[row];
        let seen = days.get(user);
        if (!seen) days.set(user, (seen = new Set()));
        seen.add(day);
    }
    for (const [user, seen] of days) {
        card.addMember('activeMembers', seen);
        const kind = facts.userKinds[user];
        if (kind === free) card.addMember('activeFree', seen);
        if (kind === paying) card.addMember('activePaying', seen);
    }
    return card.build();
}

/** Returns the usage response when the facts have never been built. */
export function emptyUsage(query: UsageQuery): GetAdminUsageResponse {
    const zero = (): AdminUsageMetrics => ({
        members: 0,
        updates: 0,
        completed: 0,
        minutes: 0,
        points: 0,
    });
    return {
        builtAt: null,
        period: query.period,
        tier: query.tier,
        cohort: query.cohort,
        firstDay: '',
        periods: [],
        window: {
            key: ADMIN_USAGE_OVERALL,
            total: { all: zero(), dojo: zero(), custom: zero() },
            categories: [],
            cohorts: [],
            tiers: [],
            topTasks: [],
            bottomTasks: [],
            topCustomTasks: [],
            dojoTasks: 0,
            dojoTasksUsed: 0,
        },
    };
}
