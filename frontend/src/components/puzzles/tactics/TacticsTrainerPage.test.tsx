import type { BoardApi, onMoveFunc } from '@/board/Board';
import { Chess } from '@jackstenglein/chess';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TacticsTrainerPage } from './TacticsTrainerPage';
import { TacticsPuzzle } from './tacticsPuzzles';

interface Mocks {
    chess?: Chess;
    onMove?: onMoveFunc;
    props: { disableNavigation?: boolean };
    stacked: boolean;
}
const mocks = vi.hoisted((): Mocks => ({ props: {}, stacked: false }));

const board = { set: vi.fn() } as unknown as BoardApi;

// A real game with a fake board: the trainer's moves are what is tested, not the drawing of them.
vi.mock('@/board/pgn/PgnBoard', async () => {
    const { useEffect } = await import('react');
    const { Chess: RealChess } = await import('@jackstenglein/chess');
    interface Props {
        fen?: string;
        pgn?: string;
        onInitialize: (board: BoardApi, chess: Chess) => void;
        slotProps: { board: { onMove?: onMoveFunc } };
        underboardTabs: { element: React.ReactNode }[];
        disableNavigation?: boolean;
    }
    return {
        default: function FakeBoard(props: Props) {
            mocks.onMove = props.slotProps.board.onMove;
            mocks.props = props;
            useEffect(() => {
                const chess = new RealChess(props.pgn ? { pgn: props.pgn } : { fen: props.fen });
                mocks.chess = chess;
                props.onInitialize(board, chess);
                // eslint-disable-next-line react-hooks/exhaustive-deps
            }, []);
            return <div>{props.underboardTabs[0].element}</div>;
        },
    };
});
vi.mock('@/board/sounds/useBoardSound', () => ({ useBoardSound: () => ({ playSound: vi.fn() }) }));
vi.mock('@/components/puzzles/settings/puzzleSounds', () => ({
    DEFAULT_SOLVED_SOUND: 'none',
    playSolvedSound: vi.fn(),
    playWhoosh: vi.fn(),
}));
vi.mock('./ConfettiBurst', () => ({ ConfettiBurst: () => null }));
vi.mock('./TrainerSettingsDialog', () => ({ TrainerSettingsDialog: () => null }));
vi.mock('@mui/material', async (original) => ({
    ...(await original<object>()),
    useMediaQuery: () => mocks.stacked,
}));

const FEN = 'r1bqr1k1/p1R1bp1p/1p4p1/3pB2Q/3p4/3BP3/PP3PPP/5RK1 w - - 0 1';
const puzzle = (
    id: string,
    lines: string[][],
    more: Partial<TacticsPuzzle> = {},
): TacticsPuzzle => ({
    id,
    title: id,
    fen: FEN,
    userColor: 'white',
    description: '',
    lines,
    ...more,
});
const TWO_DEFENSES = [
    ['Bxg6', 'fxg6', 'Qh6'],
    ['Bxg6', 'hxg6', 'Qh8#'],
];

const chess = () => {
    if (!mocks.chess) throw new Error('The board has not started');
    return mocks.chess;
};
const lastMove = () => chess().currentMove()?.san;
const play = (orig: string, dest: string) =>
    act(() => {
        mocks.onMove?.(board, chess(), { orig, dest } as never);
    });
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
    vi.useFakeTimers();
    mocks.stacked = false;
    vi.stubGlobal(
        'Audio',
        class {
            play = () => Promise.resolve();
        },
    );
});
afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe('TacticsTrainerPage', () => {
    it('plays every defense and offers the next puzzle', async () => {
        render(
            <TacticsTrainerPage
                autoStart
                puzzles={[puzzle('a', TWO_DEFENSES), puzzle('b', TWO_DEFENSES)]}
            />,
        );
        play('d3', 'g6');
        await wait(700);
        expect(lastMove()).toBe('fxg6');
        play('h5', 'h6');
        await wait(3000);
        expect(lastMove()).toBe('hxg6');
        play('h5', 'h8');
        await wait(1500);
        expect(screen.getByText('Next puzzle')).toBeTruthy();
    });

    it('goes on if the board is moved back before the opponent replies', async () => {
        render(<TacticsTrainerPage autoStart puzzles={[puzzle('a', TWO_DEFENSES)]} />);
        play('d3', 'g6');
        act(() => {
            chess().seek(null);
        });
        await wait(700);
        expect(lastMove()).toBe('fxg6');
        play('h5', 'h6');
        expect(lastMove()).toBe('Qh6');
    });

    it('returns to the puzzle at no cost if a move is made from another position', async () => {
        const finished = vi.fn();
        render(
            <TacticsTrainerPage
                autoStart
                onPuzzleFinished={finished}
                puzzles={[puzzle('a', [TWO_DEFENSES[0]])]}
            />,
        );
        play('d3', 'g6');
        await wait(700);
        act(() => {
            chess().seek(null);
        });
        play('d3', 'g6');
        expect(lastMove()).toBe('fxg6');
        play('h5', 'h6');
        expect(JSON.stringify(finished.mock.calls[0][0])).not.toContain('"correct":false');
        expect(finished).toHaveBeenCalledTimes(1);
    });

    it('does not let the solver step through the moves while solving', async () => {
        render(<TacticsTrainerPage autoStart puzzles={[puzzle('a', [['Bxg6']])]} />);
        expect(mocks.props.disableNavigation).toBe(true);
        play('d3', 'g6');
        await wait(1500);
        expect(mocks.props.disableNavigation).toBe(false);
    });

    it('passes over a defense that is written twice', async () => {
        render(
            <TacticsTrainerPage
                autoStart
                puzzles={[puzzle('a', [TWO_DEFENSES[0], TWO_DEFENSES[0], TWO_DEFENSES[1]])]}
            />,
        );
        play('d3', 'g6');
        await wait(700);
        play('h5', 'h6');
        await wait(3000);
        expect(lastMove()).toBe('hxg6');
    });

    it('waits for puzzles that are on their way instead of ending the session', async () => {
        const a = puzzle('a', [['Bxg6']]);
        const view = render(<TacticsTrainerPage autoStart endless loadingMore puzzles={[a]} />);
        play('d3', 'g6');
        await wait(1500);
        expect(screen.getByText('Loading the next puzzle…')).toBeTruthy();
        view.rerender(
            <TacticsTrainerPage autoStart endless puzzles={[a, puzzle('b', TWO_DEFENSES)]} />,
        );
        fireEvent.click(screen.getByText('Next puzzle'));
        expect(screen.queryByText('Puzzle Solved!')).toBeNull();
    });

    it('ends the session if none arrive', async () => {
        const a = puzzle('a', [['Bxg6']]);
        const view = render(<TacticsTrainerPage autoStart endless loadingMore puzzles={[a]} />);
        play('d3', 'g6');
        await wait(1500);
        view.rerender(<TacticsTrainerPage autoStart endless puzzles={[a]} />);
        expect(screen.getByText('Session complete!')).toBeTruthy();
    });

    it('keeps the choice after an alternate move on screen on a phone', async () => {
        mocks.stacked = true;
        const alternates = [{ kind: 'alt' as const, ply: 0, line: ['Qh6'] }];
        render(
            <TacticsTrainerPage autoStart puzzles={[puzzle('a', TWO_DEFENSES, { alternates })]} />,
        );
        play('h5', 'h6');
        const bar = screen.getByTestId('trainer-bottom-bar');
        expect(bar.textContent).toContain('Show next move');
        fireEvent.click(screen.getByText('Try again'));
        play('d3', 'g6');
        await wait(700);
        expect(lastMove()).toBe('fxg6');
    });
});
