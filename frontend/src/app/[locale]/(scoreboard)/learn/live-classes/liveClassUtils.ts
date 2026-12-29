import { getCohortRangeInt } from '@jackstenglein/chess-dojo-common/src/database/cohort';
import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import { LiveClass } from '@jackstenglein/chess-dojo-common/src/liveClasses/api';

const RECORDING_DATE_REGEX = /\d{4}(-|\/)\d{2}(-|\/)\d{2}/;

/**
 * Formats a recording date string.
 * @param dateStr - The date string to format.
 * @returns The formatted date string.
 */
export function formatRecordingDate(dateStr: string): string {
    const match = RECORDING_DATE_REGEX.exec(dateStr);
    return match ? match[0] : dateStr;
}

/**
 * Formats a recording duration in seconds as m:ss or h:mm:ss.
 * @param durationSeconds - The duration in seconds.
 * @returns The formatted duration string, or undefined if duration is missing/invalid.
 */
export function formatRecordingDuration(durationSeconds?: number): string | undefined {
    if (durationSeconds == null || durationSeconds < 0 || !Number.isFinite(durationSeconds)) {
        return undefined;
    }

    const totalSeconds = Math.floor(durationSeconds);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    if (hours > 0) {
        return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

/**
 * Checks if a live class matches a search query.
 * @param c - The live class to check.
 * @param query - The search query to check.
 * @returns True if the live class matches the search query.
 */
export function matchesSearch(c: LiveClass, query: string): boolean {
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return (
        c.name.toLowerCase().includes(q) ||
        c.teacher?.toLowerCase().includes(q) ||
        (c.description?.toLowerCase().includes(q) ?? false)
    );
}

/**
 * Gets the unique tags from a list of live classes.
 * @param classes - The live classes to get the unique tags from.
 * @returns The unique tags.
 */
export function getUniqueTags(classes: LiveClass[]): string[] {
    const set = new Set<string>();
    for (const c of classes) {
        for (const tag of c.tags ?? []) {
            if (tag.trim()) set.add(tag.trim());
        }
    }
    return [...set].sort();
}

/**
 * Checks if a live class matches a tag filter.
 * @param c - The live class to check.
 * @param selectedTags - The tags to check.
 * @returns True if the live class matches the tag filter.
 */
export function matchesTagFilter(c: LiveClass, selectedTags: string[]): boolean {
    if (selectedTags.length === 0) return true;
    const classTags = new Set(c.tags ?? []);
    return selectedTags.some((t) => classTags.has(t) || c.type === t);
}

/** The cohort levels for filtering live classes. */
export const COHORT_LEVELS = [
    { value: 'all', label: 'All Levels', min: 0, max: Infinity },
    { value: 'beginner', label: 'Beginner (0-1000)', min: 0, max: 1000 },
    { value: 'intermediate', label: 'Intermediate (1000-1500)', min: 1000, max: 1500 },
    { value: 'advanced', label: 'Advanced (1500-2000)', min: 1500, max: 2000 },
    { value: 'expert', label: 'Expert (2000+)', min: 2000, max: Infinity },
] as const;

/** The value of a cohort level. */
export type CohortLevelValue = (typeof COHORT_LEVELS)[number]['value'];

/**
 * Checks if two ranges overlap.
 * @param a - The first range.
 * @param b - The second range.
 * @returns True if the ranges overlap.
 */
function rangesOverlap(a: { min: number; max: number }, b: { min: number; max: number }): boolean {
    return a.min <= b.max && b.min <= a.max;
}

/**
 * Checks if a live class matches a cohort level.
 * @param c - The live class to check.
 * @param level - The cohort level to check.
 * @returns True if the live class matches the cohort level.
 */
export function matchesCohortLevel(c: LiveClass, level: CohortLevelValue): boolean {
    if (level === 'all') return true;
    const levelDef = COHORT_LEVELS.find((l) => l.value === level);
    if (!levelDef || levelDef.value === 'all') return true;

    const [min, max] = getCohortRangeInt(c.cohortRange);
    return rangesOverlap({ min, max }, { min: levelDef.min, max: levelDef.max });
}

/**
 * Returns the URL slug for a live class.
 * @param liveClass - The live class to get the slug for.
 * @returns The URL slug for the live class.
 */
export function getLiveClassSlug(liveClass: LiveClass): string {
    return liveClass.id ?? encodeURIComponent(liveClass.name);
}

/**
 * Returns the href for a live class recordings page.
 * @param liveClass - The live class to get the href for.
 * @returns The href for the live class recordings page.
 */
export function getLiveClassHref(liveClass: LiveClass): string {
    return `/learn/live-classes/${getLiveClassSlug(liveClass)}`;
}

/**
 * Returns the href for the page showing the homework of a class.
 * @param liveClass - The live class the homework belongs to.
 * @param date - The date of the class the homework was set for.
 */
export function getHomeworkHref(liveClass: LiveClass, date: string): string {
    return `${getLiveClassHref(liveClass)}/homework/${date}`;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Returns the date the next class is expected: whole weeks after the last recording, and not
 * in the past. Falls back to today for a class without recordings.
 * @param liveClass - The live class.
 * @param today - Today's date, as YYYY-MM-DD.
 */
export function getNextClassDate(liveClass: LiveClass, today: string): string {
    const last = liveClass.recordings.map((r) => r.date).sort()[liveClass.recordings.length - 1];
    if (!last) {
        return today;
    }
    const daysSince = (Date.parse(today) - Date.parse(last)) / DAY_MS;
    const weeks = Math.max(1, Math.ceil(daysSince / 7));
    const next = Date.parse(last) + weeks * 7 * DAY_MS;
    return Number.isNaN(next) ? today : new Date(next).toISOString().slice(0, 10);
}

/**
 * Finds a live class by its URL slug.
 * @param classes - The live classes to search.
 * @param slug - The URL slug to find.
 * @returns The matching live class, if any.
 */
export function findLiveClassBySlug(classes: LiveClass[], slug: string): LiveClass | undefined {
    const decodedName = decodeURIComponent(slug);
    return classes.find((c) => c.id === slug || c.name === decodedName);
}

/**
 * Compares two live classes for sorting.
 * @param a - The first live class to compare.
 * @param b - The second live class to compare.
 * @returns A negative number if the first live class sorts before the second, a positive number if the first live class sorts after the second, or 0 if they are equal.
 */
export function compareLiveClasses(a: LiveClass, b: LiveClass): number {
    if (a.type !== b.type) {
        if (a.type === SubscriptionTier.Lecture) return -1;
        if (b.type === SubscriptionTier.Lecture) return 1;
    }

    const [aMin, aMax] = getCohortRangeInt(a.cohortRange);
    const [bMin, bMax] = getCohortRangeInt(b.cohortRange);

    if (aMin !== bMin) {
        return aMin - bMin;
    }
    if (aMax !== bMax) {
        return aMax - bMax;
    }

    return a.name.localeCompare(b.name);
}
