import { Chess } from '@jackstenglein/chess';
import { cleanup, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import messages from '~/messages/en.json';
import ClockUsage, {
    Datum,
    getClosestMove,
    getPaceZoneBounds,
    getRemainingSeries,
    IDEAL_PACE_RATING_THRESHOLD,
    PlayerPaceSummaryCard,
    TimeRatingCard,
} from './ClockUsage';

const mocks = vi.hoisted(() => ({ chess: undefined as Chess | undefined }));

vi.mock('@/board/pgn/PgnBoard', () => ({
    useChess: () => ({ chess: mocks.chess }),
}));
vi.mock('@/auth/Auth', () => ({
    useAuth: () => ({ user: { dojoCohort: '2300-2400' } }),
}));
vi.mock('@/components/navigation/Link', () => ({
    Link: ({ href, children }: { href?: string; children?: ReactNode }) => (
        <a href={href}>{children}</a>
    ),
}));
vi.mock('@/board/Board', () => ({ useReconcile: () => vi.fn() }));
vi.mock('@/style/useLightMode', () => ({ useLightMode: () => false }));
vi.mock('./ClockEditor', () => ({ default: () => null }));
vi.mock('../tags/TimeControlEditor', () => ({ TimeControlEditor: () => null }));
vi.mock('@mui/x-charts', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@mui/x-charts')>()),
    LineChart: ({
        xAxis,
        series,
    }: {
        xAxis: { data: number[] }[];
        series: { label: string; data: (number | null)[] }[];
    }) => (
        <pre data-testid='clock-chart'>
            {JSON.stringify(
                series.map(({ label, data }) => ({
                    label,
                    data: xAxis[0].data
                        .map((moveNumber, i) => ({ moveNumber, seconds: data[i] }))
                        .filter(({ seconds }) => seconds !== null),
                })),
            )}
        </pre>
    ),
    BarChart: ({
        layout,
        series,
    }: {
        layout?: string;
        series: { label?: string; data?: (number | null)[] }[];
    }) => (
        <pre data-testid={layout === 'horizontal' ? 'total-time-chart' : 'move-time-chart'}>
            {JSON.stringify(series.map(({ label, data }) => ({ label, data })))}
        </pre>
    ),
}));

function renderClock(timeControl: string, moveCount = 95) {
    const moves = Array.from(
        { length: moveCount },
        (_, index) => `${index + 1}. ${index % 2 === 0 ? 'Nf3 Nf6' : 'Ng1 Ng8'}`,
    ).join(' ');
    mocks.chess = new Chess({ pgn: `[TimeControl "${timeControl}"]\n\n${moves} *` });
    render(
        <NextIntlClientProvider
            locale='en'
            messages={{
                analysisBoard: { underboard: { clock: messages.analysisBoard.underboard.clock } },
            }}
        >
            <ClockUsage />
        </NextIntlClientProvider>,
    );

    const series = JSON.parse(screen.getAllByTestId('clock-chart')[0].textContent ?? '[]') as {
        label: string;
        data: { moveNumber: number; seconds: number }[];
    }[];
    const ideal = series.find((item) => item.label === 'Ideal');
    expect(ideal).toBeDefined();
    return ideal?.data ?? [];
}

