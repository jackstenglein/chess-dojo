import { z } from 'zod';

/** The partition keys of the team tasks table. */
export const TEAM_TASK_TYPE = 'TASK';
export const TEAM_MEMBER_TYPE = 'MEMBER';
export const TEAM_PROJECT_TYPE = 'PROJECT';
export const TEAM_UPDATE_TYPE = 'UPDATE';

/** The time zone that decides which day it is for the team. */
export const TEAM_TIME_ZONE = 'America/New_York';

/** The path of the team tasks page. */
export const TEAM_TASKS_PATH = '/team-tasks';

/** How many days a finished task is kept. */
export const DONE_TASK_DAYS = 90;

/** What someone on the team can do. */
export const TEAM_ROLES = ['manager', 'member'] as const;

/**
 * What someone on the team can do. Managers do everything. Members see every task, finish
 * the ones assigned to them, and add and edit tasks for themselves. Whoever is in charge of
 * a project also runs the tasks and threads in it, whatever their role.
 */
export type TeamRole = (typeof TEAM_ROLES)[number];

/** How often a task comes back after it is finished. */
export const TASK_REPEATS = ['none', 'daily', 'weekdays', 'weekly', 'biweekly', 'monthly'] as const;

/** How often a task comes back after it is finished. */
export type TaskRepeat = (typeof TASK_REPEATS)[number];

/** The names of the repeats, as shown to the team. */
export const TASK_REPEAT_LABELS: Record<TaskRepeat, string> = {
    none: 'Does not repeat',
    daily: 'Every day',
    weekdays: 'Every weekday',
    weekly: 'Every week',
    biweekly: 'Every 2 weeks',
    monthly: 'Every month',
};

/** Someone on the team. */
export interface TeamMember {
    type: typeof TEAM_MEMBER_TYPE;
    /** Their username. */
    id: string;
    displayName: string;
    role: TeamRole;
}

/** The colors a project can have. */
export const PROJECT_COLORS = [
    'orange',
    'blue',
    'green',
    'purple',
    'red',
    'teal',
    'pink',
    'yellow',
] as const;

/** The color of a project. */
export type ProjectColor = (typeof PROJECT_COLORS)[number];

/** The most threads a project can have. */
export const MAX_THREADS = 50;

/** A line of work in a project, which groups its tasks. */
export interface ProjectThread {
    id: string;
    name: string;
}

/** A request to add a project. */
export const createTeamProjectSchema = z.object({
    name: z.string().trim().min(1).max(100),
    /** The username of the person in charge. */
    owner: z.string().min(1),
    color: z.enum(PROJECT_COLORS).default('orange'),
    /** What the project is about: its goal, vision and anything worth knowing. */
    details: z.string().trim().max(10000).default(''),
    /** The threads in order. New ones have no id yet. */
    threads: z
        .array(z.object({ id: z.string().default(''), name: z.string().trim().min(1).max(100) }))
        .max(MAX_THREADS)
        .default([]),
});

/** A request to change a project. */
export const updateTeamProjectSchema = createTeamProjectSchema.extend({ id: z.string().min(1) });

/** A request that only names a project. */
export const teamProjectIdSchema = z.object({ id: z.string().min(1) });

/** The fields of a project that people fill in. */
export type TeamProjectFields = z.infer<typeof createTeamProjectSchema>;

/** A project of the team, with one person in charge. */
export interface TeamProject extends TeamProjectFields {
    type: typeof TEAM_PROJECT_TYPE;
    id: string;
    /** The name of the person in charge. */
    ownerName: string;
    threads: ProjectThread[];
    createdAt: string;
    createdBy: string;
    updatedAt: string;
}

/** The longest update, in characters. */
export const MAX_UPDATE_LENGTH = 5000;

/** A request to post an update on a project, named by its id. */
export const createProjectUpdateSchema = z.object({
    id: z.string().min(1),
    text: z.string().trim().min(1).max(MAX_UPDATE_LENGTH),
    important: z.boolean().default(false),
});

/** A request that only names an update of a project. */
export const projectUpdateIdSchema = z.object({
    id: z.string().min(1),
    updateId: z.string().min(1),
});

