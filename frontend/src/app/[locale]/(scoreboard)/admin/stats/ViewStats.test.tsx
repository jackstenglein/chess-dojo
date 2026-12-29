import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ViewStats } from './ViewStats';

const mocks = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('@/api/liveClassesApi', () => ({ getLiveClassViews: mocks.get }));
vi.mock('@mui/x-charts', () => ({ BarChart: () => null }));

const classes = [
    {
        type: 'LECTURE',
        id: '1',
        name: 'Calculation',
        recordings: [
            { date: '2026-01-24', title: 'HW 2', views: 10 },
            { date: '2026-01-18', title: 'HW 1', views: 20 },
            { date: '2026-01-10', title: 'Intro', views: 6 },
        ],
    },
    {
        type: 'LECTURE',
        id: '2',
        name: 'London',
        recordings: [{ date: '2026-02-01', title: 'London 1', views: 30 }],
    },
    {
        type: 'GAME_REVIEW',
        id: '3',
        name: 'Team Lasker',
        recordings: [{ date: '2026-12-10', views: 4 }],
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
        mocks.get.mockResolvedValue({ data: { classes, youtubeAvailable: true } });
    });
    afterEach(cleanup);

    it('totals the views of each class and compares them', async () => {
        render(<ViewStats />);
        const [workshops, reviews] = await screen.findAllByRole('table');
        expect(cells(workshops, 4)).toEqual([
            ['Calculation', '3', '36', '12'],
            ['London', '1', '30', '30'],
            ['All classes', '4', '66', '16.5'],
        ]);
        expect(cells(reviews, 4)[0]).toEqual(['Team Lasker', '1', '4', '4']);

        fireEvent.click(within(workshops).getByText('Views per recording'));
        expect(cells(workshops, 1)[0]).toEqual(['London']);
    });

    it('shows the recordings of a class by views and in order', async () => {
        render(<ViewStats />);
        fireEvent.click(await screen.findByText('Calculation'));
        const titles = () => cells(screen.getByRole('table'), 4).map((row) => row[2]);
        expect(titles()).toEqual(['HW 1', 'HW 2', 'Intro']);
        fireEvent.click(screen.getByText('In order'));
        expect(titles()).toEqual(['Intro', 'HW 1', 'HW 2']);
        fireEvent.click(screen.getByText('All classes'));
        expect(screen.getAllByRole('table')).toHaveLength(2);
    });

    it('warns when YouTube views are missing', async () => {
        const recordings = [{ date: '2026-01-10', title: 'Intro' }];
        mocks.get.mockResolvedValue({
            data: { classes: [{ ...classes[0], recordings }], youtubeAvailable: false },
        });
        render(<ViewStats />);
        await screen.findByText(/YouTube did not return/);
        expect(cells(screen.getAllByRole('table')[0], 4)[0]).toEqual([
            'Calculation',
            '1',
            '–',
            '–',
        ]);
    });
});
