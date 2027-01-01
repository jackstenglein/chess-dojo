import { describe, expect, it } from 'vitest';
import {
    canEditTask,
    canFinishTask,
    createTeamTaskSchema,
    nextDueDate,
    TaskRepeat,
    teamToday,
} from './api';

describe('nextDueDate', () => {
    it.each<[string, TaskRepeat, string, string, string | undefined]>([
        ['one-off', 'none', '2027-01-04', '2027-01-04', undefined],
        ['daily', 'daily', '2027-01-04', '2027-01-04', '2027-01-05'],
        ['Friday to Monday', 'weekdays', '2027-01-08', '2027-01-08', '2027-01-11'],
        ['weekly, finished early', 'weekly', '2027-01-08', '2027-01-06', '2027-01-15'],
        ['weekly, finished late', 'weekly', '2027-01-04', '2027-01-13', '2027-01-18'],
        [
            'weekly, finished on the next day it is due',
            'weekly',
            '2027-01-04',
            '2027-01-11',
            '2027-01-11',
        ],
        ['biweekly', 'biweekly', '2027-01-04', '2027-01-04', '2027-01-18'],
        ['monthly', 'monthly', '2027-01-15', '2027-01-15', '2027-02-15'],
        ['monthly over a new year', 'monthly', '2026-12-15', '2026-12-15', '2027-01-15'],
        ['monthly into a short month', 'monthly', '2027-01-31', '2027-01-31', '2027-02-28'],
    ])('%s', (_, repeat, dueDate, today, expected) => {
        expect(nextDueDate({ repeat, dueDate }, today)).toBe(expected);
    });

    it('returns to the 31st after a short month', () => {
        expect(
            nextDueDate({ repeat: 'monthly', dueDate: '2027-02-28', repeatDay: 31 }, '2027-02-28'),
        ).toBe('2027-03-31');
    });
});

describe('teamToday', () => {
    it('uses the time zone of the team', () => {
        expect(teamToday(new Date('2027-01-05T03:00:00Z'))).toBe('2027-01-04');
        expect(teamToday(new Date('2027-01-05T13:00:00Z'))).toBe('2027-01-05');
    });
});

describe('roles', () => {
    const manager = { username: 'boss', role: 'manager' } as const;
    const member = { username: 'ann', role: 'member' } as const;

    it.each([
        ['manager, any task', manager, 'ann', 'boss', true, true],
        ['member, own task they added', member, 'ann', 'ann', true, true],
        ['member, task given to them', member, 'ann', 'boss', true, false],
        ['member, task they added that moved to someone else', member, 'bob', 'ann', false, false],
        ['member, task of someone else', member, 'bob', 'boss', false, false],
    ])('%s', (_, me, assignee, createdBy, finish, edit) => {
        expect(canFinishTask(me, { assignee })).toBe(finish);
        expect(canEditTask(me, { assignee, createdBy })).toBe(edit);
    });
});

describe('createTeamTaskSchema', () => {
    it('treats tags that differ only in # and case as one', () => {
        const tags = ['#Video', 'video', ' social  media '];
        const task = createTeamTaskSchema.parse({ title: 'x', assignee: 'ann', tags });
        expect(task.tags).toEqual(['video', 'social media']);
        expect(
            createTeamTaskSchema.safeParse({ title: 'x', assignee: 'ann', tags: ['#'] }).success,
        ).toBe(false);
    });

    it('needs only a title and an assignee', () => {
        expect(createTeamTaskSchema.parse({ title: ' Post the reel ', assignee: 'ann' })).toEqual({
            title: 'Post the reel',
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
    });

    it.each([
        { title: ' ', assignee: 'ann' },
        { title: 'Task', assignee: 'ann', repeat: 'weekly' },
        { title: 'Task', assignee: 'ann', dueDate: '2027-02-30' },
    ])('refuses %j', (request) => {
        expect(createTeamTaskSchema.safeParse(request).success).toBe(false);
    });
});
