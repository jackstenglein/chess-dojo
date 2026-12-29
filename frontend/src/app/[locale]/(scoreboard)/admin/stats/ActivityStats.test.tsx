import {
    AdminUsagePeriodRow,
    GetAdminStatsResponse,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import { createTheme, ThemeProvider } from '@mui/material';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, it, vi } from 'vitest';
import { ActivityStats } from './ActivityStats';

const usage = (completed: number, updates: number) => [
    { key: '2026-11', all: { members: 5, minutes: 60, completed, updates, points: 0 } },
];

vi.mock('./useAdminUsage', () => ({
    useAdminUsage: ({ only, tier }: { only?: string; tier?: string }) => ({
        data: only
            ? {}
            : {
                  builtAt: '2026-12-05T00:20:00Z',
                  periods: (tier
                      ? usage(4, 70)
                      : usage(10, 100)) as unknown as AdminUsagePeriodRow[],
              },
    }),
}));
vi.mock('@mui/x-charts', () => ({ BarChart: () => null, LineChart: () => null }));

const stats = {
    generatedAt: '2026-12-05T00:20:00Z',
    totals: { accounts: 100, paying: 20 },
    days: [],
    weeks: [],
    months: [],
    years: [],
} as unknown as GetAdminStatsResponse;

describe('ActivityStats', () => {
    beforeEach(() => {
        localStorage.clear();
        localStorage.setItem('adminStats.trends.rangeIndex', '4');
    });
    afterEach(cleanup);

    it('switches one chart between free and paid members, or all of them', () => {
        render(
            <ThemeProvider theme={createTheme()}>
                <ActivityStats stats={stats} />
            </ThemeProvider>,
        );
        const completed = within(screen.getByTestId('admin-activity-completed'));
        const updates = within(screen.getByTestId('admin-activity-updates'));
        completed.getByText('10');
        updates.getByText('100');

        fireEvent.click(completed.getByText('Paid', { selector: 'button' }));
        completed.getByText('4');
        updates.getByText('100');

        const page = within(screen.getByTestId('admin-trend-who'));
        fireEvent.click(page.getByText('Free'));
        completed.getByText('6');
        updates.getByText('30');
    });
});
