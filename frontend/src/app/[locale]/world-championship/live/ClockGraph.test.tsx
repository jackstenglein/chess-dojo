import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClockGraph } from './ClockGraph';
import { LiveMove } from './lichessFeed';

vi.mock('@/style/useLightMode', () => ({ useLightMode: () => false }));
vi.mock('react-charts', () => ({
    Chart: ({
        options,
    }: {
        options: { data: { label: string; data: { moveNumber: number; seconds: number }[] }[] };
    }) => (
        <pre data-testid='chart'>
            {JSON.stringify(
                options.data.map(({ label, data }) => ({
                    label,
                    data: data.map(({ moveNumber, seconds }) => [moveNumber, seconds]),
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
