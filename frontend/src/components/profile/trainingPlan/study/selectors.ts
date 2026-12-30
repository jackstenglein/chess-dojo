import { GameKey } from '@/database/game';
import {
    CustomTask,
    getCurrentScore,
    isRequirement,
    Requirement,
    RequirementProgress,
    ScoreboardDisplay,
} from '@/database/requirement';
import { TimelineEntry, TimelineStudyItem } from '@/database/timeline';
import { ALL_COHORTS, compareCohorts, dojoCohorts, User } from '@/database/user';
import { DateTime } from 'luxon';
import { StudyItem } from './book';
import { ItemMode, ItemPlan } from './courseEditor';

/** Select the task's cohort using the same rules as the task dialog. */
export function taskCohort(task: Requirement | CustomTask, user: User): string {
    const options = task.counts[ALL_COHORTS] ? dojoCohorts : Object.keys(task.counts);
    if (options.includes(user.dojoCohort)) {
        return user.dojoCohort;
    }
    return [...options].sort(compareCohorts)[0] ?? user.dojoCohort;
}

/**
 * Select the URL's item if it exists. Otherwise select the first item outside the completed
 * range that is owned or has no working copy. Fall back to the first item.
 */
export function chooseCurrent(
    items: StudyItem[],
    urlKey: string | null,
    copies: Map<string, GameKey>,
    passed = new Set<string>(),
): StudyItem | undefined {
    const fromUrl = urlKey ? items.find((item) => item.key === urlKey) : undefined;
    if (fromUrl) {
        return fromUrl;
    }
    return (
        items.find(
            (item) => !passed.has(item.key) && (item.kind === 'own' || !copies.has(item.key)),
        ) ?? items[0]
    );
}

/** Substitute the cohort's target count into the task name. */
export function taskTitle(task: Requirement | CustomTask, cohort: string): string {
    const count = task.counts[cohort] ?? task.counts[ALL_COHORTS] ?? 0;
    return task.name.replaceAll('{{count}}', String(count));
}

/** Remove a trailing "s" for labels such as "exercise 421". Assumes regular English plurals. */
export function singularUnit(unit: string): string {
    return unit.endsWith('s') ? unit.slice(0, -1) : unit;
}

/** The item keys marked done for this task, from the student's timeline. */
export function doneKeys(entries: TimelineEntry[], taskId: string): Set<string> {
    const keys = new Set<string>();
    for (const entry of entries) {
        if (entry.requirementId !== taskId) continue;
        for (const item of studyEntry(entry)?.studyInfo.items ?? []) {
            keys.add(item.key);
        }
    }
    return keys;
}

/** A Reader entry with its legacy or omitted item list normalized. */
export type StudyEntry = TimelineEntry & { studyInfo: { items: TimelineStudyItem[] } };

export function studyEntry(entry: TimelineEntry): StudyEntry | undefined {
    const info = entry.studyInfo;
    if (info?.items?.length) return { ...entry, studyInfo: { ...info, items: info.items } };
    if (!info || !('itemKey' in info) || !info.itemKey) return undefined;
    const item = {
        key: info.itemKey,
        name: info.itemName,
        minutes: entry.minutesSpent,
        at: entry.createdAt,
    };
    return { ...entry, studyInfo: { items: [item] } };
}

/**
 * Find the latest Reader entry for this task today in local time.
 * Compare creation times because the server sorts entries within a day by random ID.
 */
export function dayEntry(
    entries: TimelineEntry[],
    taskId: string,
    now: DateTime,
    cohort?: string,
): StudyEntry | undefined {
    let latest: StudyEntry | undefined;
    for (const entry of entries) {
        if (
            entry.requirementId === taskId &&
            (cohort === undefined || entry.cohort === cohort) &&
            entry.studyInfo &&
            DateTime.fromISO(entry.date || entry.createdAt).hasSame(now, 'day') &&
            (!latest || entry.createdAt > latest.createdAt)
        ) {
            // After the final Undo, the server omits the empty items list on read.
            latest = studyEntry(entry) ?? {
                ...entry,
                studyInfo: { ...entry.studyInfo, items: [] },
            };
        }
    }
    return latest;
}

/** Match the count key used by getCurrentCount and the progress handler. */
function countKey(task: Requirement | CustomTask, cohort: string): string {
    return task.numberOfCohorts === 0 || task.numberOfCohorts === 1 ? ALL_COHORTS : cohort;
}

/** Sum all cohorts for shared goals. Weekly goals also store a cumulative total. */
export function minuteGoalTotal(
    task: Requirement | CustomTask,
    cohort: string,
    progress: RequirementProgress | undefined,
) {
    if (task.scoreboardDisplay !== ScoreboardDisplay.Minutes) return undefined;
    const minutes = progress?.minutesSpent ?? {};
    return countKey(task, cohort) === ALL_COHORTS
        ? Object.values(minutes).reduce((sum, value) => sum + value, 0)
        : (minutes[cohort] ?? 0);
}

export interface DayEdit {
    entry: TimelineEntry;
    progress: RequirementProgress;
}

/**
 * Match the server's score change for the day. Custom tasks earn no points.
 * Undoing the last item keeps the entry and its minutes.
 */
