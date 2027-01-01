import {
    ListTeamTasksResponse,
    TeamProject,
    TeamTask,
} from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useSyncExternalStore } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dueLabel, groupByThread, groupForPerson, groupTasks, repeatLabel } from './taskGroups';
import { TeamTasksPage } from './TeamTasksPage';

const api = vi.hoisted(() => ({
    listTeamTasks: vi.fn(),
    createTeamTask: vi.fn(),
    updateTeamTask: vi.fn(),
    setTeamTaskDone: vi.fn(),
    setSubtaskDone: vi.fn(),
    deleteTeamTask: vi.fn(),
    createTeamProject: vi.fn(),
    updateTeamProject: vi.fn(),
    deleteTeamProject: vi.fn(),
    listProjectUpdates: vi.fn(),
    listTeamUpdates: vi.fn(),
    createProjectUpdate: vi.fn(),
    deleteProjectUpdate: vi.fn(),
    setTeamMember: vi.fn(),
    removeTeamMember: vi.fn(),
}));
vi.mock('@/api/teamTaskApi', () => api);
/** A stand-in for the address bar. */
const url = vi.hoisted(() => {
    let params = '';
    const listeners = new Set<() => void>();
    return {
        get: () => params,
        set: (next: string) => {
            params = next;
            listeners.forEach((l) => l());
        },
        subscribe: (l: () => void) => {
            listeners.add(l);
            return () => listeners.delete(l);
        },
    };
});
vi.mock('@/hooks/useNextSearchParams', () => ({
    useNextSearchParams: () => ({
        searchParams: new URLSearchParams(useSyncExternalStore(url.subscribe, url.get)),
        setSearchParams: (p: Record<string, string>) => url.set(new URLSearchParams(p).toString()),
    }),
}));
vi.mock('@/components/navigation/Link', () => ({
    Link: ({ href, children, ...props }: React.ComponentProps<'a'>) => (
        <a
            href={href}
            aria-label={props['aria-label']}
            onClick={(e) => {
                e.preventDefault();
                url.set(href?.split('?')[1] ?? '');
            }}
        >
            {children}
        </a>
    ),
}));
vi.mock('@/hooks/useMemberSearch', () => ({ useMemberSearch: () => [] }));
vi.mock('@/profile/Avatar', () => ({ default: () => null }));
vi.mock('@/loading/LoadingPage', () => ({ default: () => <div>loading</div> }));

const task = (fields: Partial<TeamTask>): TeamTask => ({
    type: 'TASK',
    id: 't1',
    title: 'Post the reel',
    notes: '',
    assignee: 'ann',
    assigneeName: 'Ann',
    dueDate: '',
    repeat: 'none',
    projectId: '',
    threadId: '',
    urgent: false,
    tags: [],
    subtasks: [],
    status: 'open',
    createdAt: '',
    createdBy: 'boss',
    updatedAt: '',
    ...fields,
});

const promo: TeamProject = {
    type: 'PROJECT',
    id: 'p1',
    name: 'January promo',
    owner: 'ann',
    ownerName: 'Ann',
    color: 'blue',
    details: '',
    threads: [
        { id: 'emails', name: 'Emails' },
        { id: 'videos', name: 'Videos' },
    ],
    createdAt: '',
    createdBy: 'boss',
    updatedAt: '',
};

const members: ListTeamTasksResponse['members'] = [
    { type: 'MEMBER', id: 'ann', displayName: 'Ann', role: 'member' },
    { type: 'MEMBER', id: 'boss', displayName: 'Boss', role: 'manager' },
];
const tasks = [
    task({ id: 'a', title: 'Reel' }),
    task({ id: 'b', title: 'Newsletter', assignee: 'boss', assigneeName: 'Boss' }),
];

async function open(
    username: string,
    role: 'manager' | 'member',
    data: Partial<ListTeamTasksResponse> = {},
) {
    api.listTeamTasks.mockResolvedValue({
        data: { me: { username, role }, members, projects: [], tasks, ...data },
    });
    // Most tests are about lists of tasks and not the dashboard.
    if (!url.get()) {
        url.set(role === 'manager' ? 'view=all' : `person=${username}`);
    }
    render(<TeamTasksPage />);
    await screen.findByRole('heading', { level: 1 });
}

