import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ViewStats } from './ViewStats';

const mocks = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('@/api/liveClassesApi', () => ({ getLiveClassViews: mocks.get }));
vi.mock('@mui/x-charts', () => ({ BarChart: () => null, LineChart: () => null }));

const opens = (viewers = 0, ...months: [string, number, number][]) => ({
    viewers,
    months: months.map(([month, views, unique]) => ({ month, views, viewers: unique })),
});
const totals = {
    all: opens(3, ['2026-10', 4, 2], ['2026-12', 9, 3]),
    byType: { LECTURE: opens(3), GAME_REVIEW: opens(1) },
};

const classes = [
    {
        type: 'LECTURE',
        id: '1',
        name: 'Calculation',
        ...opens(2, ['2026-10', 4, 2], ['2026-12', 1, 1]),
        recordings: [
            { date: '2026-01-24', title: 'HW 2', views: 10, viewers: 1 },
            { date: '2026-01-18', title: 'HW 1', views: 20, viewers: 1 },
            { date: '2026-01-10', title: 'Intro', views: 6, viewers: 1 },
        ],
    },
    {
        type: 'LECTURE',
        id: '2',
        name: 'London',
        ...opens(2, ['2026-12', 8, 2]),
        recordings: [{ date: '2026-02-01', title: 'London 1', views: 30, viewers: 1 }],
    },
    {
        type: 'GAME_REVIEW',
        id: '3',
        name: 'Team Lasker',
        ...opens(),
        recordings: [{ date: '2026-12-10', views: 4, viewers: 1 }],
    },
];

/** Returns the text of the first cells of every body row in the given table. */
const cells = (table: HTMLElement, count: number) =>
    within(table)
        .getAllByRole('row')
        .slice(1)
        .map((row) =>
            within(row)
                .getAllByRole('cell')
                .slice(0, count)
                .map((cell) => cell.textContent),
        );

describe('ViewStats', () => {
    beforeEach(() => {
        localStorage.clear();
        mocks.get.mockResolvedValue({ data: { classes, youtubeAvailable: true, ...totals } });
    });
    afterEach(cleanup);

    it('totals the views of each class and compares them', async () => {
        render(<ViewStats />);
        const [, workshops, reviews] = await screen.findAllByRole('table');
        expect(cells(workshops, 5)).toEqual([
            ['Calculation', '3', '36', '12', '2'],
            ['London', '1', '30', '30', '2'],
            ['All classes', '4', '66', '16.5', '3'],
        ]);
        expect(cells(reviews, 4)[0]).toEqual(['Team Lasker', '1', '4', '4']);

        fireEvent.click(within(workshops).getByText('Views per recording'));
        expect(cells(workshops, 1)[0]).toEqual(['London']);
    });

    it('shows the recordings of a class by views and in order', async () => {
        render(<ViewStats />);
        fireEvent.click(await screen.findByRole('button', { name: 'Calculation' }));
        const titles = () => cells(screen.getByRole('table'), 4).map((row) => row[2]);
        expect(titles()).toEqual(['HW 1', 'HW 2', 'Intro']);
        fireEvent.click(screen.getByText('In order'));
        expect(titles()).toEqual(['Intro', 'HW 1', 'HW 2']);
        fireEvent.click(screen.getByRole('button', { name: 'All classes' }));
        expect(screen.getAllByRole('table')).toHaveLength(3);
    });

    it('shows the views and unique viewers of each class by month', async () => {
        render(<ViewStats />);
        const table = await screen.findByTestId('admin-class-months');
        expect(cells(table, 4)).toEqual([
            ['London', '8', '0', '0'],
            ['Calculation', '1', '0', '4'],
            ['Team Lasker', '0', '0', '0'],
            ['All classes', '9', '0', '4'],
        ]);
        fireEvent.click(screen.getByRole('button', { name: 'Unique viewers', pressed: false }));
        expect(cells(table, 4)[3]).toEqual(['All classes', '3', '0', '2']);
    });

    it('says so before anything was counted', async () => {
        mocks.get.mockResolvedValue({
            data: { classes, youtubeAvailable: true, ...totals, all: opens() },
        });
        render(<ViewStats />);
        await screen.findByText(/Nothing has been opened yet/);
        expect(screen.queryByTestId('admin-class-months')).toBeNull();
    });

    it('warns when YouTube views are missing', async () => {
        const recordings = [{ date: '2026-01-10', title: 'Intro', viewers: 0 }];
        mocks.get.mockResolvedValue({
            data: { classes: [{ ...classes[0], recordings }], youtubeAvailable: false, ...totals },
        });
        render(<ViewStats />);
        await screen.findByText(/YouTube did not return/);
        expect(cells(screen.getAllByRole('table')[1], 4)[0]).toEqual([
            'Calculation',
            '1',
            '–',
            '–',
        ]);
    });
});