/** An update that someone posted on a project. */
export interface ProjectUpdate {
    type: typeof TEAM_UPDATE_TYPE;
    /** Starts with the id of the project and the time, so updates are saved in order. */
    id: string;
    projectId: string;
    text: string;
    /** Whether everyone should see it, which puts it first on the dashboard. */
    important: boolean;
    /** The username of who posted it. */
    author: string;
    authorName: string;
    createdAt: string;
}

/** Updates of one or all projects, latest first. */
export interface ListProjectUpdatesResponse {
    updates: ProjectUpdate[];
}

/** The most subtasks and tags a task can have, and the longest tag. */
export const MAX_SUBTASKS = 50;
export const MAX_TAGS = 10;
export const MAX_TAG_LENGTH = 30;

/** A step of a task, with its own checkbox. */
export interface Subtask {
    id: string;
    title: string;
    done: boolean;
}

/** Returns a tag as it is saved, so "#Video" and "video" are the same one. */
export function normalizeTag(tag: string): string {
    return tag.trim().replace(/^#+/, '').trim().replace(/\s+/g, ' ').toLowerCase();
}

const taskFieldsObject = z.object({
    title: z.string().trim().min(1).max(200),
    notes: z.string().trim().max(5000).default(''),
    /** The username of the person responsible. */
    assignee: z.string().min(1),
    /** The day the task is due, as YYYY-MM-DD. Empty if it has no due date. */
    dueDate: z.union([z.iso.date(), z.literal('')]).default(''),
    repeat: z.enum(TASK_REPEATS).default('none'),
    /** The project the task is part of. Empty if it is in none. */
    projectId: z.string().default(''),
    /** The thread of the project the task is in. Empty if it is in none. */
    threadId: z.string().default(''),
    /** Whether the task goes above all others. */
    urgent: z.boolean().default(false),
    tags: z
        .array(z.string().transform(normalizeTag).pipe(z.string().min(1).max(MAX_TAG_LENGTH)))
        .max(MAX_TAGS)
        .default([])
        .transform((tags) => [...new Set(tags)]),
    /** The steps of the task in order. New ones have no id yet. */
    subtasks: z
        .array(
            z.object({
                id: z.string().default(''),
                title: z.string().trim().min(1).max(200),
                done: z.boolean().default(false),
            }),
        )
        .max(MAX_SUBTASKS)
        .default([]),
});

const repeatNeedsDueDate = {
    check: (task: { repeat: TaskRepeat; dueDate: string }) =>
        task.repeat === 'none' || task.dueDate !== '',
    params: { message: 'A repeating task needs a due date', path: ['dueDate'] },
};

/** A request to add a task. */
export const createTeamTaskSchema = taskFieldsObject.refine(
    repeatNeedsDueDate.check,
    repeatNeedsDueDate.params,
);

/** A request to change a task. */
export const updateTeamTaskSchema = taskFieldsObject
    .extend({ id: z.string().min(1) })
    .refine(repeatNeedsDueDate.check, repeatNeedsDueDate.params);

/** A request to finish or reopen a task. */
export const setTeamTaskDoneSchema = z.object({ id: z.string().min(1), done: z.boolean() });

/** A request to tick or untick a subtask. */
export const setSubtaskDoneSchema = z.object({
    id: z.string().min(1),
    subtaskId: z.string().min(1),
    done: z.boolean(),
});

/** A request that only names a task. */
export const teamTaskIdSchema = z.object({ id: z.string().min(1) });

/** A request to add someone to the team or change their role. */
export const setTeamMemberSchema = z.object({
    username: z.string().min(1),
    role: z.enum(TEAM_ROLES),
});

/** A request to take someone off the team. */
export const removeTeamMemberSchema = z.object({ username: z.string().min(1) });

/** The fields of a task that people fill in. */
export type TeamTaskFields = z.infer<typeof createTeamTaskSchema>;

/** A task of the team. */
export interface TeamTask extends TeamTaskFields {
    type: typeof TEAM_TASK_TYPE;
    id: string;
    /** The name of the assignee, kept for when they leave the team. */
    assigneeName: string;
    /** The day of the month a monthly task falls on, so one on the 31st stays there. */
    repeatDay?: number;
    status: 'open' | 'done';
    completedAt?: string;
    completedBy?: string;
    /** The task that replaced this one when it was finished, if it repeats. */
    nextTaskId?: string;
    createdAt: string;
    createdBy: string;
    updatedAt: string;
    /** When a finished task is deleted, in seconds since the epoch. */
    expiresAt?: number;
}

/** The caller, as someone on the team. */
export interface TeamCaller {
    username: string;
    role: TeamRole;
}

/** Everything the team tasks page shows. */
export interface ListTeamTasksResponse {
    me: TeamCaller;
    members: TeamMember[];
    projects: TeamProject[];
    tasks: TeamTask[];
}

/** The result of finishing or reopening a task. */
export interface SetTeamTaskDoneResponse {
    task: TeamTask;
    /** The next task, when a repeating one was finished. */
    next?: TeamTask;
    /** The next task that was taken back, when a repeating one was reopened. */
    removedId?: string;
}

/**
 * Returns whether the caller runs the project: changes its threads and gives out, edits and
 * finishes the tasks in it. Without a project, only managers do.
 */
export function canRunProject(me: TeamCaller, project?: Pick<TeamProject, 'owner'>): boolean {
    return me.role === 'manager' || project?.owner === me.username;
}

/** Returns whether the caller can delete the update: their own, or any on a project they run. */
export function canDeleteUpdate(
    me: TeamCaller,
    update: Pick<ProjectUpdate, 'author'>,
    project: Pick<TeamProject, 'owner'>,
): boolean {
    return update.author === me.username || canRunProject(me, project);
}

/**
 * Returns whether the caller can finish and reopen the task.
 * @param project The project the task is in, if any.
 */
export function canFinishTask(
    me: TeamCaller,
    task: Pick<TeamTask, 'assignee'>,
    project?: Pick<TeamProject, 'owner'>,
): boolean {
    return canRunProject(me, project) || task.assignee === me.username;
}

/**
 * Returns whether the caller can edit and delete the task.
 * @param project The project the task is in, if any.
 */
export function canEditTask(
    me: TeamCaller,
    task: Pick<TeamTask, 'assignee' | 'createdBy'>,
    project?: Pick<TeamProject, 'owner'>,
): boolean {
    return (
        canRunProject(me, project) ||
        (task.assignee === me.username && task.createdBy === me.username)
    );
}

/** Returns the day it is for the team, as YYYY-MM-DD. */
export function teamToday(now = new Date()): string {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: TEAM_TIME_ZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts(now);
    const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    return `${part('year')}-${part('month')}-${part('day')}`;
}

/** Returns the day a number of days after the given one. Days are YYYY-MM-DD. */
export function addDays(day: string, count: number): string {
    const date = new Date(`${day}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + count);
    return date.toISOString().slice(0, 10);
}

/** Returns the same day a month later, or the last day of a month that is too short. */
function addMonth(day: string, repeatDay: number): string {
    const [year, month] = day.split('-').map(Number);
    // Month is 1-based here and 0-based in Date, so this is the next month.
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return new Date(Date.UTC(year, month, Math.min(repeatDay, lastDay))).toISOString().slice(0, 10);
}

/**
 * Returns when a repeating task is due next: the first of its days that is after the
 * current due date and not already past. A task finished late skips the days it missed.
 * @param today The day it is finished, as YYYY-MM-DD.
 */
export function nextDueDate(
    task: Pick<TeamTask, 'dueDate' | 'repeat' | 'repeatDay'>,
    today: string,
): string | undefined {
    const { repeat, dueDate } = task;
    if (repeat === 'none' || !dueDate) {
        return undefined;
    }
    const repeatDay = task.repeatDay ?? Number(dueDate.slice(8));

    let next = dueDate;
    do {
        switch (repeat) {
            case 'daily':
                next = addDays(next, 1);
                break;
            case 'weekdays':
                do {
                    next = addDays(next, 1);
                } while ([0, 6].includes(new Date(`${next}T00:00:00Z`).getUTCDay()));
                break;
            case 'weekly':
                next = addDays(next, 7);
                break;
            case 'biweekly':
                next = addDays(next, 14);
                break;
            case 'monthly':
                next = addMonth(next, repeatDay);
                break;
        }
    } while (next < today);
    return next;
}
