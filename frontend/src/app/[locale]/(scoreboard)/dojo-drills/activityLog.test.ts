import { VISION_TRAINER_TASK_ID } from '@/components/profile/trainingPlan/visionTrainerTask';
import { RequirementProgress } from '@/database/requirement';
import { TimelineEntry } from '@/database/timeline';
import { User } from '@/database/user';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ActivityApi, ActivityLog, activityNotes } from './activityLog';

const MINUTE = 60_000;

/** A server that keeps a member's tasks, progress and timeline. */
function server() {
    const user = { username: 'a', dojoCohort: '1500-1600', progress: {} } as unknown as User;
    const timeline = new Map<string, TimelineEntry>();
    const save = (progress: RequirementProgress, entries: TimelineEntry[]) => {
        user.progress = { ...user.progress, [VISION_TRAINER_TASK_ID]: progress };
        for (const e of entries) timeline.set(e.id, e);
    };
    const api = {
        updateUser: vi.fn((update: Partial<User>) => {
            Object.assign(user, update);
            return Promise.resolve();
        }),
        updateUserProgress: vi.fn(
            (r: { cohort: string; newCount: number; incrementalMinutesSpent: number }) => {
                const old = user.progress[VISION_TRAINER_TASK_ID]?.minutesSpent ?? {};
                const entry = {
                    id: `${timeline.size + 1}`,
                    minutesSpent: r.incrementalMinutesSpent,
                    isCustomRequirement: true,
                    ...r,
                } as unknown as TimelineEntry;
                save(
                    {
                        requirementId: VISION_TRAINER_TASK_ID,
                        counts: { ALL_COHORTS: r.newCount },
                        minutesSpent: {
                            ...old,
                            [r.cohort]: (old[r.cohort] ?? 0) + r.incrementalMinutesSpent,
                        },
                        updatedAt: '',
                    },
                    [entry],
                );
                return Promise.resolve({ data: { user, timelineEntry: entry } });
            },
        ),
        updateUserTimeline: vi.fn(
            (r: { progress: RequirementProgress; updated: TimelineEntry[] }) => {
                save(r.progress, r.updated);
                return Promise.resolve();
            },
        ),
    };
    const open = () => new ActivityLog('a', () => ({ user, api: api as unknown as ActivityApi }));
    return { user, api, open, entries: () => [...timeline.values()] };
}

const time = (minutes: number) => ({ type: 'time' as const, ms: minutes * MINUTE });

describe('ActivityLog', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.useFakeTimers({ now: new Date('2027-01-05T12:00:00') });
    });
    afterEach(() => vi.useRealTimers());

    it('adds the task and one entry that grows', async () => {
        const { user, api, open, entries } = server();
        const log = open();
        log.add({ type: 'run', run: 'colors' });
        log.add(time(2.5));
        await vi.advanceTimersByTimeAsync(MINUTE);
        log.add({ type: 'puzzle', drill: 'frozen' });
        log.add(time(1.6));
        await vi.advanceTimersByTimeAsync(0);

        expect(user.customTasks).toHaveLength(1);
        expect(user.customTasks?.[0]).toMatchObject({
            name: 'Vision Trainer',
            category: 'Tactics',
        });
        expect(api.updateUser).toHaveBeenCalledTimes(1);
        expect(entries()).toHaveLength(1);
        expect(entries()[0]).toMatchObject({
            minutesSpent: 4,
            newCount: 4,
            isCustomRequirement: false,
            notes: 'Practiced Square Color and Stepping Stone',
        });
        expect(user.progress[VISION_TRAINER_TASK_ID]).toMatchObject({
            counts: { ALL_COHORTS: 4 },
            minutesSpent: { '1500-1600': 4 },
        });
    });

    it('logs nothing before something was finished, or under a minute', async () => {
        const { open, entries } = server();
        const log = open();
        log.add(time(3));
        await log.save();
        expect(entries()).toHaveLength(0);
        log.add({ type: 'puzzle', drill: 'games' });
        await log.save();
        expect(entries()[0]).toMatchObject({ minutesSpent: 3 });

        log.add(time(0.9));
        await log.save();
        expect(entries()[0]).toMatchObject({ minutesSpent: 3 });
    });

    it('carries on after a reload, and starts a new entry after 30 minutes', async () => {
        const { user, open, entries } = server();
        const first = open();
        first.add({ type: 'run', run: 'vision' });
        first.add(time(1.5));
        await first.save();
        await vi.advanceTimersByTimeAsync(10 * MINUTE);

        const second = open();
        second.add(time(0.5));
        await second.save();
        expect(entries().map((e) => e.minutesSpent)).toEqual([2]);

        await vi.advanceTimersByTimeAsync(31 * MINUTE);
        second.add({ type: 'run', run: 'vision' });
        second.add(time(1));
        await second.save();
        expect(entries().map((e) => e.minutesSpent)).toEqual([2, 1]);
        expect(user.progress[VISION_TRAINER_TASK_ID].minutesSpent).toEqual({ '1500-1600': 3 });
    });

    it('keeps the time when it could not be saved', async () => {
        const { api, open, entries } = server();
        api.updateUserProgress.mockRejectedValueOnce(new Error('offline'));
        const log = open();
        log.add({ type: 'puzzle', drill: 'puzzles' });
        log.add(time(1));
        await log.save();
        expect(entries()).toHaveLength(0);
        await log.save();
        expect(entries()[0]).toMatchObject({
            minutesSpent: 1,
            notes: 'Practiced Blindfold Puzzles',
        });
    });
});

it('names the drills in their order', () => {
    expect(activityNotes(['games', 'colors', 'vision'])).toBe(
        'Practiced Square Color, Piece Vision and Deep Visualization',
    );
});
