import { describe, expect, it, vi } from 'vitest';
import { User } from '../database/user';

const { mockPost } = vi.hoisted(() => ({ mockPost: vi.fn() }));
vi.mock('./axiosService', () => ({ axiosService: { post: mockPost } }));

import { updateUserProgress, updateUserTimeline } from './userApi';

/** The server prepared the response while the timer was running. */
const response = {
    username: 'student',
    progress: { 'task-a': { requirementId: 'task-a', counts: { ALL_COHORTS: 11 } } },
    timerSeconds: 0,
    timerStartedAt: '2026-10-24T18:00:00.000Z',
    timerTaskId: 'task-a',
} as unknown as User;

/** The member paused the timer in this tab before the response arrived. */
function pausedLocally() {
    const local = { ...response, timerSeconds: 90, timerStartedAt: '', progress: {} } as User;
    return { local, apply: vi.fn((update: Partial<User>) => Object.assign(local, update)) };
}

describe('userApi progress responses', () => {
    it('updateUserProgress applies progress without restarting a locally paused timer', async () => {
        mockPost.mockResolvedValueOnce({ data: { user: response, timelineEntry: {} } });
        const { local, apply } = pausedLocally();
        await updateUserProgress(
            'token',
            {
                cohort: '1500-1600',
                requirementId: 'task-a',
                previousCount: 10,
                newCount: 11,
                incrementalMinutesSpent: 7,
                date: null,
                notes: '',
            },
            apply,
        );
        expect(apply).toHaveBeenCalledTimes(1);
        expect(local.progress).toEqual(response.progress);
        expect(local).toMatchObject({
            timerSeconds: 90,
            timerStartedAt: '',
            timerTaskId: 'task-a',
        });
    });

    it('updateUserTimeline applies progress without restarting a locally paused timer', async () => {
        mockPost.mockResolvedValueOnce({ data: response });
        const { local, apply } = pausedLocally();
        await updateUserTimeline(
            'token',
            {
                requirementId: 'task-a',
                progress: response.progress['task-a'],
                updated: [],
                deleted: [],
            },
            apply,
        );
        expect(apply).toHaveBeenCalledTimes(1);
        expect(local.progress).toEqual(response.progress);
        expect(local).toMatchObject({
            timerSeconds: 90,
            timerStartedAt: '',
            timerTaskId: 'task-a',
        });
    });
});
