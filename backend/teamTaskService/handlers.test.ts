import { TransactWriteItemsCommand } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import {
    TeamMember,
    TeamProject,
    TeamTask,
} from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    create,
    createProject,
    createUpdate,
    list,
    listProjectUpdates,
    listTeamUpdates,
    remove,
    removeMember,
    removeProject,
    removeUpdate,
    setDone,
    setMember,
    setSubtaskDone,
    update,
    updateProject,
} from './handlers';

const mocks = vi.hoisted(() => ({
    send: vi.fn(),
    getUser: vi.fn(),
    items: new Map<string, any>(),
    notifyAssigned: vi.fn(),
    notifyFinished: vi.fn(),
    notifyInCharge: vi.fn(),
    notifyUpdate: vi.fn(),
}));

vi.mock('../directoryService/database', () => ({
    dynamo: { send: mocks.send },
    getUser: mocks.getUser,
}));
vi.mock('./notify', () => ({
    notifyAssigned: mocks.notifyAssigned,
    notifyFinished: mocks.notifyFinished,
    notifyInCharge: mocks.notifyInCharge,
    notifyUpdate: mocks.notifyUpdate,
}));

const member = (id: string, role: TeamMember['role'] = 'member'): TeamMember => ({
    type: 'MEMBER',
    id,
    displayName: id.toUpperCase(),
    role,
});

const task = (fields: Partial<TeamTask> = {}): TeamTask => ({
    type: 'TASK',
    id: 't1',
    title: 'Post the reel',
    notes: '',
    assignee: 'ann',
    assigneeName: 'ANN',
    dueDate: '2027-01-04',
    repeat: 'none',
    projectId: '',
    threadId: '',
    urgent: false,
    tags: [],
    subtasks: [],
    status: 'open',
    createdAt: '2027-01-01T00:00:00Z',
    createdBy: 'boss',
    updatedAt: '2027-01-01T00:00:00Z',
    ...fields,
});

const project = (fields: Partial<TeamProject> = {}): TeamProject => ({
    type: 'PROJECT',
    id: 'p1',
    name: 'January promo',
    owner: 'ann',
    ownerName: 'ANN',
    color: 'blue',
    details: '',
    threads: [{ id: 'emails', name: 'Emails' }],
    createdAt: '2027-01-01T00:00:00Z',
    createdBy: 'boss',
    updatedAt: '2027-01-01T00:00:00Z',
    ...fields,
});

const key = (item: { type: string; id: string }) => `${item.type}/${item.id}`;
const save = (item: TeamMember | TeamProject | TeamTask) => mocks.items.set(key(item), item);
const tasks = () => [...mocks.items.values()].filter((i) => i.type === 'TASK') as TeamTask[];

/** A stand-in for the table that applies the writes. */
async function send(command: any) {
    const { input } = command;
    if (command instanceof TransactWriteItemsCommand) {
        for (const { Put, Delete } of input.TransactItems) {
            if (Put) {
                save(unmarshall(Put.Item) as TeamTask);
            } else {
                mocks.items.delete(key(unmarshall(Delete.Key) as TeamTask));
            }
        }
        return {};
    }
    const { marshall } = await import('@aws-sdk/util-dynamodb');
    switch (command.constructor.name) {
        case 'GetItemCommand': {
            const item = mocks.items.get(key(unmarshall(input.Key) as TeamTask));
            return { Item: item && marshall(item, { removeUndefinedValues: true }) };
        }
        case 'QueryCommand': {
            const type = input.ExpressionAttributeValues[':type'].S;
            const prefix = input.ExpressionAttributeValues[':prefix']?.S ?? '';
            const items = [...mocks.items.values()]
                .filter((i) => i.type === type && i.id.startsWith(prefix))
                .sort((a, b) => (a.id < b.id ? -1 : 1));
            if (input.ScanIndexForward === false) {
                items.reverse();
            }
            items.splice(input.Limit ?? items.length);
            return { Items: items.map((i) => marshall(i, { removeUndefinedValues: true })) };
        }
        case 'PutItemCommand':
            save(unmarshall(input.Item) as TeamTask);
            return {};
        case 'DeleteItemCommand':
            mocks.items.delete(key(unmarshall(input.Key) as TeamTask));
            return {};
    }
    throw new Error(`Unexpected command ${command.constructor.name}`);
}

