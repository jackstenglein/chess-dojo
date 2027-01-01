'use strict';

import {
    ConditionalCheckFailedException,
    TransactionCanceledException,
    TransactWriteItem,
    TransactWriteItemsCommand,
} from '@aws-sdk/client-dynamodb';
import { marshall } from '@aws-sdk/util-dynamodb';
import {
    canDeleteUpdate,
    canEditTask,
    canFinishTask,
    canRunProject,
    createProjectUpdateSchema,
    createTeamProjectSchema,
    createTeamTaskSchema,
    DONE_TASK_DAYS,
    ListProjectUpdatesResponse,
    ListTeamTasksResponse,
    nextDueDate,
    ProjectUpdate,
    projectUpdateIdSchema,
    removeTeamMemberSchema,
    setSubtaskDoneSchema,
    setTeamMemberSchema,
    SetTeamTaskDoneResponse,
    setTeamTaskDoneSchema,
    TEAM_MEMBER_TYPE,
    TEAM_PROJECT_TYPE,
    TEAM_TASK_TYPE,
    TEAM_UPDATE_TYPE,
    TeamCaller,
    TeamMember,
    TeamProject,
    teamProjectIdSchema,
    TeamTask,
    TeamTaskFields,
    teamTaskIdSchema,
    teamToday,
    updateTeamProjectSchema,
    updateTeamTaskSchema,
} from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { APIGatewayProxyEventV2, APIGatewayProxyHandlerV2 } from 'aws-lambda';
import { v4 as uuidv4 } from 'uuid';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    parseBody,
    parseEvent,
    parsePathParameters,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { dynamo, getUser } from '../directoryService/database';
import {
    deleteItem,
    getProject,
    listLatestUpdates,
    listMembers,
    listProjects,
    listTasks,
    listUpdates,
    putItem,
    requireManager,
    requireMember,
    requireProject,
    requireTask,
    requireTeam,
    requireUpdate,
    teamTasksTable,
    updatePrefix,
} from './database';
import { notifyAssigned, notifyFinished, notifyInCharge, notifyUpdate } from './notify';

/** Wraps a handler so that what it returns is the response and what it throws is an error. */
function handle(
    run: (event: APIGatewayProxyEventV2, username: string) => Promise<unknown>,
): APIGatewayProxyHandlerV2 {
    return async (event) => {
        try {
            console.log('Event: %j', event);
            return success(await run(event, requireUserInfo(event).username));
        } catch (err) {
            return errToApiGatewayProxyResultV2(err);
        }
    };
}

const forbidden = (publicMessage: string) => new ApiError({ statusCode: 403, publicMessage });

/**
 * Fetches the project that was picked for a task, if any. Throws a 400 if it does not have
 * the picked thread, and a 403 if the caller picked someone else for the task without
 * running the project.
 */
async function checkPlace(
    me: TeamCaller,
    { assignee, projectId, threadId }: TeamTaskFields,
): Promise<TeamProject | undefined> {
    const project = projectId ? await requireProject(projectId) : undefined;
    if (threadId && !project?.threads.some((t) => t.id === threadId)) {
        throw new ApiError({ statusCode: 400, publicMessage: 'That thread no longer exists' });
    }
    if (assignee !== me.username && !canRunProject(me, project)) {
        throw forbidden(
            'Only managers and the person in charge of the project can give tasks to other people',
        );
    }
    return project;
}

/**
 * Returns threads or subtasks with ids: those that already exist keep theirs, and new ones
 * get one.
 */
function withIds<T extends { id: string }>(items: T[], existing: { id: string }[] = []): T[] {
    const known = new Set(existing.map((i) => i.id));
    // Deleting an id from the set means a repeated one counts only once.
    return items.map((item) => ({ ...item, id: known.delete(item.id) ? item.id : uuidv4() }));
}

/** Returns the day of the month that a monthly task falls on. */
function repeatDay({ repeat, dueDate }: TeamTaskFields): number | undefined {
    return repeat === 'monthly' ? Number(dueDate.slice(8)) : undefined;
}

/** Lists the team, its projects and its tasks. */
export const list = handle(async (_, username): Promise<ListTeamTasksResponse> => {
    const { role } = await requireTeam(username);
    const [members, projects, tasks] = await Promise.all([
        listMembers(),
        listProjects(),
        listTasks(),
    ]);
    return { me: { username, role }, members, projects, tasks };
});