export function editDayEntry(
    entry: TimelineEntry,
    change: {
        studyInfo: StudyEntry['studyInfo'];
        newCount: number;
        /** Add these minutes to both the entry and the task total. */
        minutes: number;
        task: Requirement | CustomTask;
        cohort: string;
        progress: RequirementProgress | undefined;
        /** When the change happened, RFC 3339. */
        at: string;
    },
): DayEdit {
    const { studyInfo, newCount, minutes, task, cohort, at } = change;
    const key = countKey(task, cohort);
    const base: RequirementProgress = {
        requirementId: task.id,
        minutesSpent: {},
        updatedAt: '',
        ...change.progress,
    };
    const score = (count: number) =>
        isRequirement(task)
            ? getCurrentScore(cohort, task, { ...base, counts: { ...base.counts, [key]: count } })
            : 0;
    const edited: TimelineEntry = {
        ...entry,
        newCount,
        dojoPoints: score(newCount) - score(entry.previousCount),
        totalDojoPoints: score(newCount),
        minutesSpent: entry.minutesSpent + minutes,
        totalMinutesSpent: entry.totalMinutesSpent + minutes,
        studyInfo,
    };
    return {
        entry: edited,
        progress: {
            ...base,
            counts: { ...base.counts, [key]: newCount },
            minutesSpent: {
                ...base.minutesSpent,
                [cohort]: (base.minutesSpent[cohort] ?? 0) + minutes,
            },
            updatedAt: at,
        },
    };
}

/**
 * A workbook carries one count across cohorts and either starts above zero or has different
 * targets by cohort. Exclude custom tasks and per-cohort sets such as Study Master Games.
 */
export function isWorkbook(task: Requirement | CustomTask): boolean {
    if (
        !isRequirement(task) ||
        task.numberOfCohorts !== 1 ||
        task.scoreboardDisplay === ScoreboardDisplay.Minutes
    ) {
        return false;
    }
    if (task.startCount > 0) {
        return true;
    }
    const targets = Object.entries(task.counts)
        .filter(([cohort]) => cohort !== ALL_COHORTS)
        .map(([, count]) => count);
    return new Set(targets).size > 1;
}

/** How a workbook's items relate to its count. Mapped only when the book has one item per unit. */
export interface BookMapping {
    mapped: boolean;
    startCount: number;
    /** The task's unit for the count, lower case. Empty for a set. */
    unit: string;
}

export function bookMapping(task: Requirement | CustomTask, itemCount: number): BookMapping {
    if (!isWorkbook(task)) {
        return { mapped: false, startCount: 0, unit: '' };
    }
    const startCount = task.startCount ?? 0;
    const targets = Object.entries(task.counts)
        .filter(([cohort]) => cohort !== ALL_COHORTS)
        .map(([, count]) => count);
    const end = targets.length > 0 ? Math.max(...targets) : (task.counts[ALL_COHORTS] ?? 0);
    return {
        mapped: itemCount === end - startCount,
        startCount,
        unit: task.progressBarSuffix.trim().toLowerCase(),
    };
}

/**
 * Done tracks elapsed time for minute goals. It counts items for custom tasks, mapped
 * workbooks and tasks without a suffix.
 * Other tasks require a manual count because one item may cover several pages or chapters.
 */
export function countsItems(task: Requirement | CustomTask, mapping: BookMapping): boolean {
    if (task.scoreboardDisplay === ScoreboardDisplay.Minutes) return false;
    return !isRequirement(task) || mapping.mapped || !task.progressBarSuffix.trim();
}

/** For a mapped book, include items from `startCount + 1` through the cohort target. */
export function cohortSlice(
    items: StudyItem[],
    task: Requirement | CustomTask,
    cohort: string,
    mapping: BookMapping,
): StudyItem[] {
    if (!mapping.mapped) {
        return items;
    }
    const target = task.counts[cohort] ?? task.counts[ALL_COHORTS] ?? 0;
    return items.slice(0, Math.max(0, target - mapping.startCount));
}

/**
 * Infer progress recorded before the reader tracked individual marks. Subtract explicit marks from
 * the completed item count and return the earliest unmarked keys for the remainder.
 */
export function pointerDone(
    items: StudyItem[],
    pointer: number,
    mapping: BookMapping,
    marks: ReadonlySet<string>,
): Set<string> {
    if (!mapping.mapped) {
        return new Set();
    }
    const marked = items.filter((item) => marks.has(item.key)).length;
    let remainder = Math.max(0, pointer - mapping.startCount - marked);
    const keys = new Set<string>();
    for (const item of items) {
        if (remainder === 0) break;
        if (marks.has(item.key)) continue;
        keys.add(item.key);
        remainder -= 1;
    }
    return keys;
}

export type StudyMode =
    | { kind: 'read' }
    | { kind: 'book' }
    | { kind: 'lesson' }
    | { kind: 'solve' | 'memorize'; playBothSides: boolean };

const MODES: Record<ItemMode, StudyMode> = {
    read: { kind: 'read' },
    solve: { kind: 'solve', playBothSides: false },
    memorize: { kind: 'memorize', playBothSides: true },
    lesson: { kind: 'lesson' },
    book: { kind: 'book' },
};

export function planMode(plan: ItemPlan): StudyMode {
    return MODES[plan.mode];
}

export function resolveMode(preset: StudyMode, override?: StudyMode['kind']): StudyMode {
    return override ? MODES[override] : preset;
}