describe('ClockUsage ideal line', () => {
    afterEach(cleanup);

    it('draws a declining second-stage curve through move 90', () => {
        const ideal = renderClock('40/5400+30:1800+30');
        expect(ideal[0]).toEqual({ moveNumber: 0, seconds: 5400 });
        expect(ideal.find((datum) => datum.moveNumber === 5)).toEqual({
            moveNumber: 5,
            seconds: 5400,
        });
        expect(ideal.find((datum) => datum.moveNumber === 40)).toEqual({
            moveNumber: 40,
            seconds: 2181,
        });
        expect(ideal.find((datum) => datum.moveNumber === 65)).toEqual({
            moveNumber: 65,
            seconds: 635,
        });
        expect(ideal.at(-1)).toEqual({ moveNumber: 90, seconds: 120 });
        expect(ideal).toHaveLength(91);
    });

    it('preserves the single-control cutoff at move 50', () => {
        const ideal = renderClock('5400+30');
        expect(ideal.at(-1)).toEqual({ moveNumber: 50, seconds: 120 });
        expect(ideal).toHaveLength(51);
    });

    it('only draws the second stage up to the moves actually played', () => {
        const ideal = renderClock('40/5400+30:1800+30', 41);
        expect(ideal.at(-1)?.moveNumber).toBe(41);
        expect(ideal).toHaveLength(42);
    });

    it('anchors the ideal line to the first move where either player spends 90 seconds', () => {
        const moves = Array.from({ length: 20 }, (_, index) => {
            const moveNumber = index + 1;
            const [whiteMove, blackMove] = index % 2 === 0 ? ['Nf3', 'Nf6'] : ['Ng1', 'Ng8'];
            const whiteClk = moveNumber < 10 ? '1:30:00' : '1:28:00';
            return `${moveNumber}. ${whiteMove} {[%clk ${whiteClk}]} ${blackMove} {[%clk 1:30:00]}`;
        }).join(' ');
        mocks.chess = new Chess({ pgn: `[TimeControl "5400"]\n\n${moves} *` });
        render(
            <NextIntlClientProvider
                locale='en'
                messages={{
                    analysisBoard: {
                        underboard: { clock: messages.analysisBoard.underboard.clock },
                    },
                }}
            >
                <ClockUsage />
            </NextIntlClientProvider>,
        );

        const series = JSON.parse(screen.getAllByTestId('clock-chart')[0].textContent ?? '[]') as {
            label: string;
            data: { moveNumber: number; seconds: number }[];
        }[];
        const ideal = series.find((item) => item.label === 'Ideal')?.data ?? [];
        expect(ideal[0]).toEqual({ moveNumber: 0, seconds: 5400 });
        expect(ideal[9]).toEqual({ moveNumber: 9, seconds: 5400 });
        expect(ideal[10]).toEqual({ moveNumber: 10, seconds: 5400 });
        expect(ideal[11].seconds).toBeLessThan(5400);
        expect(ideal).toHaveLength(21);
    });

    it('does not render overlay evaluation or ideal pace zone toggles', () => {
        renderClock('5400+30', 20);
        expect(screen.queryByText(/overlay evaluation/i)).toBeNull();
        expect(screen.queryByText(/ideal pace zone/i)).toBeNull();
        expect(screen.queryByRole('switch')).toBeNull();
    });

    it('links to the user cohort time management leaderboard', () => {
        renderClock('5400+30', 20);
        const link = screen.getByRole('link', { name: /leaderboard/i });
        expect(link).toHaveAttribute('href', '/scoreboard/time-management/2300-2400');
    });
});

describe('getPaceZoneBounds', () => {
    it('computes symmetric margin-of-error bounds clamped at zero', () => {
        expect(getPaceZoneBounds(3600, 3600)).toEqual({ upper: 3960, lower: 3240 });
        expect(getPaceZoneBounds(60, 3600)).toEqual({ upper: 137, lower: 0 });
    });
});