describe('TeamTasksPage', () => {
    beforeEach(() => {
        Object.values(api).forEach((m) => m.mockReset());
        url.set('');
        api.listProjectUpdates.mockResolvedValue({ data: { updates: [] } });
        api.listTeamUpdates.mockResolvedValue({ data: { updates: [] } });
    });
    afterEach(() => {
        cleanup();
        vi.unstubAllGlobals();
    });

    it('shows members their own tasks and nothing for managers', async () => {
        await open('ann', 'member');
        expect(screen.getByText('Reel')).toBeTruthy();
        expect(screen.queryByText('Newsletter')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Edit team' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'New project' })).toBeNull();

        fireEvent.click(screen.getByRole('link', { name: 'Everyone' }));
        const other = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Finish Newsletter' });
        expect(other.disabled).toBe(true);

        // A task from a manager opens without anything to edit.
        fireEvent.click(screen.getByText('Reel'));
        expect(
            within(screen.getByRole('dialog')).queryByRole('button', { name: 'Save' }),
        ).toBeNull();
    });

    it('adds a one-time task with a title and Enter', async () => {
        await open('ann', 'member');
        api.createTeamTask.mockImplementation((fields: object) =>
            Promise.resolve({ data: task({ ...fields, id: 'new' }) }),
        );
        fireEvent.click(screen.getByRole('button', { name: 'New task' }));
        expect(screen.queryByLabelText('Who')).toBeNull();
        const input = screen.getByLabelText('What needs to be done?');
        fireEvent.change(input, { target: { value: 'Edit the video' } });
        fireEvent.submit(input);
        await screen.findByText('Edit the video');
        expect(api.createTeamTask).toHaveBeenCalledWith({
            title: 'Edit the video',
            notes: '',
            assignee: 'ann',
            dueDate: '',
            repeat: 'none',
            projectId: '',
            threadId: '',
            urgent: false,
            tags: [],
            subtasks: [],
        });
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });

    it('gives a recurring task a first due date', async () => {
        await open('boss', 'manager');
        api.createTeamTask.mockResolvedValue({ data: task({ id: 'new', title: 'Newsletter 2' }) });
        fireEvent.click(screen.getByRole('button', { name: 'New task' }));
        fireEvent.change(screen.getByLabelText('What needs to be done?'), {
            target: { value: 'Newsletter 2' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Recurring' }));
        fireEvent.click(screen.getByRole('button', { name: 'Add task' }));
        await screen.findByText('Newsletter 2');
        const [fields] = api.createTeamTask.mock.calls[0] as [{ repeat: string; dueDate: string }];
        expect(fields.repeat).toBe('weekly');
        expect(fields.dueDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    it('lets the person in charge add tasks to a thread for anyone', async () => {
        await open('ann', 'member', { projects: [promo] });
        api.createTeamTask.mockImplementation((fields: object) =>
            Promise.resolve({ data: task({ ...fields, id: 'new' }) }),
        );
        const managed = within(screen.getByRole('region', { name: 'Projects I manage' }));
        fireEvent.click(managed.getByRole('link', { name: /January promo/ }));
        expect(screen.getByText('Ann is in charge')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Add task to Videos' }));
        expect(screen.getByLabelText('Who')).toBeTruthy();
        const input = screen.getByLabelText('What needs to be done?');
        fireEvent.change(input, { target: { value: 'Film the intro' } });
        fireEvent.submit(input);
        const videos = within(await screen.findByRole('region', { name: 'Videos' }));
        await videos.findByText('Film the intro');
        expect(api.createTeamTask.mock.calls[0][0]).toMatchObject({
            projectId: 'p1',
            threadId: 'videos',
        });
    });

    it('lets managers add a project with threads and someone in charge', async () => {
        await open('boss', 'manager');
        api.createTeamProject.mockResolvedValue({ data: promo });
        fireEvent.click(screen.getByRole('link', { name: 'Projects' }));
        fireEvent.click(screen.getByRole('button', { name: 'New project' }));
        fireEvent.change(screen.getByLabelText('Project name'), {
            target: { value: 'January promo' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Add thread' }));
        fireEvent.change(screen.getByLabelText('Thread 1'), { target: { value: 'Emails' } });
        // An empty one is left out.
        fireEvent.click(screen.getByRole('button', { name: 'Add thread' }));
        fireEvent.click(screen.getByRole('button', { name: 'Add project' }));
        await screen.findByRole('heading', { name: 'January promo' });
        expect(api.createTeamProject).toHaveBeenCalledWith({
            name: 'January promo',
            owner: 'boss',
            color: 'orange',
            details: '',
            threads: [{ id: '', name: 'Emails' }],
        });
    });

    it('keeps projects of others closed to members', async () => {
        url.set('view=projects');
        await open('ann', 'member', { projects: [{ ...promo, owner: 'boss', ownerName: 'Boss' }] });
        expect(screen.queryByRole('button', { name: 'New project' })).toBeNull();
        fireEvent.click(screen.getByRole('link', { name: /January promo/ }));
        expect(screen.queryByRole('button', { name: 'Edit project' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'New thread' })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Add task to Emails' }));
        expect(screen.queryByLabelText('Who')).toBeNull();
    });

    it('finishes a repeating task and undoes it', async () => {
        const reel = task({ id: 'a', title: 'Reel', repeat: 'weekly', dueDate: '2027-01-04' });
        const next = { ...reel, id: 'n', dueDate: '2027-01-11' };
        await open('ann', 'member', { tasks: [reel] });
        api.setTeamTaskDone.mockResolvedValueOnce({
            data: { task: { ...reel, status: 'done' }, next },
        });
        fireEvent.click(screen.getByRole('checkbox', { name: 'Finish Reel' }));
        await screen.findByRole('button', { name: 'Show finished (1)' });
        expect(screen.getAllByText('Reel')).toHaveLength(1);

        api.setTeamTaskDone.mockResolvedValueOnce({ data: { task: reel, removedId: 'n' } });
        fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
        await waitFor(() => expect(screen.queryByText('Show finished (1)')).toBeNull());
        expect(api.setTeamTaskDone).toHaveBeenLastCalledWith('a', false);
        expect(screen.getAllByText('Reel')).toHaveLength(1);
    });

    it('gives each person a page with current, recurring and managed work', async () => {
        await open('boss', 'manager', {
            projects: [promo],
            tasks: [
                task({ id: 'a', title: 'Reel' }),
                task({ id: 'b', title: 'Fire', urgent: true }),
                task({ id: 'c', title: 'Digest', repeat: 'weekly', dueDate: '2999-01-01' }),
                task({ id: 'd', title: 'Due now', repeat: 'daily', dueDate: '2020-01-01' }),
                task({ id: 'e', title: 'Not hers', assignee: 'boss', projectId: 'p1' }),
            ],
        });
        fireEvent.click(screen.getByRole('link', { name: 'People' }));
        fireEvent.click(screen.getByRole('link', { name: /^Ann/ }));
        await screen.findByRole('heading', { name: 'Ann' });
        const section = (name: string) => within(screen.getByRole('region', { name }));
        expect(section('Urgent').getByText('Fire')).toBeTruthy();
        expect(section('Current').getByText('Reel')).toBeTruthy();
        expect(section('Recurring').getByText('Due now')).toBeTruthy();
        expect(section('Recurring').getByText('Digest')).toBeTruthy();
        expect(screen.queryByText('Not hers')).toBeNull();

        fireEvent.click(section('Projects they manage').getByRole('link'));
        await screen.findByText('Ann is in charge');
        expect(url.get()).toBe('project=p1');
        expect(screen.getByText('Not hers')).toBeTruthy();
    });

    it('shows the details of a project and lets anyone post updates', async () => {
        const details = 'Sell 100 spots. Plan: https://dojo.test/plan.';
        const update = (id: string, author: string, text: string) => ({
            type: 'UPDATE',
            id,
            projectId: 'p1',
            text,
            important: false,
            author,
            authorName: author,
            createdAt: '2027-01-01T12:00:00Z',
        });
        api.listProjectUpdates.mockResolvedValue({
            data: { updates: [update('u1', 'boss', 'Banner is live')] },
        });
        api.createProjectUpdate.mockResolvedValue({ data: update('u2', 'ann', 'Emails sent') });
        url.set('project=p1');
        await open('ann', 'member', { projects: [{ ...promo, owner: 'boss', details }] });

        const link = screen.getByRole<HTMLAnchorElement>('link', { name: /dojo.test/ });
        expect(link.getAttribute('href')).toBe('https://dojo.test/plan');
        expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
        await screen.findByText('Banner is live');

        const box = screen.getByRole('textbox', { name: 'Share an update' });
        fireEvent.change(box, { target: { value: 'Emails sent' } });
        fireEvent.click(screen.getByRole('button', { name: 'Important' }));
        fireEvent.click(screen.getByRole('button', { name: 'Post' }));
        await screen.findByText('Emails sent', { selector: 'p' });
        expect(api.createProjectUpdate).toHaveBeenCalledWith('p1', 'Emails sent', true);
        // Only their own can be deleted by someone who does not run the project.
        expect(screen.getByRole('button', { name: 'Delete update by ann' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Delete update by boss' })).toBeNull();
    });

    it('has tabs on phones that lead to the projects and each part of one', async () => {
        vi.stubGlobal('scrollTo', vi.fn());
        vi.stubGlobal('matchMedia', (query: string) => ({
            matches: query.includes('max-width'),
            media: query,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            addListener: vi.fn(),
            removeListener: vi.fn(),
        }));
        await open('ann', 'member', { projects: [{ ...promo, details: 'Sell 100 spots' }] });

        const tabs = within(screen.getByRole('navigation'));
        fireEvent.click(tabs.getByRole('link', { name: 'Projects' }));
        expect(screen.getByRole('heading', { level: 1, name: 'Projects' })).toBeTruthy();
        fireEvent.click(screen.getByRole('link', { name: /January promo/ }));

        expect(screen.getAllByRole('button', { name: /Add task to/ })).toHaveLength(2);
        expect(screen.queryByRole('region', { name: 'Details' })).toBeNull();
        fireEvent.click(screen.getByRole('tab', { name: 'Details' }));
        expect(screen.getByRole('region', { name: 'Details' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: /Add task to/ })).toBeNull();

        fireEvent.click(tabs.getByRole('link', { name: 'People' }));
        expect(screen.getByRole('link', { name: /Ann \(me\)/ })).toBeTruthy();
    });

    it('starts on a dashboard with projects, tasks and important updates first', async () => {
        const update = (id: string, text: string, important: boolean, daysAgo: number) => ({
            type: 'UPDATE',
            id,
            projectId: 'p1',
            text,
            important,
            author: 'boss',
            authorName: 'Boss',
            createdAt: new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString(),
        });
        api.listTeamUpdates.mockResolvedValue({
            data: {
                updates: [
                    update('u1', 'Small news', false, 1),
                    update('u2', 'Big news', true, 2),
                    update('u3', 'Old big news', true, 30),
                ],
            },
        });
        url.set('view=dashboard');
        await open('ann', 'member', {
            projects: [promo],
            tasks: [
                task({ id: 'a', title: 'Reel' }),
                task({ id: 'b', title: 'Calm', assignee: 'boss', assigneeName: 'Boss' }),
                task({ id: 'c', title: 'Fire', assignee: 'boss', urgent: true }),
            ],
        });
        await screen.findByText('Big news');
        const section = (name: string) => within(screen.getByRole('region', { name }));
        expect(
            section('Updates')
                .getAllByText(/news/)
                .map((e) => e.textContent),
        ).toEqual(['Big news', 'Small news', 'Old big news']);
        expect(section('My tasks').getByText('Reel')).toBeTruthy();
        expect(screen.queryByText('Calm')).toBeNull();

        fireEvent.click(section('Projects').getByRole('link', { name: /January promo/ }));
        expect(screen.getByText('Ann is in charge')).toBeTruthy();
    });

    it('filters by tag and adds tags and subtasks', async () => {
        await open('boss', 'manager', {
            tasks: [
                task({ id: 'a', title: 'Reel', tags: ['video'] }),
                task({ id: 'b', title: 'Mail' }),
            ],
        });
        api.createTeamTask.mockResolvedValue({
            data: task({ id: 'new', title: 'Cut', tags: ['video'] }),
        });
        fireEvent.click(screen.getByRole('link', { name: '#video' }));
        await screen.findByRole('heading', { name: '#video' });
        expect(screen.queryByText('Mail')).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'New task' }));
        const title = screen.getByLabelText('What needs to be done?');
        fireEvent.change(title, { target: { value: 'Cut' } });
        fireEvent.click(screen.getByRole('button', { name: 'Urgent' }));
        fireEvent.click(screen.getByRole('button', { name: 'Add subtask' }));
        const first = screen.getByRole('textbox', { name: 'Subtask 1' });
        fireEvent.change(first, { target: { value: 'Trim' } });
        fireEvent.keyDown(first, { key: 'Enter' });
        expect(screen.getByRole('textbox', { name: 'Subtask 2' })).toBeTruthy();
        expect(api.createTeamTask).not.toHaveBeenCalled();
        // A tag that was typed without Enter counts too.
        fireEvent.change(screen.getByLabelText('Tags (optional)'), { target: { value: '#Reels' } });
        fireEvent.submit(title);
        await screen.findByText('Cut');
        expect(api.createTeamTask.mock.calls[0][0]).toMatchObject({
            urgent: true,
            tags: ['video', 'reels'],
            subtasks: [{ id: '', title: 'Trim', done: false }],
        });
    });

    it('ticks a subtask from the list', async () => {
        const reel = task({ title: 'Reel', subtasks: [{ id: 's', title: 'Trim', done: false }] });
        await open('ann', 'member', { tasks: [reel] });
        api.setSubtaskDone.mockResolvedValue({
            data: { ...reel, subtasks: [{ id: 's', title: 'Trim', done: true }] },
        });
        expect(screen.getByText('0/1')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Show subtasks of Reel' }));
        fireEvent.click(screen.getByRole('checkbox', { name: 'Trim' }));
        await screen.findByText('1/1');
        expect(api.setSubtaskDone).toHaveBeenCalledWith('t1', 's', true);
    });

    it('shows why someone cannot leave the team', async () => {
        await open('boss', 'manager');
        fireEvent.click(screen.getByRole('link', { name: 'People' }));
        fireEvent.click(screen.getByRole('button', { name: 'Edit team' }));
        api.removeTeamMember.mockRejectedValue({
            response: { data: { message: 'They still have 1 open task.' } },
        });
        const dialog = within(screen.getByRole('dialog'));
        fireEvent.click(dialog.getByRole('button', { name: 'Remove Ann' }));
        await dialog.findByText('They still have 1 open task.');
        expect(dialog.getByText('Ann')).toBeTruthy();
    });

    it('starts with adding the team', async () => {
        await open('admin', 'manager', { members: [], tasks: [] });
        expect(screen.getByRole('button', { name: 'Add your team' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'New task' })).toBeNull();
    });

    it('tells people who are not on the team', async () => {
        api.listTeamTasks.mockRejectedValue({
            response: { data: { message: 'You are not on the team' } },
        });
        render(<TeamTasksPage />);
        await screen.findByText('You are not on the team');
    });
});

describe('task groups', () => {
    it('puts each task of a person in one list', () => {
        const due = (id: string, fields: Partial<TeamTask>) => task({ id, title: id, ...fields });
        const { urgent, current, recurring } = groupForPerson([
            due('later', { repeat: 'weekly', dueDate: '2027-01-05' }),
            due('today', { repeat: 'weekly', dueDate: '2027-01-04' }),
            due('undated', {}),
            due('urgent', { urgent: true, repeat: 'weekly', dueDate: '2027-01-05' }),
            due('done', { status: 'done' }),
        ]);
        expect([urgent, current, recurring].map((l) => l.map((t) => t.id))).toEqual([
            ['urgent'],
            ['undated'],
            ['today', 'later'],
        ]);
    });

    it('sorts open tasks by when they are due', () => {
        const due = (id: string, dueDate: string) => task({ id, title: id, dueDate });
        const groups = groupTasks(
            [
                due('later', '2027-02-01'),
                due('none', ''),
                due('soon', '2027-01-05'),
                { ...due('fire', '2027-03-01'), urgent: true },
                due('late', '2027-01-03'),
                { ...due('done', '2027-01-04'), status: 'done' },
            ],
            '2027-01-04',
        );
        expect(groups.map((g) => [g.name, g.tasks.map((t) => t.id)])).toEqual([
            ['Urgent', ['fire']],
            ['Overdue', ['late']],
            ['Upcoming', ['soon', 'later']],
            ['No due date', ['none']],
        ]);
    });

    it('sorts the tasks of a project by thread', () => {
        const at = (id: string, threadId: string, dueDate = '') =>
            task({ id, title: id, projectId: 'p1', threadId, dueDate });
        const groups = groupByThread(promo, [
            at('undated', 'emails'),
            at('dated', 'emails', '2027-01-05'),
            at('from a removed thread', 'gone'),
            task({ id: 'elsewhere' }),
        ]);
        expect(groups.map((g) => [g.thread?.name, g.tasks.map((t) => t.id)])).toEqual([
            [undefined, ['from a removed thread']],
            ['Emails', ['dated', 'undated']],
            ['Videos', []],
        ]);
    });

    it.each([
        ['weekly', 'Every Monday'],
        ['biweekly', 'Every other Monday'],
        ['monthly', 'Monthly on the 4th'],
        ['weekdays', 'Every weekday'],
    ] as const)('says how often a %s task repeats', (repeat, label) => {
        expect(repeatLabel({ repeat, dueDate: '2027-01-04' })).toBe(label);
    });

    it.each([
        ['2027-01-04', 'Today'],
        ['2027-01-05', 'Tomorrow'],
        ['2027-01-03', 'Yesterday'],
        ['2027-01-08', 'Fri, Jan 8'],
        ['2028-01-08', 'Sat, Jan 8, 2028'],
    ])('names %s', (day, label) => {
        expect(dueLabel(day, '2027-01-04')).toBe(label);
    });
});
