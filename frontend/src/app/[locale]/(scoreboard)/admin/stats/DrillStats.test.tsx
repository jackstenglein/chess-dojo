import { DojoDrillsStats } from '@jackstenglein/chess-dojo-common/src/dojoDrills/api';
import { createTheme, ThemeProvider } from '@mui/material';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DrillStats } from './DrillStats';

const api = vi.hoisted(() => ({ getDojoDrillsStats: vi.fn() }));
vi.mock('@/api/dojoDrillsApi', () => api);
vi.mock('@mui/x-charts', () => ({ BarChart: () => null, LineChart: () => null }));
vi.mock('@/components/navigation/Link', () => ({
    Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
        <a href={href}>{children}</a>
    ),
}));

const counts = { players: 2, puzzles: 8, solved: 6, skipped: 1, clean: 4, medianMs: 12_400 };
const none = { players: 0, puzzles: 0, solved: 0, skipped: 0, clean: 0, medianMs: 0 };
const drill = {
    ...counts,
    setsStarted: 3,
    setsFinished: 2,
    setsCleared: 1,
    analyzed: 5,
    listened: 4,
    levels: [1, 2, 3, 4, 5, 6].map((level) => ({ level, ...(level === 1 ? counts : none) })),
    cohorts: [],
};
const stats: DojoDrillsStats = {
    days: 30,
    generatedAt: '2026-12-25T12:00:00Z',
    players: 42,
    returning: 17,
    puzzles: 1234,
    minutes: 90,
    daily: [{ date: '2026-12-25', players: 2, puzzles: 8, minutes: 3 }],
    usage: [
        { drill: 'colors', players: 6, opened: 11, finished: 23, minutes: 47 },
        { drill: 'puzzles', players: 1, opened: 7, finished: 31, minutes: 19 },
    ],
    drills: [
        {
            drill: 'puzzles',
            ...drill,
            cohorts: [
                {
                    cohort: '1100-1200',
                    hard: true,
                    coords: true,
                    players: 2,
                    puzzles: 9,
                    clean: 63,
                    medianMs: 21_000,
                },
            ],
        },
    ],
    runs: [
        {
            run: 'colors',
            seconds: 60,
            coords: false,
            players: 3,
            runs: 9,
            cohorts: [{ cohort: '1000-1100', players: 3, runs: 9, average: 21.5 }],
        },
    ],
    hardest: [{ drill: 'puzzles', puzzleId: 'q3GfC', rating: 2919, tries: 4, failed: 3 }],
};

beforeEach(() => localStorage.clear());
afterEach(cleanup);

const rows = () => screen.getAllByTestId('admin-drills-row').map((r) => r.textContent);

it('shows the players and time, then one drill at a time', async () => {
    api.getDojoDrillsStats.mockResolvedValue({ data: stats });
    render(
        <ThemeProvider theme={createTheme()}>
            <DrillStats />
        </ThemeProvider>,
    );

    await waitFor(() => screen.getByText('17 came back another day'));
    expect(api.getDojoDrillsStats).toHaveBeenLastCalledWith(30);
    screen.getByText('1.5 h');

    // Every drill is listed, used or not, except Mate in One.
    const drills = screen.getAllByTestId('admin-drills-drill');
    expect(drills).toHaveLength(6);
    expect(drills[0].textContent).toBe('Square Color6 players47 min');
    expect(drills[1].textContent).toBe('Blindfold Puzzles1 player19 min');

    // The most used drill is open.
    expect(rows()).toEqual(['1000-110021.53 players']);

    fireEvent.click(drills[1]);
    const picked = within(screen.getByTestId('admin-drills-picked'));
    picked.getByText('12 s');
    picked.getByText('3 of 4 missed');
    expect(rows()).toEqual(['0–80075%8 puzzles']);
    fireEvent.click(picked.getByText('By cohort, hard, coordinates'));
    expect(rows()).toEqual(['1100-120063%9 puzzles']);

    fireEvent.click(drills[5]);
    screen.getByText('No results yet.');

    fireEvent.click(screen.getByText('7 days'));
    await waitFor(() => expect(api.getDojoDrillsStats).toHaveBeenLastCalledWith(7));
});

it('says so when the numbers cannot be loaded', async () => {
    api.getDojoDrillsStats.mockRejectedValue(new Error('down'));
    render(
        <ThemeProvider theme={createTheme()}>
            <DrillStats />
        </ThemeProvider>,
    );
    await waitFor(() => screen.getByText('Could not load the drills.'));
});