describe('ClockUsage click-to-move', () => {
    const [e4, e5, nf3, nc6, bb5, a6] = new Chess({
        pgn: '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6',
    }).history();

    const moveNumbers = [0, 1, 2, 3];

    const whiteClock: Datum[] = [
        { moveNumber: 0, seconds: 300, move: null },
        { moveNumber: 1, seconds: 280, move: e4 },
        { moveNumber: 2, seconds: 240, move: nf3 },
        { moveNumber: 3, seconds: 200, move: bb5 },
    ];
    const blackClock: Datum[] = [
        { moveNumber: 0, seconds: 300, move: null },
        { moveNumber: 1, seconds: 290, move: e5 },
        { moveNumber: 2, seconds: 280, move: nc6 },
        { moveNumber: 3, seconds: 270, move: a6 },
    ];
    const idealClock: Datum[] = [
        { moveNumber: 2, seconds: 250, move: nf3 },
        { moveNumber: 3, seconds: 220, move: bb5 },
    ];

    const ideal = getRemainingSeries('ideal', 'Ideal', 'green', idealClock, moveNumbers);
    const series = [
        getRemainingSeries('white', 'White', 'white', whiteClock, moveNumbers),
        getRemainingSeries('black', 'Black', 'black', blackClock, moveNumbers),
        ideal,
    ];

    // The x axis goes from move 0 at x = 50 to move 4 at x = 450. The clock axis goes from 0 s
    // at y = 210 to 300 s at y = 10.
    const drawingArea = { left: 50, top: 10, width: 400, height: 200 };
    const xOf = (moveNumber: number) => 50 + 100 * moveNumber;
    const clockY = (seconds: number) => 210 - (seconds * 2) / 3;

    function click(x: number, y: number) {
        return getClosestMove(
            series,
            { x, y },
            drawingArea,
            (px) => (px - 50) / 100,
            (_yAxisId, value) => clockY(value),
        )?.move;
    }

    describe('getRemainingSeries', () => {
        it('aligns the data to the move numbers', () => {
            expect(ideal).toMatchObject({ yAxisId: 'clock', values: [null, null, 250, 220] });
            expect(ideal.moves).toEqual([null, null, nf3, bb5]);
        });
    });

    describe('getClosestMove', () => {
        it('returns the move of the closest line', () => {
            expect(click(xOf(2), clockY(240) + 2)).toBe(nf3);
            expect(click(xOf(2), clockY(280) - 1)).toBe(nc6);
        });

        it('rounds the click to the nearest move', () => {
            expect(click(xOf(2) + 40, clockY(240))).toBe(nf3);
            expect(click(xOf(2) + 60, clockY(200))).toBe(bb5);
        });

        it('skips series without a point at the clicked move', () => {
            // The ideal line has no point at move 1, so a click near White picks White's move.
            expect(click(xOf(1), clockY(280) - 2)).toBe(e4);
        });

        it('returns null for the starting position', () => {
            expect(click(xOf(0), clockY(300) + 2)).toBeNull();
        });

        it('ignores clicks outside the drawing area or past the last move', () => {
            expect(click(xOf(0) - 10, 100)).toBeUndefined();
            expect(click(xOf(2), clockY(0) + 5)).toBeUndefined();
            expect(click(xOf(4), 100)).toBeUndefined();
        });
    });
});

describe('PlayerPaceSummaryCard and TimeRatingCard ideal threshold', () => {
    afterEach(cleanup);

    it('labels ratings at or above 2500 as Ideal with a bullseye icon', () => {
        render(
            <PlayerPaceSummaryCard
                title='White (2375)'
                accentColor='#f8fafc'
                idealColor='#4ade80'
                rating={IDEAL_PACE_RATING_THRESHOLD}
                area={-120}
                remainingSeconds={180}
                movedFasterTooltip='Too fast'
                movedSlowerTooltip='Too slow'
            />,
        );

        expect(screen.getByText('2500')).toBeInTheDocument();
        expect(screen.getByText('Ideal · 3m left')).toBeInTheDocument();
        expect(screen.getByTestId('BullseyeIcon')).toBeInTheDocument();
    });

    it('labels ratings above 2500 with positive area as Ideal', () => {
        render(
            <PlayerPaceSummaryCard
                title='White (2139)'
                accentColor='#f8fafc'
                idealColor='#4ade80'
                rating={2505}
                area={300}
                remainingSeconds={840}
                movedFasterTooltip='Too fast'
                movedSlowerTooltip='Too slow'
            />,
        );

        expect(screen.getByText('Ideal · 14m left')).toBeInTheDocument();
        expect(screen.getByTestId('BullseyeIcon')).toBeInTheDocument();
    });

    it('keeps Too Slow and Too Fast labels below 2500', () => {
        const { rerender } = render(
            <PlayerPaceSummaryCard
                title='Black (1555)'
                accentColor='#38bdf8'
                rating={2499}
                area={-100}
                remainingSeconds={180}
                movedFasterTooltip='Too fast'
                movedSlowerTooltip='Too slow'
            />,
        );

        expect(screen.getByText('Too Slow · 3m left')).toBeInTheDocument();
        expect(screen.queryByTestId('BullseyeIcon')).toBeNull();

        rerender(
            <PlayerPaceSummaryCard
                title='Black (1703)'
                accentColor='#38bdf8'
                rating={2499}
                area={100}
                remainingSeconds={2640}
                movedFasterTooltip='Too fast'
                movedSlowerTooltip='Too slow'
            />,
        );

        expect(screen.getByText('Too Fast · 44m left')).toBeInTheDocument();
        expect(screen.queryByTestId('BullseyeIcon')).toBeNull();
    });

    it('shows the bullseye icon in TimeRatingCard when rating is 2500 or above', () => {
        const { rerender } = render(
            <TimeRatingCard
                backgroundColor='#121212'
                title='Black'
                titleColor='#ffffff'
                rating={2500}
                ratingColor='#ffffff'
                area={-50}
                movedFasterTooltip='Too fast'
                movedSlowerTooltip='Too slow'
            />,
        );

        expect(screen.getByTestId('BullseyeIcon')).toBeInTheDocument();

        rerender(
            <TimeRatingCard
                backgroundColor='#121212'
                title='Black'
                titleColor='#ffffff'
                rating={2499}
                ratingColor='#ffffff'
                area={-50}
                movedFasterTooltip='Too fast'
                movedSlowerTooltip='Too slow'
            />,
        );

        expect(screen.queryByTestId('BullseyeIcon')).toBeNull();
    });
});