/** Adds a task. */
export const create = handle(async (event, username): Promise<TeamTask> => {
    const me = await requireTeam(username);
    const fields = parseBody(event, createTeamTaskSchema);
    const project = await checkPlace(me, fields);
    const assignee = await requireMember(fields.assignee);

    const now = new Date().toISOString();
    const task: TeamTask = {
        ...fields,
        type: TEAM_TASK_TYPE,
        id: uuidv4(),
        subtasks: withIds(fields.subtasks),
        assigneeName: assignee.displayName,
        repeatDay: repeatDay(fields),
        status: 'open',
        createdAt: now,
        createdBy: username,
        updatedAt: now,
    };
    await putItem(task);
    await notifyAssigned(task, me, project);
    return task;
});

/** Changes an open task. */
export const update = handle(async (event, username): Promise<TeamTask> => {
    const me = await requireTeam(username);
    const { id, ...fields } = parseEvent(event, updateTeamTaskSchema);
    const existing = await requireTask(id);
    if (!canEditTask(me, existing, await getProject(existing.projectId))) {
        throw forbidden('Only managers and the person in charge can edit this task');
    }
    const project = await checkPlace(me, fields);
    const assignee = await requireMember(fields.assignee);

    const task: TeamTask = {
        ...existing,
        ...fields,
        subtasks: withIds(fields.subtasks, existing.subtasks),
        assigneeName: assignee.displayName,
        // Kept while the date is the same, so a task on the 31st that is now due on
        // February 28th still goes back to the 31st.
        repeatDay:
            existing.repeat === fields.repeat && existing.dueDate === fields.dueDate
                ? existing.repeatDay
                : repeatDay(fields),
        updatedAt: new Date().toISOString(),
    };
    await write([putIfStatus(task, 'open')]);
    if (task.assignee !== existing.assignee) {
        await notifyAssigned(task, me, project);
    }
    return task;
});

/** Finishes a task, which adds the next one if it repeats, or reopens it. */
export const setDone = handle(async (event, username): Promise<SetTeamTaskDoneResponse> => {
    const me = await requireTeam(username);
    const { id, done } = parseEvent(event, setTeamTaskDoneSchema);
    const existing = await requireTask(id);
    const project = await getProject(existing.projectId);
    if (!canFinishTask(me, existing, project)) {
        throw forbidden(
            'Only managers and the person in charge can finish the tasks of other people',
        );
    }
    // A second click, or someone else got there first.
    if ((existing.status === 'done') === done) {
        return { task: existing };
    }

    if (!done) {
        await requireMember(existing.assignee);
        // The project may have been deleted since, as only open tasks keep one.
        return reopen(project ? existing : { ...existing, projectId: '', threadId: '' });
    }

    const now = new Date();
    const dueDate = nextDueDate(existing, teamToday(now));
    const next: TeamTask | undefined = dueDate
        ? {
              ...existing,
              id: uuidv4(),
              dueDate,
              subtasks: existing.subtasks.map((s) => ({ ...s, done: false })),
              createdAt: now.toISOString(),
          }
        : undefined;
    const task: TeamTask = {
        ...existing,
        status: 'done',
        completedAt: now.toISOString(),
        completedBy: username,
        nextTaskId: next?.id,
        updatedAt: now.toISOString(),
        expiresAt: Math.floor(now.getTime() / 1000) + DONE_TASK_DAYS * 24 * 60 * 60,
    };
    await write([
        putIfStatus(task, 'open'),
        ...(next ? [{ Put: { TableName: teamTasksTable, Item: toItem(next) } }] : []),
    ]);
    await notifyFinished(task, me, next, project);
    return { task, next };
});

/** Ticks or unticks a subtask of an open task. */
export const setSubtaskDone = handle(async (event, username): Promise<TeamTask> => {
    const me = await requireTeam(username);
    const { id, subtaskId, done } = parseEvent(event, setSubtaskDoneSchema);
    const existing = await requireTask(id);
    if (!canFinishTask(me, existing, await getProject(existing.projectId))) {
        throw forbidden(
            'Only managers and the person in charge can finish the tasks of other people',
        );
    }
    if (!existing.subtasks.some((s) => s.id === subtaskId)) {
        throw new ApiError({ statusCode: 404, publicMessage: 'That subtask no longer exists' });
    }
    const task: TeamTask = {
        ...existing,
        subtasks: existing.subtasks.map((s) => (s.id === subtaskId ? { ...s, done } : s)),
        updatedAt: new Date().toISOString(),
    };
    await write([putIfStatus(task, 'open')]);
    return task;
});

