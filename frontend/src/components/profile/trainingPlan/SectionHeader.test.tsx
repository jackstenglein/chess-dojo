import { User } from '@/database/user';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import messages from '../../../../messages/en.json';
import { getBarColor, getProgressColor, MULTICOLOR_DONE } from './barColor';
import { SectionHeader } from './SectionHeader';
import { TrainingPlanContext } from './TrainingPlanTab';
import { UseWeeklyTrainingPlanResponse } from './useTrainingPlan';
import { getWeeklyGoalMinutes } from './workGoal';

vi.mock('@/api/Api', () => ({ useApi: vi.fn(() => ({})) }));

function renderHeader({
    isCurrentUser = true,
    expanded = true,
    goal = 60,
    worked = 30,
    onToggle = vi.fn(),
}: {
    isCurrentUser?: boolean;
    expanded?: boolean;
    goal?: number;
    worked?: number;
    onToggle?: () => void;
} = {}) {
    const context = {
        user: { username: 'me', weekStart: 0 } as unknown as User,
        isCurrentUser,
    } as unknown as UseWeeklyTrainingPlanResponse;
    render(
        <NextIntlClientProvider locale='en' messages={messages}>
            <TrainingPlanContext value={context}>
                <SectionHeader
                    title='Today'
                    expanded={expanded}
                    onToggle={onToggle}
                    goal={goal}
                    worked={worked}
                    testId='today'
                />
            </TrainingPlanContext>
        </NextIntlClientProvider>,
    );
    return { onToggle };
}

describe('getWeeklyGoalMinutes', () => {
    it('adds up every day of the work goal', () => {
        expect(getWeeklyGoalMinutes({ minutesPerDay: [0, 60, 60, 60, 60, 60, 120] })).toBe(420);
    });

    it('uses the default of an hour a day', () => {
        expect(getWeeklyGoalMinutes(undefined)).toBe(420);
    });
});

describe('getProgressColor', () => {
    it('goes from orange through yellow to bright green', () => {
        expect(getProgressColor(0)).toBe('rgb(247, 148, 31)');
        expect(getProgressColor(25)).toBe('rgb(246, 180, 47)');
        expect(getProgressColor(50)).toBe('rgb(245, 211, 63)');
        expect(getProgressColor(100)).toBe('rgb(67, 201, 94)');
    });

    it('uses a single color when one is picked', () => {
        expect(getBarColor(10, 'purple')).toBe('#9575cd');
        expect(getBarColor(100, 'purple')).toBe('#9575cd');
        expect(getBarColor(50, 'multicolor')).toBe(getProgressColor(50));
    });

    it('is white, or black on the light theme, until the goal is met for black and white', () => {
        expect(getBarColor(40, 'mono')).toBe('#ffffff');
        expect(getBarColor(40, 'mono', true)).toBe('#000000');
        expect(getBarColor(100, 'mono')).toBe(MULTICOLOR_DONE);
    });

    it('clamps out-of-range percents', () => {
        expect(getProgressColor(-10)).toBe('rgb(247, 148, 31)');
        expect(getProgressColor(150)).toBe('rgb(67, 201, 94)');
    });
});

describe('SectionHeader', () => {
    afterEach(cleanup);

    it('shows the title and the time against the goal', () => {
        renderHeader({ goal: 90, worked: 15 });
        expect(screen.getByTestId('today-title').textContent).toBe('Today');
        // The time is written on the bar.
        expect(screen.getAllByText('15m / 1h 30m').length).toBeGreaterThan(0);
        expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '17');
        expect(screen.getByTestId('today-goal')).toHaveAttribute(
            'aria-label',
            'Set Weekly Goal: 15m / 1h 30m',
        );
    });

    it('toggles the section when the chevron is clicked', () => {
        const { onToggle } = renderHeader();
        fireEvent.click(screen.getByTestId('today-toggle'));
        expect(onToggle).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId('today-toggle')).toHaveAttribute('aria-expanded', 'true');
    });

    it('opens the weekly goal editor when the bar is clicked', () => {
        renderHeader();
        fireEvent.click(screen.getByTestId('today-goal'));
        expect(screen.getByLabelText('Start Week On')).toBeInTheDocument();
    });

    it('does not let others edit the goal', () => {
        renderHeader({ isCurrentUser: false });
        expect(screen.queryByTestId('today-goal')).toBeNull();
        expect(screen.getAllByText('30m / 1h').length).toBeGreaterThan(0);
    });

    it('shows a check once the goal is met', () => {
        renderHeader({ goal: 60, worked: 75 });
        expect(screen.getByTestId('goal-met')).toBeInTheDocument();
    });

    it('shows a hidden section as collapsed', () => {
        renderHeader({ expanded: false });
        expect(screen.getByTestId('today-toggle')).toHaveAttribute('aria-expanded', 'false');
    });
});
