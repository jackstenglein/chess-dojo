import { TeamTask } from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { digest, digestMessages, notifyAssigned, notifyFinished } from './notify';

const mocks = vi.hoisted(() => ({
    ses: vi.fn(),
    post: vi.fn(),
    getUser: vi.fn(),
    listTasks: vi.fn(),
}));
vi.mock('axios', () => ({ default: { post: mocks.post } }));
vi.mock('@aws-sdk/client-sesv2', () => ({
    SESv2Client: class {
        send = mocks.ses;
    },
    SendEmailCommand: class {
        constructor(public input: unknown) {}
    },
}));
vi.mock('../directoryService/database', () => ({ getUser: mocks.getUser }));
vi.mock('./database', () => ({ listTasks: mocks.listTasks }));

const boss = { username: 'boss', role: 'manager', name: 'Boss' } as const;
const ann = { username: 'ann', role: 'member', name: 'Ann' } as const;

const task = (fields: Partial<TeamTask> = {}): TeamTask => ({
    type: 'TASK',
    id: 't1',
    title: 'Post the reel',
    notes: '',
    assignee: 'ann',
    assigneeName: 'Ann',
    dueDate: '2027-01-04',
    repeat: 'weekly',
    status: 'open',
    createdAt: '',
    createdBy: 'boss',
    updatedAt: '',
    ...fields,
});

const posts = () => mocks.post.mock.calls.map(([, body]) => body.content as string);
const emails = () => mocks.ses.mock.calls.map(([command]) => command.input);

describe('task messages', () => {
    beforeEach(() => {
        vi.useFakeTimers({ now: new Date('2027-01-04T13:00:00Z'), toFake: ['Date'] });
        vi.spyOn(console, 'log').mockImplementation(() => undefined);
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        vi.stubEnv('frontendHost', 'https://dojo.test');
        vi.stubEnv('discordTasksWebhookUrl', 'https://discord.test/hook');
        Object.values(mocks).forEach((m) => m.mockReset());
        mocks.getUser.mockImplementation(async (username: string) => ({
            username,
            email: `${username}@dojo.test`,
            discordId: username === 'ann' ? '42' : undefined,
        }));
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllEnvs();
        vi.restoreAllMocks();
    });

    it('announces a new task on Discord and by email', async () => {
        await notifyAssigned(task({ title: 'Fix <b> & *stars*' }), boss);
        expect(posts()).toEqual([
            '📌 <@42>: [Fix \\<b\\> & \\*stars\\*](https://dojo.test/team-tasks) (due Mon, Jan 4, every week), from Boss',
        ]);
        expect(mocks.post.mock.calls[0][1].allowed_mentions).toEqual({ parse: ['users'] });
        const [{ Destination, Content }] = emails();
        expect(Destination.ToAddresses).toEqual(['ann@dojo.test']);
        expect(Content.Simple.Body.Html.Data).toContain('Fix &lt;b&gt; &amp; *stars*');
    });

    it('does not email people about tasks they gave themselves', async () => {
        await notifyAssigned(task(), ann);
        expect(posts()).toHaveLength(1);
        expect(emails()).toEqual([]);
    });

    it('still emails when Discord fails, without logging the webhook', async () => {
        mocks.post.mockRejectedValue(new Error('Request failed with status code 404'));
        await expect(notifyAssigned(task(), boss)).resolves.toBeUndefined();
        expect(emails()).toHaveLength(1);
        expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('discord.test');
    });

    it('announces a finished task', async () => {
        await notifyFinished(task(), ann, task({ dueDate: '2027-01-11' }));
        await notifyFinished(task(), boss);
        expect(posts()).toEqual([
            '✅ Ann finished **Post the reel** (next: Mon, Jan 11)',
            '✅ Boss finished **Post the reel** for Ann',
        ]);
    });

    it('sends the digest once to the channel and once to each person', async () => {
        mocks.listTasks.mockResolvedValue([
            task({ title: 'Today' }),
            task({ title: 'Late', dueDate: '2027-01-02', assignee: 'bob', assigneeName: 'Bob' }),
            task({ title: 'Late too', dueDate: '2027-01-03' }),
            task({ title: 'Tomorrow', dueDate: '2027-01-05' }),
            task({ title: 'Whenever', dueDate: '' }),
            task({ title: 'Finished', status: 'done' }),
        ]);
        await digest();
        expect(posts()).toEqual([
            [
                '☀️ **[Tasks for Mon, Jan 4](https://dojo.test/team-tasks)**',
                '**Due today**',
                '• Today: <@42>',
                '**Overdue**',
                '• Late: **Bob** (was due Sat, Jan 2)',
                '• Late too: <@42> (was due Sun, Jan 3)',
            ].join('\n'),
        ]);
        expect(
            emails().map((e) => [e.Destination.ToAddresses[0], e.Content.Simple.Subject.Data]),
        ).toEqual([
            ['bob@dojo.test', 'You have 1 task due'],
            ['ann@dojo.test', 'You have 2 tasks due'],
        ]);
    });

    it('sends nothing when nothing is due', async () => {
        mocks.listTasks.mockResolvedValue([task({ dueDate: '2027-01-05' })]);
        await digest();
        expect(posts()).toEqual([]);
        expect(emails()).toEqual([]);
    });

    it('splits a long digest without losing tasks', () => {
        const many = Array.from({ length: 60 }, (_, i) =>
            task({ title: `Task ${i} ${'x'.repeat(80)}` }),
        );
        const messages = digestMessages(many, {}, '2027-01-04');
        expect(messages.length).toBeGreaterThan(1);
        expect(messages.every((m) => m.length <= 2000)).toBe(true);
        expect(messages.join('\n').match(/• Task/g)).toHaveLength(60);
    });
});