/** Reopens a finished task and takes back the task that replaced it. */
async function reopen(existing: TeamTask): Promise<SetTeamTaskDoneResponse> {
    const { completedAt, completedBy, nextTaskId, expiresAt, ...rest } = existing;
    const task: TeamTask = { ...rest, status: 'open', updatedAt: new Date().toISOString() };
    await write([
        putIfStatus(task, 'done'),
        ...(nextTaskId
            ? [
                  {
                      Delete: {
                          TableName: teamTasksTable,
                          Key: marshall({ type: TEAM_TASK_TYPE, id: nextTaskId }),
                          // Once the next one is finished too, this one is history.
                          ConditionExpression: 'attribute_not_exists(id) OR #status = :open',
                          ExpressionAttributeNames: { '#status': 'status' },
                          ExpressionAttributeValues: { ':open': { S: 'open' } },
                      },
                  },
              ]
            : []),
    ]);
    return { task, removedId: nextTaskId };
}

const toItem = (task: TeamTask) => marshall(task, { removeUndefinedValues: true });

/** Returns a write that saves the task only if the saved one still has the given status. */
function putIfStatus(task: TeamTask, status: TeamTask['status']): TransactWriteItem {
    return {
        Put: {
            TableName: teamTasksTable,
            Item: toItem(task),
            ConditionExpression: '#status = :status',
            ExpressionAttributeNames: { '#status': 'status' },
            ExpressionAttributeValues: { ':status': { S: status } },
        },
    };
}

/** Makes all of the writes or none, and throws a 409 if a task changed in the meantime. */
async function write(items: TransactWriteItem[]) {
    try {
        await dynamo.send(new TransactWriteItemsCommand({ TransactItems: items }));
    } catch (err) {
        if (
            err instanceof TransactionCanceledException ||
            err instanceof ConditionalCheckFailedException
        ) {
            throw new ApiError({
                statusCode: 409,
                publicMessage: 'This task was just changed. Reload the page and try again.',
                cause: err,
            });
        }
        throw err;
    }
}

/** Deletes a task. */
export const remove = handle(async (event, username) => {
    const me = await requireTeam(username);
    const { id } = parsePathParameters(event, teamTaskIdSchema);
    const task = await requireTask(id);
    if (!canEditTask(me, task, await getProject(task.projectId))) {
        throw forbidden('Only managers and the person in charge can delete this task');
    }
    await deleteItem(TEAM_TASK_TYPE, id);
    return { id };
});

/** Adds a project. Managers only. */
export const createProject = handle(async (event, username): Promise<TeamProject> => {
    const me = await requireManager(username);
    const fields = parseBody(event, createTeamProjectSchema);
    const owner = await requireMember(fields.owner);

    const now = new Date().toISOString();
    const project: TeamProject = {
        ...fields,
        type: TEAM_PROJECT_TYPE,
        id: uuidv4(),
        ownerName: owner.displayName,
        threads: withIds(fields.threads),
        createdAt: now,
        createdBy: username,
        updatedAt: now,
    };
    await putItem(project);
    await notifyInCharge(project, me);
    return project;
});

/** Changes a project. Only managers can put someone else in charge. */
export const updateProject = handle(async (event, username): Promise<TeamProject> => {
    const me = await requireTeam(username);
    const { id, ...fields } = parseEvent(event, updateTeamProjectSchema);
    const existing = await requireProject(id);
    if (!canRunProject(me, existing)) {
        throw forbidden('Only managers and the person in charge can change this project');
    }
    if (fields.owner !== existing.owner && me.role !== 'manager') {
        throw forbidden('Only managers can put someone else in charge');
    }
    const owner = await requireMember(fields.owner);

    const project: TeamProject = {
        ...existing,
        ...fields,
        ownerName: owner.displayName,
        threads: withIds(fields.threads, existing.threads),
        updatedAt: new Date().toISOString(),
    };
    await putItem(project);
    if (project.owner !== existing.owner) {
        await notifyInCharge(project, me);
    }
    return project;
});

