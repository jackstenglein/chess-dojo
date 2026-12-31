import type { BoardApi, onInitializeFunc, onMoveFunc, PrimitiveMove } from '@/board/Board';
import { renderWithIntl } from '@/i18n/intl.test';
import { Chess } from '@jackstenglein/chess';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { ReactNode, useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Side } from './courseEditor';
import { LessonBoard } from './LessonBoard';
import { LessonCard } from './LessonCard';

const mocks = vi.hoisted(() => ({
    set: vi.fn(),
    play: (_orig: string, _dest: string): void => {
        throw new Error('The board did not mount');
    },
}));

vi.mock('@/api/axiosService', () => ({ axiosService: { post: vi.fn() } }));
vi.mock('@/auth/Auth', () => ({ useAuth: () => ({ user: { username: 'student' } }) }));
vi.mock('@/board/pgn/PgnBoard', async () => {
    const { createContext } = await import('react');
    return {
        BlockBoardKeyboardShortcuts: 'blockBoardKeyboardShortcuts',
        ChessContext: createContext({}),
        useChess: () => ({}),
    };
});
// Report moves and record positions as the real board does, without drawing one.
vi.mock('@/board/Board', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/board/Board')>()),
    default: function BoardMock({
        onInitialize,
        onMove,
    }: {
        onInitialize: onInitializeFunc;
        onMove: onMoveFunc;
    }) {
        useEffect(() => {
            const board = { set: mocks.set } as unknown as BoardApi;
            const chess = new Chess();
            mocks.play = (orig, dest) => onMove(board, chess, { orig, dest } as PrimitiveMove);
            onInitialize(board, chess, { current: null });
        }, [onInitialize, onMove]);
        return null;
    },
}));
vi.mock('./PracticeLayout', () => ({
    PracticeLayout: ({ board, panel }: { board: ReactNode; panel: ReactNode }) => (
        <>
            {board}
            {panel}
        </>
    ),
}));

beforeEach(() => {
    vi.useFakeTimers();
    mocks.set.mockReset();
});
afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

function mount(pgn: string, side: Side) {
    const onComplete = vi.fn();
    renderWithIntl(
        <LessonBoard
            board={{
                key: 'k1:lesson',
                pgn,
                latestPgn: () => pgn,
                mode: { kind: 'lesson' },
                chapterMode: 'lesson',
                orientation: side,
                context: {},
                disableExport: true,
            }}
            onComplete={onComplete}
            panel={({ state, send }) => <LessonCard state={state} send={send} alwaysShowHints />}
        />,
    );
    return { onComplete };
}

const wait = (ms: number) =>
    act(() => {
        vi.advanceTimersByTime(ms);
    });
const move = (orig: string, dest: string) => act(() => mocks.play(orig, dest));
const button = (name: string) => screen.queryByRole('button', { name });
const expectLastMove = (from: string, to: string) =>
    expect(mocks.set).toHaveBeenLastCalledWith(expect.objectContaining({ lastMove: [from, to] }));

describe('an accepted alternative', () => {
    it('names both moves, waits for Space and goes on with the main line', () => {
        mount(
            '1. e4 e5 {Claims space.} (1... c5 {[%dojoAccept 1] Sicilian.} 2. Nf3) 2. Nc3 {Vienna.} 2... Nf6 *',
            'black',
        );
        wait(300);
        move('c7', 'c5');
        expect(screen.getByText('Also correct: 1... c5')).toBeVisible();
        expect(screen.getByText('Sicilian.')).toBeVisible();
        expect(screen.getByText('The lesson continues with 1... e5.')).toBeVisible();
        wait(10_000);
        expectLastMove('c7', 'c5');

        fireEvent.keyDown(document.body, { key: ' ' });
        expectLastMove('b1', 'c3');
        expect(screen.queryByText('Sicilian.')).toBeNull();
        expect(screen.getByText('Claims space. Vienna.')).toBeVisible();
        expect(button('Continue')).toBeNull();
        expect(button('Show the move')).toBeVisible();

        move('g8', 'f6');
        expect(screen.getByText('Lesson complete')).toBeVisible();
    });

    it('waits without feedback and completes on the main move at the end of the line', () => {
        const { onComplete } = mount('1. e4 {Central.} (1. d4 {[%dojoAccept 1]}) *', 'white');
        move('d2', 'd4');
        expect(screen.getByText('Also correct: 1. d4')).toBeVisible();
        expect(screen.getByText('The lesson continues with 1. e4.')).toBeVisible();
        expect(screen.queryByText('Lesson complete')).toBeNull();
        expect(onComplete).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
        expectLastMove('e2', 'e4');
        expect(screen.getByText('Lesson complete')).toBeVisible();
        expect(screen.getByText('Central.')).toBeVisible();
        expect(onComplete).toHaveBeenCalledTimes(1);
    });

    it('credits a move on the last question and plays the game move on Space', () => {
        const { onComplete } = mount(
            '[SetUp "1"]\n[FEN "rnb1k1nr/pp1p1ppp/4p3/1N6/4P3/2N1b3/P1P2PPP/1q1QKB1R w Kkq - 0 9"]\n\n' +
                '9. Nxb1 {Up a queen.} (9. Qxb1 {[%dojoAccept 1] Equally good.}) 1-0',
            'white',
        );
        move('d1', 'b1');
        expectLastMove('d1', 'b1');
        expect(screen.getByTestId('study-lesson-alternative')).toHaveTextContent(
            'Also correct: 9. Qxb1Equally good.The lesson continues with 9. Nxb1.',
        );
        expect(button('Try again')).toBeNull();

        fireEvent.keyDown(document.body, { key: ' ' });
        expectLastMove('c3', 'b1');
        expect(screen.getByText('Up a queen.')).toBeVisible();
        expect(onComplete).toHaveBeenCalledTimes(1);
    });

    it('keeps the plain title for the expected move', () => {
        mount('1. e4 {Central.} (1. d4 {[%dojoAccept 1]}) 1... e5 *', 'white');
        move('e2', 'e4');
        expect(screen.getByText('Correct.')).toBeVisible();
        expect(screen.queryByText(/continue with/)).toBeNull();
    });
});
