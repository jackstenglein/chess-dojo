import type { CourseRef } from './courseEditor';

/** The first assigned course provides the cover, About text and Manage link even when empty. */
export function courseOverviewPart<T>(parts: readonly T[]): T | undefined {
    return parts[0];
}

export function courseManageHref(ref: CourseRef, taskId?: string): string {
    const path = `/study/course/${encodeURIComponent(ref.type)}/${encodeURIComponent(ref.id)}/manage`;
    return taskId ? `${path}?${new URLSearchParams({ task: taskId })}` : path;
}
