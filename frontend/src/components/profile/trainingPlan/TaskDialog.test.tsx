import { Timer, TimerContext } from '@/components/timer/TimerContext';
import { RequirementCategory } from '@/database/requirement';
import { renderWithIntl } from '@/i18n/intl.test';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { COHORT, makeTask } from './__fixtures__/tasks';
import { TaskDialog, TaskDialogView } from './TaskDialog';

const mocks = vi.hoisted(() => ({
    user: { username: 'viewer', dojoCohort: '1400-1500', progress: {} },
    owner: 'viewer',
    entries: [],
    updateUserProgress: vi.fn(),
}));

vi.mock('@/components/navigation/Link', () => ({ Link: 'a' }));

vi.mock('@/auth/Auth', () => ({
    useAuth: () => ({ user: mocks.user }),
    useFreeTier: () => false,
}));

vi.mock('@/components/profile/activity/useTimeline', () => ({
    useTimelineContext: () => ({
        owner: mocks.owner,
        entries: mocks.entries,
        onNewEntry: vi.fn(),
        request: { isLoading: () => false },
    }),
}));

vi.mock('@/api/cache/requirements', () => ({
    useRequirements: () => ({ requirements: [], request: { isLoading: () => false } }),
}));

vi.mock('@/api/Api', () => ({
    useApi: () => ({ updateUserProgress: mocks.updateUserProgress }),
}));

vi.mock('@mui/x-date-pickers-pro', () => ({
    DateTimePicker: () => <input aria-label='Date' readOnly />,
}));

const task = makeTask({
    id: 'polgar',
    name: 'Solve Polgar M2s',
    material: [{ kind: 'COURSE', courseType: 'TACTICS', courseId: 'polgar-book' }],
});

const timer: Timer = {
    timerSeconds: 0,
    isRunning: false,
    isPaused: false,
    showTask: false,
    setShowTask: vi.fn(),
    onStart: vi.fn(),
    onPause: vi.fn(),
    onToggle: vi.fn(),
    onClear: vi.fn(),
    clock: { kind: 'idle' },
    getClock: () => ({ kind: 'idle' }),
    setClock: vi.fn().mockResolvedValue(undefined),
    reconcile: vi.fn().mockResolvedValue(undefined),
    getLabel: () => 'Start Timer',
};

function renderDialog(initialView: TaskDialogView, onClose = vi.fn(), selectedTask = task) {
    return renderWithIntl(
        <TimerContext value={timer}>
            <TaskDialog
                open
                onClose={onClose}
                task={selectedTask}
                initialView={initialView}
                progress={undefined}
                cohort={COHORT}
            />
        </TimerContext>,
    );
}

describe('TaskDialog', () => {
    afterEach(() => {
        cleanup();
        mocks.owner = 'viewer';
        mocks.updateUserProgress.mockReset();
    });

    it.each(Object.values(TaskDialogView))('opens the linked Reader from %s', (view) => {
        renderDialog(view);
        expect(screen.getByRole('link', { name: 'Study' })).toHaveAttribute(
            'href',
            '/study/polgar',
        );
    });

    it('offers both Study and the opening drill on a linked opening task', () => {
        renderDialog(TaskDialogView.Details, vi.fn(), {
            ...task,
            id: 'opening',
            category: RequirementCategory.Opening,
        });
        expect(screen.getByRole('link', { name: 'Study' })).toHaveAttribute(
            'href',
            '/study/opening',
        );
        expect(screen.getByRole('link', { name: 'Open in Openings' })).toHaveAttribute(
            'href',
            '/openings/drill?requirementId=opening',
        );
        expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    });

    it.each(Object.values(TaskDialogView))('omits Study in %s without material', (view) => {
        renderDialog(view, vi.fn(), { ...task, material: [] });
        expect(screen.queryByRole('link', { name: 'Study' })).not.toBeInTheDocument();
    });

    it('leaves edits unsaved on Study clicks and disables Study during a save', async () => {
        const save = Promise.withResolvers<never>();
        mocks.updateUserProgress.mockReturnValue(save.promise);
        renderDialog(TaskDialogView.Progress);
        fireEvent.change(screen.getByRole('textbox', { name: 'Comments' }), {
            target: { value: 'Unsubmitted notes' },
        });
        const study = screen.getByRole('link', { name: 'Study' });
        study.addEventListener('click', (event) => event.preventDefault(), { once: true });
        fireEvent.click(study);
        expect(mocks.updateUserProgress).not.toHaveBeenCalled();

        fireEvent.click(screen.getByTestId('task-updater-save-button'));
        expect(mocks.updateUserProgress).toHaveBeenCalledOnce();
        expect(screen.queryByRole('link', { name: 'Study' })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Study' })).toBeDisabled();

        save.reject(new Error('Save failed'));
        expect(await screen.findByRole('link', { name: 'Study' })).toHaveAttribute(
            'href',
            '/study/polgar',
        );
    });

    it('shows the progress form for the owner', () => {
        renderDialog(TaskDialogView.Progress);
        expect(screen.getByTestId('task-updater-save-button')).toBeInTheDocument();
    });

    it('lets the owner switch from details to logging', () => {
        renderDialog(TaskDialogView.Details);
        fireEvent.click(screen.getByTestId('task-dialog-progress-button'));
        expect(screen.getByTestId('task-updater-save-button')).toBeInTheDocument();
    });

    it('opens details instead of the progress form on another member’s profile', () => {
        mocks.owner = 'someone-else';
        renderDialog(TaskDialogView.Progress);

        expect(screen.getByText('Solve Polgar M2s')).toBeInTheDocument();
        expect(screen.queryByTestId('task-updater-save-button')).not.toBeInTheDocument();
    });

    it('hides logging actions in the details view on another member’s profile', () => {
        mocks.owner = 'someone-else';
        renderDialog(TaskDialogView.Details);

        expect(screen.queryByRole('link', { name: 'Study' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Log Training' })).not.toBeInTheDocument();
        expect(screen.queryByTestId('task-dialog-progress-button')).not.toBeInTheDocument();
        expect(screen.queryByTestId('task-updater-show-history-button')).not.toBeInTheDocument();
        expect(screen.queryByText('Start Timer')).not.toBeInTheDocument();
        expect(screen.queryByTestId('task-updater-save-button')).not.toBeInTheDocument();
    });

    it('closes read-only task details from the header', () => {
        mocks.owner = 'someone-else';
        const onClose = vi.fn();
        renderDialog(TaskDialogView.Details, onClose);

        expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Close' }));
        expect(onClose).toHaveBeenCalledOnce();
    });
});