/** Deletes a project, once it has no open tasks. Managers only. */
export const removeProject = handle(async (event, username) => {
    await requireManager(username);
    const { id } = parsePathParameters(event, teamProjectIdSchema);
    const open = (await listTasks()).filter((t) => t.status === 'open' && t.projectId === id);
    if (open.length > 0) {
        throw new ApiError({
            statusCode: 400,
            publicMessage: `This project still has ${open.length} open ${open.length === 1 ? 'task' : 'tasks'}. Finish, move or delete those first.`,
        });
    }
    await deleteItem(TEAM_PROJECT_TYPE, id);
    for (const update of await listUpdates(id)) {
        await deleteItem(TEAM_UPDATE_TYPE, update.id);
    }
    return { id };
});

/** Lists the updates of a project, latest first. */
export const listProjectUpdates = handle(
    async (event, username): Promise<ListProjectUpdatesResponse> => {
        await requireTeam(username);
        const { id } = parsePathParameters(event, teamProjectIdSchema);
        return { updates: await listUpdates(id) };
    },
);

/** How many updates of each project are in the list for the dashboard. */
const LATEST_UPDATES = 10;

/** Lists the latest updates of every project, latest first. */
export const listTeamUpdates = handle(
    async (_event, username): Promise<ListProjectUpdatesResponse> => {
        await requireTeam(username);
        const projects = await listProjects();
        return {
            updates: await listLatestUpdates(
                projects.map((p) => p.id),
                LATEST_UPDATES,
            ),
        };
    },
);

/** Posts an update on a project. Anyone on the team can. */
export const createUpdate = handle(async (event, username): Promise<ProjectUpdate> => {
    const me = await requireTeam(username);
    const { id, text, important } = parseEvent(event, createProjectUpdateSchema);
    const project = await requireProject(id);

    const now = new Date();
    const update: ProjectUpdate = {
        type: TEAM_UPDATE_TYPE,
        id: `${updatePrefix(id)}${now.getTime()}_${uuidv4()}`,
        projectId: id,
        text,
        important,
        author: username,
        authorName: me.name,
        createdAt: now.toISOString(),
    };
    await putItem(update);
    await notifyUpdate(update, project, me);
    return update;
});

/** Deletes an update. Only for who posted it and those who run the project. */
export const removeUpdate = handle(async (event, username) => {
    const me = await requireTeam(username);
    const { id, updateId } = parsePathParameters(event, projectUpdateIdSchema);
    const [project, update] = await Promise.all([requireProject(id), requireUpdate(updateId)]);
    // Otherwise someone could name a project they run to delete an update on another one.
    if (update.projectId !== id || !canDeleteUpdate(me, update, project)) {
        throw forbidden('You can only delete your own updates');
    }
    await deleteItem(TEAM_UPDATE_TYPE, updateId);
    return { id: updateId };
});

/** Adds someone to the team or changes their role. Managers only. */
export const setMember = handle(async (event, caller): Promise<TeamMember> => {
    await requireManager(caller);
    const { username, role } = parseEvent(event, setTeamMemberSchema);
    const user = await getUser(username);
    const member: TeamMember = {
        type: TEAM_MEMBER_TYPE,
        id: username,
        displayName: user.displayName || username,
        role,
    };
    await putItem(member);
    return member;
});

/** Takes someone off the team, once they have no open tasks or projects. Managers only. */
export const removeMember = handle(async (event, caller) => {
    await requireManager(caller);
    const { username } = parsePathParameters(event, removeTeamMemberSchema);
    const [tasks, projects] = await Promise.all([listTasks(), listProjects()]);
    const inCharge = projects.filter((p) => p.owner === username);
    if (inCharge.length > 0) {
        throw new ApiError({
            statusCode: 400,
            publicMessage: `They are in charge of ${inCharge.map((p) => p.name).join(', ')}. Put someone else in charge first.`,
        });
    }
    const open = tasks.filter((t) => t.status === 'open' && t.assignee === username);
    if (open.length > 0) {
        throw new ApiError({
            statusCode: 400,
            publicMessage: `They still have ${open.length} open ${open.length === 1 ? 'task' : 'tasks'}. Give those to someone else first.`,
        });
    }
    await deleteItem(TEAM_MEMBER_TYPE, username);
    return { username };
});
