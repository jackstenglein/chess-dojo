import { addDays, TeamTask } from '@jackstenglein/chess-dojo-common/src/teamTasks/api';

/** A heading and the tasks under it. */
export interface TaskGroup {
    name: 'Overdue' | 'Today' | 'Upcoming' | 'No due date';
    tasks: TeamTask[];
}

/** Sorts the open tasks under headings by when they are due, leaving out empty headings. */
export function groupTasks(tasks: TeamTask[], today: string): TaskGroup[] {
    const open = tasks
        .filter((t) => t.status === 'open')
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title));
    const groups: TaskGroup[] = [
        { name: 'Overdue', tasks: open.filter((t) => t.dueDate && t.dueDate < today) },
        { name: 'Today', tasks: open.filter((t) => t.dueDate === today) },
        { name: 'Upcoming', tasks: open.filter((t) => t.dueDate > today) },
        { name: 'No due date', tasks: open.filter((t) => !t.dueDate) },
    ];
    return groups.filter((g) => g.tasks.length > 0);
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
