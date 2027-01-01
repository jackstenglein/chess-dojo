import {
    ListTeamTasksResponse,
    TeamProject,
    TeamTask,
} from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dueLabel, groupByThread, groupTasks, repeatLabel } from './taskGroups';
import { TeamTasksPage } from './TeamTasksPage';

const api = vi.hoisted(() => ({
    listTeamTasks: vi.fn(),
    createTeamTask: vi.fn(),
    updateTeamTask: vi.fn(),
    setTeamTaskDone: vi.fn(),
    deleteTeamTask: vi.fn(),
    createTeamProject: vi.fn(),
    updateTeamProject: vi.fn(),
    deleteTeamProject: vi.fn(),
    setTeamMember: vi.fn(),
    removeTeamMember: vi.fn(),
}));
vi.mock('@/api/teamTaskApi', () => api);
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
    render(<TeamTasksPage />);
    await screen.findByRole('heading', { name: 'Tasks' });
}

describe('TeamTasksPage', () => {
    beforeEach(() => Object.values(api).forEach((m) => m.mockReset()));
    afterEach(cleanup);

    it('shows members their own tasks and nothing for managers', async () => {
        await open('ann', 'member');
        expect(screen.getByText('Reel')).toBeTruthy();
        expect(screen.queryByText('Newsletter')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Team' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'New project' })).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: /All tasks/ }));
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
        fireEvent.click(screen.getByRole('button', { name: /January promo/ }));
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
            threads: [{ id: '', name: 'Emails' }],
        });
    });

    it('keeps projects of others closed to members', async () => {
        await open('ann', 'member', { projects: [{ ...promo, owner: 'boss', ownerName: 'Boss' }] });
        fireEvent.click(screen.getByRole('button', { name: /January promo/ }));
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

    it('shows why someone cannot leave the team', async () => {
        await open('boss', 'manager');
        fireEvent.click(screen.getByRole('button', { name: 'Team' }));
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
    it('sorts open tasks by when they are due', () => {
        const due = (id: string, dueDate: string) => task({ id, title: id, dueDate });
        const groups = groupTasks(
            [
                due('later', '2027-02-01'),
                due('none', ''),
                due('soon', '2027-01-05'),
                due('late', '2027-01-03'),
                { ...due('done', '2027-01-04'), status: 'done' },
            ],
            '2027-01-04',
        );
        expect(groups.map((g) => [g.name, g.tasks.map((t) => t.id)])).toEqual([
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