describe('ClockUsage missing clock annotations', () => {
    afterEach(cleanup);

    function renderPgn(pgn: string) {
        mocks.chess = new Chess({ pgn });
        render(
            <NextIntlClientProvider
                locale='en'
                messages={{
                    analysisBoard: {
                        underboard: { clock: messages.analysisBoard.underboard.clock },
                    },
                }}
            >
                <ClockUsage />
            </NextIntlClientProvider>,
        );

        const moveTime = JSON.parse(screen.getByTestId('move-time-chart').textContent ?? '[]') as {
            label: string;
            data: number[];
        }[];
        const totalTime = JSON.parse(
            screen.getByTestId('total-time-chart').textContent ?? '[]',
        ) as {
            label: string;
            data: number[];
        }[];
        return { moveTime, totalTime };
    }

    it('does not add phantom increment bars or total time for trailing missing clk tags', () => {
        const { moveTime, totalTime } = renderPgn(
            '[TimeControl "3600+30"]\n\n1. d4 {[%clk 0:59:30]} d5 {[%clk 0:59:00]} 2. c4 {[%clk 0:58:00]} e6 {[%clk 0:57:30]} 3. Nc3 Nf6 4. Nf3 Be7 *',
        );

        expect(moveTime.find((s) => s.label === 'White')?.data).toEqual([60, 120, 0, 0]);
        expect(moveTime.find((s) => s.label === 'Black')?.data).toEqual([-90, -120, 0, 0]);
        expect(totalTime[0]?.data).toEqual([180, 210]);
    });

    it('defers increment across a mid-game missing clk tag until the next recorded clock', () => {
        const { moveTime, totalTime } = renderPgn(
            '[TimeControl "3600+30"]\n\n1. d4 {[%clk 0:59:00]} d5 {[%clk 0:59:00]} 2. c4 {[%clk 0:58:00]} e6 3. Nc3 {[%clk 0:57:00]} Nf6 {[%clk 0:57:00]} *',
        );

        expect(moveTime.find((s) => s.label === 'White')?.data).toEqual([90, 90, 90]);
        expect(moveTime.find((s) => s.label === 'Black')?.data).toEqual([-90, 0, -180]);
        expect(totalTime[0]?.data).toEqual([270, 270]);
    });

    it('reports zero move time and total time when no moves have clk annotations', () => {
        const { moveTime, totalTime } = renderPgn(
            '[TimeControl "3600+30"]\n\n1. e4 e5 2. Nf3 Nc6 *',
        );

        expect(moveTime.find((s) => s.label === 'White')?.data).toEqual([0, 0]);
        expect(moveTime.find((s) => s.label === 'Black')?.data).toEqual([0, 0]);
        expect(totalTime[0]?.data).toEqual([0, 0]);
    });
});
