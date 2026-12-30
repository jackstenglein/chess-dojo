import { DojoDrillsStats } from '@jackstenglein/chess-dojo-common/src/dojoDrills/api';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { DojoDrillsUsage } from './DojoDrillsUsage';

const api = vi.hoisted(() => ({ getDojoDrillsStats: vi.fn() }));
vi.mock('@/api/dojoDrillsApi', () => api);
vi.mock('@/loading/LoadingPage', () => ({ default: () => <div>loading</div> }));
vi.mock('@/components/navigation/Link', () => ({
    Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
        <a href={href}>{children}</a>
    ),
}));

afterEach(cleanup);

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
    daily: [
        { date: '2026-12-24', players: 1, puzzles: 0, minutes: 0 },
        { date: '2026-12-25', players: 2, puzzles: 8, minutes: 3 },
    ],
    usage: [
        { drill: 'vision', players: 6, opened: 11, finished: 23, minutes: 47 },
        { drill: 'frozen', players: 5, opened: 7, finished: 31, minutes: 19 },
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
        { drill: 'resource', ...drill },
        { drill: 'frozen', ...drill },
        { drill: 'games', ...drill },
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
        {
            run: 'mates',
            seconds: 180,
            coords: true,
            players: 2,
            runs: 5,
            cohorts: [{ cohort: '1000-1100', players: 2, runs: 5, average: 7.4 }],
        },
    ],
    hardest: [{ drill: 'resource', puzzleId: 'q3GfC', rating: 2919, tries: 4, failed: 3 }],
};

it('shows the usage and loads another range', async () => {
    api.getDojoDrillsStats.mockResolvedValue({ data: stats });
    render(<DojoDrillsUsage />);

    await waitFor(() => expect(screen.getByText('1,234')).toBeTruthy());
    expect(api.getDojoDrillsStats).toHaveBeenLastCalledWith(30);
    expect(screen.getByText('42')).toBeTruthy();
    expect(screen.getByText('1.5')).toBeTruthy();
    expect(screen.getAllByTestId('day')).toHaveLength(2);
    expect(screen.getAllByText('75%').length).toBeGreaterThan(0);
    expect(screen.getAllByText('12s').length).toBeGreaterThan(0);
    expect(screen.getByText('Square Color, 1 minute')).toBeTruthy();
    expect(screen.getByText('21.5')).toBeTruthy();
    expect(screen.getByText('Hard, coordinates')).toBeTruthy();
    expect(screen.getByText('63%')).toBeTruthy();
    expect(screen.getAllByTestId('usage').map((r) => r.textContent)).toEqual([
        'Piece Vision6112347',
        'Stepping Stone573119',
    ]);
    expect(screen.getAllByText('Level 6')).toHaveLength(2);
    expect(screen.getByText('Deep Visualization')).toBeTruthy();
    expect(screen.getByText('Mate in One, 3 minutes, with coordinates')).toBeTruthy();
    expect(screen.getByText('3 of 4')).toBeTruthy();

    fireEvent.click(screen.getByText('7 days'));
    await waitFor(() => expect(api.getDojoDrillsStats).toHaveBeenLastCalledWith(7));
});
