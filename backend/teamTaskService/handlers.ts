'use strict';

import {
    ConditionalCheckFailedException,
    TransactionCanceledException,
    TransactWriteItem,
    TransactWriteItemsCommand,
} from '@aws-sdk/client-dynamodb';
import { marshall } from '@aws-sdk/util-dynamodb';
import {
    canEditTask,
    canFinishTask,
    createTeamTaskSchema,
    DONE_TASK_DAYS,
    ListTeamTasksResponse,
    nextDueDate,
    removeTeamMemberSchema,
    setTeamMemberSchema,
    SetTeamTaskDoneResponse,
    setTeamTaskDoneSchema,
    TEAM_MEMBER_TYPE,
    TEAM_TASK_TYPE,
    TeamCaller,
    TeamMember,
    TeamTask,
    TeamTaskFields,
    teamTaskIdSchema,
    teamToday,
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
    listMembers,
    listTasks,
    putItem,
    requireManager,
    requireMember,
    requireTask,
    requireTeam,
    teamTasksTable,
} from './database';
import { notifyAssigned, notifyFinished } from './notify';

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

/** Throws a 403 if a member, who only adds tasks for themselves, picked someone else. */
function checkAssignee(me: TeamCaller, assignee: string) {
    if (me.role !== 'manager' && assignee !== me.username) {
        throw forbidden('Only managers can give tasks to other people');
    }
}

/** Returns the day of the month that a monthly task falls on. */
function repeatDay({ repeat, dueDate }: TeamTaskFields): number | undefined {
    return repeat === 'monthly' ? Number(dueDate.slice(8)) : undefined;
}

/** Lists the team and its tasks. */
export const list = handle(async (_, username): Promise<ListTeamTasksResponse> => {
    const { role } = await requireTeam(username);
    const [members, tasks] = await Promise.all([listMembers(), listTasks()]);
    return { me: { username, role }, members, tasks };
});

/** Adds a task. */
export const create = handle(async (event, username): Promise<TeamTask> => {
    const me = await requireTeam(username);
    const fields = parseBody(event, createTeamTaskSchema);
    checkAssignee(me, fields.assignee);
    const assignee = await requireMember(fields.assignee);

    const now = new Date().toISOString();
    const task: TeamTask = {
        ...fields,
        type: TEAM_TASK_TYPE,
        id: uuidv4(),
        assigneeName: assignee.displayName,
        repeatDay: repeatDay(fields),
        status: 'open',
        createdAt: now,
        createdBy: username,
        updatedAt: now,
    };
    await putItem(task);
    await notifyAssigned(task, me);
    return task;
});

/** Changes an open task. */
export const update = handle(async (event, username): Promise<TeamTask> => {
    const me = await requireTeam(username);
    const { id, ...fields } = parseEvent(event, updateTeamTaskSchema);
    const existing = await requireTask(id);
    if (!canEditTask(me, existing)) {
        throw forbidden('Only managers can edit this task');
    }
    checkAssignee(me, fields.assignee);
    const assignee = await requireMember(fields.assignee);

    const task: TeamTask = {
        ...existing,
        ...fields,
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
        await notifyAssigned(task, me);
    }
    return task;
});

/** Finishes a task, which adds the next one if it repeats, or reopens it. */
export const setDone = handle(async (event, username): Promise<SetTeamTaskDoneResponse> => {
    const me = await requireTeam(username);
    const { id, done } = parseEvent(event, setTeamTaskDoneSchema);
    const existing = await requireTask(id);
    if (!canFinishTask(me, existing)) {
        throw forbidden('Only managers can finish the tasks of other people');
    }
    // A second click, or someone else got there first.
    if ((existing.status === 'done') === done) {
        return { task: existing };
    }

    if (!done) {
        await requireMember(existing.assignee);
        return reopen(existing);
    }

    const now = new Date();
    const dueDate = nextDueDate(existing, teamToday(now));
    const next: TeamTask | undefined = dueDate
        ? { ...existing, id: uuidv4(), dueDate, createdAt: now.toISOString() }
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
    await notifyFinished(task, me, next);
    return { task, next };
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
    if (!canEditTask(me, await requireTask(id))) {
        throw forbidden('Only managers can delete this task');
    }
    await deleteItem(TEAM_TASK_TYPE, id);
    return { id };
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

/** Takes someone off the team, once they have no open tasks. Managers only. */
export const removeMember = handle(async (event, caller) => {
    await requireManager(caller);
    const { username } = parsePathParameters(event, removeTeamMemberSchema);
    const open = (await listTasks()).filter((t) => t.status === 'open' && t.assignee === username);
    if (open.length > 0) {
        throw new ApiError({
            statusCode: 400,
            publicMessage: `They still have ${open.length} open ${open.length === 1 ? 'task' : 'tasks'}. Give those to someone else first.`,
        });
    }
    await deleteItem(TEAM_MEMBER_TYPE, username);
    return { username };
});