async function call(handler: any, username: string, body?: object, pathParameters?: object) {
    const response = await handler({
        body: body && JSON.stringify(body),
        pathParameters,
        requestContext: { authorizer: { jwt: { claims: { 'cognito:username': username } } } },
    });
    return { status: response.statusCode, body: JSON.parse(response.body) };
}

describe('team tasks', () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: new Date('2027-01-04T15:00:00Z'), toFake: ['Date'] });
        vi.spyOn(console, 'log').mockImplementation(() => undefined);
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        mocks.items.clear();
        mocks.send.mockReset().mockImplementation(send);
        mocks.getUser.mockReset().mockImplementation(async (username: string) => ({
            username,
            displayName: username.toUpperCase(),
            isAdmin: username === 'admin',
        }));
        mocks.notifyAssigned.mockReset();
        mocks.notifyFinished.mockReset();
        mocks.notifyInCharge.mockReset();
        mocks.notifyUpdate.mockReset();
        [member('boss', 'manager'), member('ann'), member('bob')].forEach(save);
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('is closed to people who are not on the team', async () => {
        expect((await call(list, 'stranger')).status).toBe(403);
        expect((await call(create, 'stranger', { title: 'x', assignee: 'ann' })).status).toBe(403);
    });

    it('lets site admins in as managers before they are on the team', async () => {
        expect((await call(list, 'admin')).body.me).toEqual({ username: 'admin', role: 'manager' });
    });

    it('lets managers give tasks to others and members only to themselves', async () => {
        expect((await call(create, 'boss', { title: 'x', assignee: 'ann' })).status).toBe(200);
        expect((await call(create, 'ann', { title: 'x', assignee: 'ann' })).status).toBe(200);
        expect((await call(create, 'ann', { title: 'x', assignee: 'bob' })).status).toBe(403);
        expect(mocks.notifyAssigned).toHaveBeenCalledTimes(2);
    });

    it('only gives tasks to people on the team', async () => {
        expect((await call(create, 'boss', { title: 'x', assignee: 'stranger' })).status).toBe(400);
    });

    it('stops members from editing or deleting what a manager gave them', async () => {
        save(task());
        const fields = { title: 'y', assignee: 'ann' };
        expect((await call(update, 'ann', fields, { id: 't1' })).status).toBe(403);
        expect((await call(remove, 'ann', undefined, { id: 't1' })).status).toBe(403);
        expect((await call(remove, 'boss', undefined, { id: 't1' })).status).toBe(200);
        expect(tasks()).toEqual([]);
    });

    it('announces an edit only when the task moves to someone else', async () => {
        save(task());
        await call(update, 'boss', { title: 'y', assignee: 'ann' }, { id: 't1' });
        expect(mocks.notifyAssigned).not.toHaveBeenCalled();
        const { body } = await call(update, 'boss', { title: 'y', assignee: 'bob' }, { id: 't1' });
        expect(body).toMatchObject({ title: 'y', assignee: 'bob', assigneeName: 'BOB' });
        expect(mocks.notifyAssigned).toHaveBeenCalledTimes(1);
    });

    it('finishes a one-off task', async () => {
        save(task());
        expect((await call(setDone, 'bob', { done: true }, { id: 't1' })).status).toBe(403);
        const { body } = await call(setDone, 'ann', { done: true }, { id: 't1' });
        expect(body.next).toBeUndefined();
        expect(tasks()).toHaveLength(1);
        expect(tasks()[0]).toMatchObject({ status: 'done', completedBy: 'ann' });
        expect(tasks()[0].expiresAt).toBeGreaterThan(Date.now() / 1000);
    });

    it('adds the next task when a repeating one is finished, and takes it back on undo', async () => {
        save(task({ repeat: 'weekly' }));
        const { body } = await call(setDone, 'ann', { done: true }, { id: 't1' });
        expect(body.next).toMatchObject({ status: 'open', dueDate: '2027-01-11', assignee: 'ann' });
        expect(tasks()).toHaveLength(2);

        // A second click changes nothing.
        await call(setDone, 'ann', { done: true }, { id: 't1' });
        expect(tasks()).toHaveLength(2);
        expect(mocks.notifyFinished).toHaveBeenCalledTimes(1);

        const undone = await call(setDone, 'ann', { done: false }, { id: 't1' });
        expect(undone.body.removedId).toBe(body.next.id);
        expect(tasks()).toEqual([
            { ...task({ repeat: 'weekly' }), updatedAt: '2027-01-04T15:00:00.000Z' },
        ]);
    });

    it('lets the assignee tick subtasks, which start over when the task repeats', async () => {
        const fields = {
            title: 'Newsletter',
            assignee: 'ann',
            dueDate: '2027-01-04',
            repeat: 'weekly',
            tags: ['#Email'],
            subtasks: [{ title: 'Write' }, { title: 'Send' }],
        };
        const { body: created } = await call(create, 'boss', fields);
        expect(created.tags).toEqual(['email']);
        const [write, mail] = created.subtasks;
        const path = { id: created.id, subtaskId: write.id };
        expect((await call(setSubtaskDone, 'bob', { done: true }, path)).status).toBe(403);
        const { body } = await call(setSubtaskDone, 'ann', { done: true }, path);
        expect(body.subtasks).toEqual([{ ...write, done: true }, mail]);
        const gone = { id: created.id, subtaskId: 'gone' };
        expect((await call(setSubtaskDone, 'ann', { done: true }, gone)).status).toBe(404);

        // An edit keeps what was ticked and the ids.
        const edit = { ...fields, subtasks: [...body.subtasks, { title: 'Archive' }] };
        const { body: edited } = await call(update, 'boss', edit, { id: created.id });
        expect(edited.subtasks.slice(0, 2)).toEqual(body.subtasks);

        const { body: finished } = await call(setDone, 'ann', { done: true }, { id: created.id });
        expect(finished.next.subtasks.map((s: { done: boolean }) => s.done)).toEqual([
            false,
            false,
            false,
        ]);
    });

    it('remembers the 31st for monthly tasks', async () => {
        const request = {
            title: 'Pay',
            assignee: 'ann',
            dueDate: '2027-01-31',
            repeat: 'monthly',
        };
        const { body: created } = await call(create, 'boss', request);
        const { body: first } = await call(setDone, 'ann', { done: true }, { id: created.id });
        expect(first.next.dueDate).toBe('2027-02-28');
        // An edit that keeps the date keeps the 31st too.
        const edit = { ...request, title: 'Pay rent', dueDate: '2027-02-28' };
        await call(update, 'boss', edit, { id: first.next.id });
        const { body: second } = await call(setDone, 'ann', { done: true }, { id: first.next.id });
        expect(second.next).toMatchObject({ title: 'Pay rent', dueDate: '2027-03-31' });
    });

    it('lets only managers add projects, with someone on the team in charge', async () => {
        const fields = { name: 'Reels', owner: 'bob', threads: [{ name: 'Ideas' }] };
        expect((await call(createProject, 'ann', fields)).status).toBe(403);
        const stranger = await call(createProject, 'boss', { ...fields, owner: 'stranger' });
        expect(stranger.status).toBe(400);

        const { body } = await call(createProject, 'boss', fields);
        expect(body).toMatchObject({ name: 'Reels', owner: 'bob', ownerName: 'BOB' });
        expect(body.threads).toEqual([{ id: expect.stringMatching(/.+/), name: 'Ideas' }]);
        expect(mocks.notifyInCharge).toHaveBeenCalledTimes(1);
        expect((await call(list, 'ann')).body.projects).toEqual([body]);
    });

    it('lets the person in charge run the project but not hand it over', async () => {
        save(project());
        const fields = {
            name: 'January promo',
            owner: 'ann',
            threads: [{ id: 'emails', name: 'Mail' }, { name: 'Videos' }, { id: 'x', name: 'X' }],
        };
        expect((await call(updateProject, 'bob', fields, { id: 'p1' })).status).toBe(403);
        const { body } = await call(updateProject, 'ann', fields, { id: 'p1' });
        // Only threads the project already had keep their id.
        expect(body.threads[0]).toEqual({ id: 'emails', name: 'Mail' });
        expect(body.threads[2].id).not.toBe('x');
        expect(mocks.notifyInCharge).not.toHaveBeenCalled();

        const handover = { ...fields, owner: 'bob' };
        expect((await call(updateProject, 'ann', handover, { id: 'p1' })).status).toBe(403);
        expect((await call(updateProject, 'boss', handover, { id: 'p1' })).status).toBe(200);
        expect(mocks.notifyInCharge).toHaveBeenCalledTimes(1);
    });

    it('lets the person in charge give out, edit and finish the tasks of the project', async () => {
        save(project());
        const fields = { title: 'x', assignee: 'bob', projectId: 'p1', threadId: 'emails' };
        const { status, body } = await call(create, 'ann', fields);
        expect(status).toBe(200);
        expect(body).toMatchObject({ projectId: 'p1', threadId: 'emails' });
        expect((await call(update, 'bob', fields, { id: body.id })).status).toBe(403);
        expect((await call(update, 'ann', fields, { id: body.id })).status).toBe(200);
        // Taking it out of the project would leave them giving tasks outside of it.
        const moved = { title: 'x', assignee: 'bob' };
        expect((await call(update, 'ann', moved, { id: body.id })).status).toBe(403);
        expect((await call(setDone, 'ann', { done: true }, { id: body.id })).status).toBe(200);
    });

    it('only puts tasks in projects and threads that exist', async () => {
        save(project());
        const fields = { title: 'x', assignee: 'ann' };
        const at = async (place: object) =>
            (await call(create, 'boss', { ...fields, ...place })).status;
        expect(await at({ projectId: 'gone' })).toBe(404);
        expect(await at({ projectId: 'p1', threadId: 'gone' })).toBe(400);
        expect(await at({ threadId: 'emails' })).toBe(400);
        expect(await at({ projectId: 'p1' })).toBe(200);
    });

    it('keeps the next task of a repeating one in its thread', async () => {
        save(project());
        save(task({ repeat: 'weekly', projectId: 'p1', threadId: 'emails' }));
        const { body } = await call(setDone, 'ann', { done: true }, { id: 't1' });
        expect(body.next).toMatchObject({ projectId: 'p1', threadId: 'emails' });
    });

    it('deletes a project only without open tasks, and reopened ones then leave it', async () => {
        save(project());
        save(task({ projectId: 'p1', threadId: 'emails' }));
        const id = { id: 'p1' };
        expect((await call(removeProject, 'ann', undefined, id)).status).toBe(403);
        expect((await call(removeProject, 'boss', undefined, id)).status).toBe(400);
        await call(setDone, 'ann', { done: true }, { id: 't1' });
        expect((await call(removeProject, 'boss', undefined, id)).status).toBe(200);
        const { body } = await call(setDone, 'ann', { done: false }, { id: 't1' });
        expect(body.task).toMatchObject({ status: 'open', projectId: '', threadId: '' });
    });

    it('lets anyone on the team post updates, shown latest first', async () => {
        save(project());
        const id = { id: 'p1' };
        expect((await call(createUpdate, 'stranger', { text: 'hi' }, id)).status).toBe(403);
        expect((await call(createUpdate, 'bob', { text: '  ' }, id)).status).toBe(400);
        expect((await call(createUpdate, 'bob', { text: 'hi' }, { id: 'gone' })).status).toBe(404);

        const { body: first } = await call(createUpdate, 'bob', { text: 'Emails are out' }, id);
        expect(first).toMatchObject({ author: 'bob', authorName: 'BOB', projectId: 'p1' });
        expect(mocks.notifyUpdate).toHaveBeenCalledTimes(1);
        vi.setSystemTime(new Date('2027-01-05T15:00:00Z'));
        const { body: second } = await call(createUpdate, 'ann', { text: 'Thanks' }, id);
        expect((await call(listProjectUpdates, 'bob', undefined, id)).body).toEqual({
            updates: [second, first],
        });
        // The project list stays free of them.
        expect((await call(list, 'bob')).body.projects).toHaveLength(1);
    });

    it('lists the latest updates of every project together', async () => {
        save(project());
        save(project({ id: 'p2' }));
        for (let i = 0; i < 12; i++) {
            vi.setSystemTime(new Date(Date.UTC(2027, 0, 5, 10, i)));
            await call(createUpdate, 'bob', { text: `${i}` }, { id: 'p1' });
        }
        vi.setSystemTime(new Date(Date.UTC(2027, 0, 5, 10, 10, 30)));
        await call(createUpdate, 'ann', { text: 'Big', important: true }, { id: 'p2' });

        expect((await call(listTeamUpdates, 'stranger')).status).toBe(403);
        const { updates } = (await call(listTeamUpdates, 'bob')).body;
        expect(updates.map((u: { text: string }) => u.text)).toEqual([
            '11',
            'Big',
            '10',
            '9',
            '8',
            '7',
            '6',
            '5',
            '4',
            '3',
            '2',
        ]);
        expect(updates[0].important).toBe(false);
        expect(updates[1].important).toBe(true);
    });

    it('lets people delete their own updates and those on projects they run', async () => {
        save(project());
        save(project({ id: 'p2', owner: 'bob' }));
        const post = async (username: string) =>
            (await call(createUpdate, username, { text: 'x' }, { id: 'p1' })).body.id;
        const byAnn = await post('ann');
        const byBob = await post('bob');
        const del = async (username: string, updateId: string, id = 'p1') =>
            (await call(removeUpdate, username, undefined, { id, updateId })).status;
        expect(await del('bob', byAnn)).toBe(403);
        expect(await del('bob', byAnn, 'p2')).toBe(403);
        expect(await del('ann', byBob)).toBe(200);
        expect(await del('ann', byBob)).toBe(404);

        await call(removeProject, 'boss', undefined, { id: 'p1' });
        expect([...mocks.items.values()].filter((i) => i.type === 'UPDATE')).toEqual([]);
    });

    it('keeps people on the team while they are in charge of a project', async () => {
        save(project());
        const { status, body } = await call(removeMember, 'boss', undefined, { username: 'ann' });
        expect(status).toBe(400);
        expect(body.message).toContain('January promo');
    });

    it('lets only managers change the team', async () => {
        const args = [{ role: 'member' }, { username: 'cat' }] as const;
        expect((await call(setMember, 'ann', ...args)).status).toBe(403);
        expect((await call(setMember, 'boss', ...args)).body).toEqual(member('cat'));
        expect((await call(removeMember, 'ann', undefined, { username: 'cat' })).status).toBe(403);
    });

    it('keeps people on the team while they have open tasks', async () => {
        save(task());
        expect((await call(removeMember, 'boss', undefined, { username: 'ann' })).status).toBe(400);
        save(task({ status: 'done' }));
        expect((await call(removeMember, 'boss', undefined, { username: 'ann' })).status).toBe(200);
    });
});
