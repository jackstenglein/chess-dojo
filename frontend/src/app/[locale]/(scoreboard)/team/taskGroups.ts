import {
    addDays,
    ProjectThread,
    ProjectUpdate,
    TASK_REPEAT_LABELS,
    TeamProject,
    TeamTask,
} from '@jackstenglein/chess-dojo-common/src/teamTasks/api';

/** A heading and the tasks under it. */
export interface TaskGroup {
    name: 'Urgent' | 'Overdue' | 'Today' | 'Upcoming' | 'No due date';
    tasks: TeamTask[];
}

/** Orders tasks with the urgent ones first, then soonest first and undated last. */
function byUrgency(a: TeamTask, b: TeamTask): number {
    return (
        Number(b.urgent) - Number(a.urgent) ||
        (a.dueDate || '9999').localeCompare(b.dueDate || '9999') ||
        a.title.localeCompare(b.title)
    );
}

/**
 * Sorts the open tasks under headings, leaving out empty ones: the urgent tasks first, then
 * the others by when they are due.
 */
export function groupTasks(tasks: TeamTask[], today: string): TaskGroup[] {
    const all = tasks.filter((t) => t.status === 'open').sort(byUrgency);
    const open = all.filter((t) => !t.urgent);
    const groups: TaskGroup[] = [
        { name: 'Urgent', tasks: all.filter((t) => t.urgent) },
        { name: 'Overdue', tasks: open.filter((t) => t.dueDate && t.dueDate < today) },
        { name: 'Today', tasks: open.filter((t) => t.dueDate === today) },
        { name: 'Upcoming', tasks: open.filter((t) => t.dueDate > today) },
        { name: 'No due date', tasks: open.filter((t) => !t.dueDate) },
    ];
    return groups.filter((g) => g.tasks.length > 0);
}

/** Returns the open tasks with what to do first at the top. */
export function openTasks(tasks: TeamTask[]): TeamTask[] {
    return tasks.filter((t) => t.status === 'open').sort(byUrgency);
}

/** How long an important update stays above newer ones. */
const IMPORTANT_DAYS = 14;

/** Puts the important updates of the last two weeks first. Expects the latest ones first. */
export function importantFirst(updates: ProjectUpdate[], now: Date): ProjectUpdate[] {
    const since = new Date(now.getTime() - IMPORTANT_DAYS * 24 * 60 * 60 * 1000).toISOString();
    const isTop = (u: ProjectUpdate) => u.important && u.createdAt >= since;
    return [...updates.filter(isTop), ...updates.filter((u) => !isTop(u))];
}

/** The open tasks of one person. Each task is in one list only. */
export interface PersonTasks {
    urgent: TeamTask[];
    /** One-time tasks. */
    current: TeamTask[];
    recurring: TeamTask[];
}

/** Sorts the tasks of one person into what is urgent, current and recurring. */
export function groupForPerson(tasks: TeamTask[]): PersonTasks {
    const open = tasks.filter((t) => t.status === 'open').sort(byUrgency);
    const rest = open.filter((t) => !t.urgent);
    return {
        urgent: open.filter((t) => t.urgent),
        current: rest.filter((t) => t.repeat === 'none'),
        recurring: rest.filter((t) => t.repeat !== 'none'),
    };
}

/** Returns the tags of the open tasks with how many have each, by name. */
export function countTags(tasks: TeamTask[]): { tag: string; count: number }[] {
    const counts = new Map<string, number>();
    for (const tag of tasks.filter((t) => t.status === 'open').flatMap((t) => t.tags)) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
    return [...counts]
        .map(([tag, count]) => ({ tag, count }))
        .sort((a, b) => a.tag.localeCompare(b.tag));
}

/** Returns the finished tasks, latest first. */
export function finishedTasks(tasks: TeamTask[]): TeamTask[] {
    return tasks
        .filter((t) => t.status === 'done')
        .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''));
}

/** Returns a due date as people say it, e.g. "Tomorrow" or "Mon, Jan 4". */
export function dueLabel(day: string, today: string): string {
    if (day === today) {
        return 'Today';
    }
    if (day === addDays(today, 1)) {
        return 'Tomorrow';
    }
    if (day === addDays(today, -1)) {
        return 'Yesterday';
    }
    return new Intl.DateTimeFormat('en-US', {
        timeZone: 'UTC',
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        ...(day.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }),
    }).format(new Date(`${day}T00:00:00Z`));
}

/** The project and thread a task is in, as far as they still exist. */
export interface TaskPlace {
    project?: TeamProject;
    thread?: ProjectThread;
}

/** Finds the project and thread a task is in. */
export function placeOf(
    task: Pick<TeamTask, 'projectId' | 'threadId'>,
    projects: TeamProject[],
): TaskPlace {
    const project = projects.find((p) => p.id === task.projectId);
    return { project, thread: project?.threads.find((t) => t.id === task.threadId) };
}

/** A thread of a project and the open tasks in it. Tasks in no thread have no thread here. */
export interface ThreadGroup {
    thread?: ProjectThread;
    tasks: TeamTask[];
}

/** Sorts the open tasks of a project by thread, the urgent ones first. */
export function groupByThread(project: TeamProject, tasks: TeamTask[]): ThreadGroup[] {
    const open = tasks
        .filter((t) => t.status === 'open' && t.projectId === project.id)
        .sort(byUrgency);
    const ids = new Set(project.threads.map((t) => t.id));
    const loose = open.filter((t) => !ids.has(t.threadId));
    return [
        ...(loose.length > 0 || project.threads.length === 0 ? [{ tasks: loose }] : []),
        ...project.threads.map((thread) => ({
            thread,
            tasks: open.filter((t) => t.threadId === thread.id),
        })),
    ];
}

/** Returns a number with its ordinal ending, e.g. "1st". */
function ordinal(n: number): string {
    const ending = { one: 'st', two: 'nd', few: 'rd' } as Record<string, string>;
    return `${n}${ending[new Intl.PluralRules('en-US', { type: 'ordinal' }).select(n)] ?? 'th'}`;
}

/** Returns how often a task repeats as people say it, e.g. "Every Monday". */
export function repeatLabel({
    repeat,
    dueDate,
    repeatDay,
}: Pick<TeamTask, 'repeat' | 'dueDate' | 'repeatDay'>): string {
    if (!dueDate) {
        return TASK_REPEAT_LABELS[repeat];
    }
    const weekday = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long' }).format(
        new Date(`${dueDate}T00:00:00Z`),
    );
    switch (repeat) {
        case 'weekly':
            return `Every ${weekday}`;
        case 'biweekly':
            return `Every other ${weekday}`;
        case 'monthly':
            return `Monthly on the ${ordinal(repeatDay ?? Number(dueDate.slice(8)))}`;
        default:
            return TASK_REPEAT_LABELS[repeat];
    }
}
