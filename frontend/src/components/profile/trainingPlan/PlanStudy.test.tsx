import { useRequest } from '@/api/Request';
import {
    CustomTask,
    Requirement,
    RequirementCategory,
    ScoreboardDisplay,
} from '@/database/requirement';
import { renderWithIntl } from '@/i18n/intl.test';
import { cleanup, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeUser } from '../info/heatmapTestUtils';
import { COHORT, makeTask } from './__fixtures__/tasks';
import { DailyTrainingPlan } from './daily/DailyTrainingPlan';
import { FullTrainingPlanItem } from './full/FullTrainingPlanItem';
import { TrainingPlanContext } from './TrainingPlanTab';
import { useTrainingPlan, type UseWeeklyTrainingPlanResponse } from './useTrainingPlan';

const viewer = makeUser();
const prerequisite = makeTask({ id: 'prerequisite', isFree: true });
const dojoTask = makeTask({
    material: [{ kind: 'COURSE', courseId: 'sample-course', courseType: 'TACTICS' }],
});
const customTask: CustomTask = {
    id: 'my-task',
    owner: viewer.username,
    name: 'My Games',
    description: '',
    counts: { [COHORT]: 10 },
    category: RequirementCategory.Games,
    scoreboardDisplay: ScoreboardDisplay.ProgressBar,
    updatedAt: dojoTask.updatedAt,
    numberOfCohorts: 1,
    progressBarSuffix: 'Games',
    material: [{ kind: 'DIRECTORY', owner: viewer.username, directoryId: 'my-games' }],
};

vi.mock('@/components/navigation/Link', () => ({ Link: 'a' }));

vi.mock('@/api/cache/requirements', () => ({
    useRequirements: () => ({
        requirements: [prerequisite, dojoTask],
        request: useRequest<never>(),
    }),
}));
vi.mock('@/components/profile/activity/useTimeline', () => ({
    useTimelineContext: () => ({ entries: [] }),
}));
vi.mock('./daily/TaskTimerIconButton', () => ({ TaskTimerIconButton: () => null }));
vi.mock('./WorkGoalSettingsEditor', () => ({ WorkGoalSettingsEditor: () => null }));

function renderPlan(place: 'full' | 'daily', task: Requirement | CustomTask, isCurrentUser = true) {
    if (place === 'full') {
        return renderWithIntl(
            <FullTrainingPlanItem
                user={viewer}
                requirement={task}
                cohort={COHORT}
                isCurrentUser={isCurrentUser}
                isPinned={task === customTask}
                onPinClick={vi.fn()}
            />,
        );
    }

    const user = { ...viewer, customTasks: [customTask], pinnedTasks: [customTask.id] };
    const { result } = renderHook(() => useTrainingPlan(user));
    const suggestions = [{ task, goalMinutes: task === customTask ? 0 : 10 }];
    const plan: UseWeeklyTrainingPlanResponse = {
        ...result.current,
        timeline: [],
        planTimeline: [],
        isCurrentUser,
        isLoading: false,
        suggestionsByDay: Array.from({ length: 7 }, () => suggestions),
        weekSuggestions: suggestions,
        startDate: '2026-01-05',
        endDate: '2026-01-12',
    };
    return renderWithIntl(
        <TrainingPlanContext value={plan}>
            <DailyTrainingPlan />
        </TrainingPlanContext>,
    );
}

describe.each(['full', 'daily'] as const)('%s plan', (place) => {
    afterEach(cleanup);

    it.each([dojoTask, customTask])('links the owner directly to the Reader for $id', (task) => {
        renderPlan(place, task);
        const study = screen.getByRole('link', { name: 'Study' });
        expect(study).toHaveAttribute('href', `/study/${task.id}`);
        expect(study.closest('button')).toBeNull();
    });

    it('omits Study for a visitor', () => {
        renderPlan(place, dojoTask, false);
        expect(screen.queryByRole('link', { name: 'Study' })).not.toBeInTheDocument();
    });

    it('omits Study without material', () => {
        renderPlan(place, { ...dojoTask, material: [] });
        expect(screen.queryByRole('link', { name: 'Study' })).not.toBeInTheDocument();
    });

    it('omits Study with an incomplete prerequisite', () => {
        renderPlan(place, { ...dojoTask, blockers: [prerequisite.id] });
        expect(screen.queryByRole('link', { name: 'Study' })).not.toBeInTheDocument();
    });
});
