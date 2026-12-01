import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClockGraph, getClosestPly } from './ClockGraph';
import { LiveMove } from './lichessFeed';

vi.mock('@/style/useLightMode', () => ({ useLightMode: () => false }));
vi.mock('@mui/x-charts', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@mui/x-charts')>()),
    LineChart: ({
        xAxis,
        series,
    }: {
        xAxis: { data: number[] }[];
        series: { label: string; data: (number | null)[] }[];
    }) => (
        <pre data-testid='chart'>
            {JSON.stringify(
                series.map(({ label, data }) => ({
                    label,
                    data: xAxis[0].data.flatMap((moveNumber, i) =>
                        data[i] === null || data[i] === undefined ? [] : [[moveNumber, data[i]]],
                    ),
                })),
            )}
        </pre>
    ),
}));

const moves: LiveMove[] = [
    { ply: 1, san: 'e4', uci: 'e2e4', from: 'e2', to: 'e4', fen: '', clock: 7190 },
    { ply: 2, san: 'e5', uci: 'e7e5', from: 'e7', to: 'e5', fen: '', clock: 7180 },
    { ply: 3, san: 'Nf3', uci: 'g1f3', from: 'g1', to: 'f3', fen: '', clock: 7100 },
];

function series(label: string) {
    const all = JSON.parse(screen.getByTestId('chart').textContent ?? '[]') as {
        label: string;
        data: [number, number][];
    }[];
    return all.find((s) => s.label === label)?.data;
}

describe('ClockGraph', () => {
    afterEach(cleanup);

    it("shows each player's clock after their moves", () => {
        render(
            <ClockGraph
                moves={moves}
                whiteName='Gukesh D'
                blackName='Sindarov, Javokhir'
                ply={3}
                onSelectPly={vi.fn()}
            />,
        );
        expect(series('Gukesh')).toEqual([
            [0, 7200],
            [1, 7190],
            [2, 7100],
        ]);
        expect(series('Sindarov')).toEqual([
            [0, 7200],
            [1, 7180],
        ]);
    });

    it("runs the side to move's line on to their ticking clock during the game", () => {
        render(
            <ClockGraph
                moves={moves}
                whiteName='Gukesh D'
                blackName='Sindarov, Javokhir'
                ply={3}
                onSelectPly={vi.fn()}
                thinking={{ color: 'black', seconds: 7000 }}
            />,
        );
        expect(series('Sindarov')?.at(-1)).toEqual([2, 7000]);
        expect(series('Gukesh')?.at(-1)).toEqual([2, 7100]);
    });

    it('shows nothing before Lichess has sent a clock', () => {
        render(
            <ClockGraph
                moves={moves.map((m) => ({ ...m, clock: undefined }))}
                ply={3}
                onSelectPly={vi.fn()}
            />,
        );
        expect(screen.queryByTestId('clock-graph')).toBeNull();
    });
});

describe('getClosestPly', () => {
    // Move 0 is at x = 40 and move 2 at x = 240. 7200s is at y = 20 and 0s at y = 180.
    const drawingArea = { left: 40, top: 20, width: 200, height: 160 };
    const series = [
        {
            id: 'white',
            label: 'Gukesh',
            color: 'white',
            values: [7200, 7190, 7100],
            plies: [0, 1, 3],
        },
        {
            id: 'black',
            label: 'Sindarov',
            color: 'black',
            values: [7200, 7180, null],
            plies: [0, 2, null],
        },
    ];

    function click(x: number, y: number) {
        return getClosestPly(
            series,
            { x, y },
            drawingArea,
            (px) => (px - 40) / 100,
            (seconds) => 180 - (seconds / 7200) * 160,
        );
    }

    it('returns the ply of the closest line', () => {
        expect(click(240, 180 - (7100 / 7200) * 160)).toBe(3);
        expect(click(140, 180 - (7180 / 7200) * 160)).toBe(2);
    });

    it('rounds the click to the nearest move and ignores clicks outside the chart', () => {
        expect(click(200, 180 - (7100 / 7200) * 160)).toBe(3);
        expect(click(160, 180 - (7180 / 7200) * 160)).toBe(2);
        expect(click(10, 100)).toBeUndefined();
        expect(click(250, 100)).toBeUndefined();
    });
});
