import type { BoardApi, onInitializeFunc, onMoveFunc, PrimitiveMove } from '@/board/Board';
import { renderWithIntl } from '@/i18n/intl.test';
import { Chess } from '@jackstenglein/chess';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { ReactNode, useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Side } from './courseEditor';
import { StudentPreview } from './edit/StudentPreview';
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
            const board = { set: mocks.set, cancelMove: vi.fn() } as unknown as BoardApi;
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

function mount(pgn: string, side: Side, isDone = false) {
    const onComplete = vi.fn();
    renderWithIntl(
        <LessonBoard
            isDone={isDone}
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
            panel={({ kind: _, ...controls }) => <LessonCard {...controls} alwaysShowHints />}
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
const space = (init = {}) => fireEvent.keyDown(document.body, { key: ' ', ...init });
const press = (key: string, init = {}) => fireEvent.keyDown(document.body, { key, ...init });
const status = () => screen.getByTestId('study-lesson-card').dataset.status;
const board = () =>
    mocks.set.mock.lastCall?.[0] as {
        fen: string;
        movable: { dests?: Map<string, string[]> };
        drawable: Record<'shapes' | 'autoShapes', { orig: string; dest?: string; brush: string }[]>;
    };
const arrows = () => {
    const { shapes, autoShapes } = board().drawable;
    return [...shapes, ...autoShapes].map(({ orig, dest }) => `${orig}${dest ?? ''}`);
};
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
        expectLastMove('e7', 'e5');
        expect(screen.queryByText('Sicilian.')).toBeNull();
        expect(screen.queryByText('Correct.')).toBeNull();
        expect(screen.getByText('1... e5')).toBeVisible();
        expect(screen.getByText('Claims space.')).toBeVisible();
        wait(400);
        fireEvent.keyDown(document.body, { key: ' ' });
        expectLastMove('b1', 'c3');
        expect(screen.queryByText('Claims space.')).toBeNull();
        expect(screen.getByText('Vienna.')).toBeVisible();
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

const startLesson = () => {
    wait(400);
    return screen.getByRole('button', { name: 'Start lesson' });
};

describe('the intro', () => {
    it('stands alone without giving away the first move', () => {
        mount(
            '[StudyGuidedArrows "on"]\n[StudyDefaultStep "guided"]\n\n{Welcome. [%cal Ge2e4,Rd1h5]} 1. e4 e5 *',
            'white',
        );
        expect(screen.getByText('Welcome.')).toBeVisible();
        expect(screen.queryByText(/e4/)).toBeNull();
        expect(arrows()).toEqual(['d1h5']);
        expect(board().movable.dests).toBeUndefined();
        expect(button('Previous Move')).toBeDisabled();

        // Quick clicks from the previous chapter do not start this one.
        fireEvent.click(screen.getByRole('button', { name: 'Start lesson' }));
        expect(status()).toBe('intro');
        fireEvent.click(startLesson());
        expect(screen.queryByText('Welcome.')).toBeNull();
        expect(screen.getByText('Play 1. e4')).toBeVisible();
        expect(arrows()).toEqual(['d1h5', 'e2e4']);
    });

    it('stays as the prompt when the lesson opens with a question', () => {
        mount('{Where does the rook belong?} 1. e4 *', 'white');
        fireEvent.click(startLesson());
        expect(status()).toBe('turn');
        expect(screen.getByText('Where does the rook belong?')).toBeVisible();
    });

    it('is skipped when it is empty, and in a chapter that only has text', () => {
        mount('1. e4 *', 'white');
        expect(status()).toBe('turn');
        cleanup();
        const { onComplete } = mount('{Just text.} *', 'white');
        expect(status()).toBe('complete');
        expect(screen.getByText('Just text.')).toBeVisible();
        expect(button('Previous Move')).toBeNull();
        expect(onComplete).not.toHaveBeenCalled();
    });
});

describe('reviewing earlier positions', () => {
    const PGN =
        '[StudyGuidedArrows "on"]\n\n{Intro.} 1. e4 {[%dojoStep guided] Center.} e5 {Copies. [%cal Re5e4]} 2. Nf3 {[%dojoHint Knights first]} (2. d4 {Too early.}) Nc6 3. Bb5 {Spanish.} *';
    const FENS = (() => {
        const chess = new Chess({ pgn: PGN });
        return [null, ...chess.history()].map((position) => chess.fen(position));
    })();

    /** Stop at the question on move 2. */
    function atQuestion() {
        const mounted = mount(PGN, 'white');
        fireEvent.click(startLesson());
        move('e2', 'e4');
        wait(400);
        space();
        expect(status()).toBe('turn');
        return mounted;
    }

    it('restores the board, text and drawings one move at a time in both directions', () => {
        atQuestion();
        const shown = () => ({ fen: board().fen, arrows: arrows() });
        const live = shown();
        expect(live).toEqual({ fen: FENS[2], arrows: ['e5e4'] });

        press('ArrowLeft');
        expect(shown()).toEqual({ fen: FENS[1], arrows: [] });
        expect(screen.getByText('1. e4')).toBeVisible();
        expect(screen.getByText('Center.')).toBeVisible();
        // The question and its help belong to the current position.
        for (const text of ['Copies.', 'Knights first'])
            expect(screen.queryByText(text)).toBeNull();
        for (const name of ['Show the move', 'Hide hint']) expect(button(name)).toBeNull();
        expect(board().movable.dests).toBeUndefined();

        fireEvent.click(screen.getByRole('button', { name: 'Previous Move' }));
        expect(board().fen).toBe(FENS[0]);
        expect(screen.getByText('Intro.')).toBeVisible();
        expect(button('Previous Move')).toBeDisabled();
        press('ArrowLeft');
        expect(board().fen).toBe(FENS[0]);

        fireEvent.click(screen.getByRole('button', { name: 'Next Move' }));
        expect(screen.getByText('Center.')).toBeVisible();
        press('ArrowRight', { repeat: true });
        expect(status()).toBe('turn');
        expect(shown()).toEqual(live);
        expect(screen.getByText('Copies.')).toBeVisible();
        expect(screen.getByText('Knights first')).toBeVisible();
    });

    it('jumps with Home and End and returns to the question with Space', () => {
        atQuestion();
        press('Home');
        expect(screen.getByText('Intro.')).toBeVisible();
        press('End');
        expect(status()).toBe('turn');
        press('Home');
        space();
        expect(status()).toBe('turn');
        expect(board().fen).toBe(FENS[2]);
        expect(screen.queryByTestId('study-lesson-solution')).toBeNull();
    });

    it('goes back from a wrong move to its question', () => {
        atQuestion();
        move('d2', 'd4');
        expect(screen.getByText('Too early.')).toBeVisible();
        press('ArrowLeft');
        expect(status()).toBe('turn');
        expect(board().fen).toBe(FENS[2]);
        move('a2', 'a3');
        expect(status()).toBe('takingBack');
        press('Home');
        wait(10_000);
        expect(board().fen).toBe(FENS[0]);
        press('End');
        expect(status()).toBe('turn');
        expect(board().fen).toBe(FENS[2]);
    });

    it('holds a pending reply until the review ends and completes once', () => {
        const { onComplete } = atQuestion();
        move('g1', 'f3');
        press('ArrowLeft');
        wait(10_000);
        expect(board().fen).toBe(FENS[2]);
        expect(status()).toBe('review');
        press('ArrowRight');
        expect(board().fen).toBe(FENS[3]);
        wait(299);
        expect(board().fen).toBe(FENS[3]);
        wait(1);
        expect(board().fen).toBe(FENS[4]);

        move('f1', 'b5');
        expect(onComplete).toHaveBeenCalledTimes(1);
        press('Home');
        for (let ply = 0; ply < 5; ply++) press('ArrowRight');
        expect(status()).toBe('complete');
        expect(screen.getByText('Spanish.')).toBeVisible();
        expect(onComplete).toHaveBeenCalledTimes(1);
    });

    it('ignores a move that arrives during a review', () => {
        atQuestion();
        press('ArrowLeft');
        move('g1', 'f3');
        expect(status()).toBe('review');
        expect(board().fen).toBe(FENS[1]);
        press('End');
        expect(status()).toBe('turn');
    });

    it('returns to the feedback on an accepted alternative', () => {
        mount('1. e4 (1. d4 {[%dojoAccept 1] Also good.}) e5 *', 'white');
        move('d2', 'd4');
        const alternative = board().fen;
        press('ArrowLeft');
        expect(board().fen).toBe(FENS[0]);
        expect(screen.getByText('Starting position')).toBeVisible();
        press('ArrowRight');
        expect(board().fen).toBe(alternative);
        expect(screen.getByText('Also good.')).toBeVisible();
    });

    it('starts at the first position the lesson shows', () => {
        const pgn = (start: string) =>
            `{Game intro.} 1. e4 {Center.} e5 {Go. [%dojoStart ${start}]} 2. Nf3 Nc6 3. Bb5 *`;
        mount(pgn('skip'), 'white');
        expect(button('Previous Move')).toBeDisabled();
        move('g1', 'f3');
        wait(300);
        press('Home');
        expect(board().fen).toBe(FENS[2]);
        expect(screen.getByText('Go.')).toBeVisible();
        cleanup();

        mount(pgn('1'), 'white');
        fireEvent.click(startLesson());
        press('ArrowLeft');
        expect(screen.getByText('Game intro.')).toBeVisible();
        expect(board().fen).toBe(FENS[0]);
    });

    it.each([
        ['an input', '<input>'],
        ['a slider', '<div role="slider" tabindex="0"></div>'],
        ['an open dialog', '<div role="dialog"><button>OK</button></div>'],
    ])('leaves the arrow keys to %s', (_, html) => {
        atQuestion();
        const other = document.createElement('div');
        other.innerHTML = html;
        document.body.append(other);
        const target = other.querySelector('input, [role="slider"], button');
        if (!target) throw new Error('missing target');
        for (const key of ['ArrowLeft', 'Home']) {
            expect(fireEvent.keyDown(target, { key })).toBe(true);
        }
        other.remove();
        for (const modifier of ['altKey', 'ctrlKey', 'metaKey', 'shiftKey']) {
            press('ArrowLeft', { [modifier]: true });
        }
        expect(status()).toBe('turn');
    });

    it('does not reveal the move on a double click back to the question', () => {
        atQuestion();
        press('ArrowLeft');
        fireEvent.click(screen.getByRole('button', { name: 'Back to lesson' }), { detail: 1 });
        fireEvent.click(screen.getByRole('button', { name: 'Show the move' }), { detail: 2 });
        expect(screen.queryByTestId('study-lesson-solution')).toBeNull();
    });
});

describe('a completed lesson', () => {
    const PGN =
        '{Welcome.} 1. e4 {Center.} e5 {Your move.} (1... c5 {Sicilian.}) 2. Nf3 {[%dojoHint Knight] Good. [%csl Ge5]} Nc6 3. Bb5 {[%dojoStep guided] Spanish.} a6 {The end.} *';

    it('opens on its first page and turns every page past the questions', () => {
        const { onComplete } = mount(PGN, 'white', true);
        expect(status()).toBe('review');
        expect(screen.getByText('Welcome.')).toBeVisible();
        expect(screen.getByTestId('study-lesson-completed')).toHaveTextContent('Completed');
        expect(button('Start lesson')).toBeNull();
        expect(button('Previous Move')).toBeDisabled();

        press('ArrowRight');
        expect(screen.getByText('Center.')).toBeVisible();
        // Either side's next move turns the page. Another move does not.
        expect([...(board().movable.dests ?? [])]).toEqual([['e7', ['e5']]]);
        move('c7', 'c5');
        expectLastMove('e2', 'e4');
        expect(screen.queryByText('Sicilian.')).toBeNull();
        move('e7', 'e5');
        expectLastMove('e7', 'e5');
        expect(screen.getByText('Your move.')).toBeVisible();
        expect(screen.getByTestId('study-lesson-hint')).toHaveTextContent('Knight');
        expect(button('Show the move')).toBeNull();
        expect(screen.queryByText('Good.')).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Next Move' }));
        expectLastMove('g1', 'f3');
        expect(screen.getByText('Good.')).toBeVisible();
        expect(arrows()).toEqual(['e5']);
        space();
        expectLastMove('b8', 'c6');
        expect(screen.getByText('Play 3. Bb5')).toBeVisible();
        press('ArrowLeft');
        expect(screen.getByText('Good.')).toBeVisible();

        press('End');
        expect(screen.getByText('The end.')).toBeVisible();
        expect(screen.getByText('Lesson complete')).toBeVisible();
        wait(10_000);
        expect(onComplete).not.toHaveBeenCalled();
    });

    it('prompts at a question without a comment', () => {
        mount('1. e4 e5 2. Nf3 *', 'white', true);
        expect(screen.getByText('What would you play here?')).toBeVisible();
        press('ArrowRight');
        expect(screen.queryByText('What would you play here?')).toBeNull();
        press('ArrowRight');
        expect(screen.getByText('What would you play here?')).toBeVisible();
    });

    it('does not prompt for the earlier moves of a midgame lesson', () => {
        mount('1. e4 e5 2. Nf3 {[%dojoStart 1] From here.} Nc6 3. Bb5 *', 'white', true);
        expect(screen.queryByText('What would you play here?')).toBeNull();
        press('End');
        expect(screen.getByText('Lesson complete')).toBeVisible();
        press('ArrowLeft');
        expect(screen.getByText('What would you play here?')).toBeVisible();
    });

    it('requires answers again only after Play again', () => {
        const { onComplete } = mount(PGN, 'white', true);
        press('End');
        fireEvent.click(screen.getByRole('button', { name: 'Review lesson' }), { detail: 1 });
        expect(screen.getByText('Welcome.')).toBeVisible();
        // The second click of a double click lands on the new button.
        fireEvent.click(screen.getByRole('button', { name: 'Play again' }), { detail: 2 });
        expect(status()).toBe('review');
        press('ArrowRight');

        fireEvent.click(screen.getByRole('button', { name: 'Play again' }), { detail: 1 });
        expect(status()).toBe('intro');
        expect(screen.queryByTestId('study-lesson-completed')).toBeNull();
        fireEvent.click(startLesson());
        for (let i = 0; i < 5; i++) press('ArrowRight');
        expect(status()).toBe('turn');
        expect(button('Next Move')).toBeDisabled();
        press('ArrowLeft');
        expect(button('Back to lesson')).toBeVisible();
        expect(onComplete).not.toHaveBeenCalled();
    });
});

it('plays the lesson in the editor preview', () => {
    renderWithIntl(<StudentPreview pgn='1. e4 *' side='white' onClose={vi.fn()} />);
    move('e2', 'e4');
    expect(screen.getByText('Lesson complete')).toBeVisible();
});

describe('guided moves', () => {
    const GUIDED = '[StudyDefaultStep "guided"]\n\n';
    it('shows a comment and its drawings only once the move is on the board', () => {
        mount(
            `${GUIDED}{Welcome.} 1. e4 {Takes the center. [%cal Rd1h5,Ge2e4][%csl Gd5]} e5 {Copies.} 2. Nf3 Nc6 3. Bb5 *`,
            'white',
        );
        fireEvent.click(startLesson());
        expect(screen.getByText('Play 1. e4')).toBeVisible();
        expect(screen.queryByText('Takes the center.')).toBeNull();
        expect(arrows()).toEqual([]);
        for (const name of ['Show the move', 'Hint', 'Try again']) expect(button(name)).toBeNull();
        expect([...(board().movable.dests ?? [])]).toEqual([['e2', ['e4']]]);

        wait(400);
        space();
        expectLastMove('e2', 'e4');
        expect(screen.getByText('1. e4')).toBeVisible();
        expect(screen.getByText('Takes the center.')).toBeVisible();
        expect(screen.queryByText('Correct.')).toBeNull();
        expect(arrows()).toEqual(['d1h5', 'd5']);

        // A second press right after the move does not skip its comment.
        space();
        wait(10_000);
        expectLastMove('e2', 'e4');
        fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
        expectLastMove('e7', 'e5');
        expect(screen.getByText('Copies.')).toBeVisible();
        expect(screen.getByText('Play 2. Nf3')).toBeVisible();
        expect(screen.queryByText('Takes the center.')).toBeNull();

        // Neither this move nor the reply has a comment.
        move('g1', 'f3');
        expect(button('Continue')).toBeNull();
        wait(300);
        expectLastMove('b8', 'c6');
        expect(screen.getByText('Play 3. Bb5')).toBeVisible();
    });

    it('goes on with the right arrow but never past a question', () => {
        mount(
            `${GUIDED}1. e4 {Center.} e5 {Your move.} 2. Nf3 {[%dojoStep question] Good.} Nc6 *`,
            'white',
        );
        wait(400);
        press('ArrowRight');
        expect(screen.getByText('Center.')).toBeVisible();
        wait(400);
        press('ArrowRight', { repeat: true });
        expectLastMove('e2', 'e4');
        press('ArrowRight');
        expect(screen.getByText('Your move.')).toBeVisible();
        wait(400);
        press('ArrowRight');
        expect(status()).toBe('turn');
        expect(button('Next Move')).toBeDisabled();
        expect(screen.queryByText('Good.')).toBeNull();
    });

    it("hides the author's arrow for the guided move and draws one only if the chapter does", () => {
        // Lichess authors put the arrow on the position before the move.
        const pgn = `{[%cal Ge2e4,Rd1h5]} 1. e4 {[%cal Be2e4]} e5 2. Nf3 *`;
        mount(`${GUIDED}${pgn}`, 'white');
        expect(arrows()).toEqual(['d1h5']);
        move('e2', 'e4');
        expect(arrows()).toEqual([]);
        cleanup();
        mount(`[StudyGuidedArrows "on"]\n${GUIDED}${pgn}`, 'white');
        expect(arrows()).toEqual(['d1h5', 'e2e4']);
        cleanup();
        mount(pgn, 'white');
        expect(arrows()).toEqual(['e2e4', 'd1h5']);
    });

    it('completes a lesson without comments exactly once', () => {
        const { onComplete } = mount(`${GUIDED}1. e4 e5 2. Nf3 *`, 'white');
        expect(screen.getByText('Play 1. e4')).toBeVisible();
        move('e2', 'e4');
        wait(300);
        expect(onComplete).not.toHaveBeenCalled();
        move('g1', 'f3');
        expect(screen.getByText('Lesson complete')).toBeVisible();
        expect(onComplete).toHaveBeenCalledTimes(1);
    });

    it('does not skip a move on a held key, a double click or an early press', () => {
        mount(`${GUIDED}1. e4 e5 2. Nf3 {Attacks e5.} Nc6 3. Bb5 *`, 'white');
        space();
        fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
        expect(screen.getByText('Play 1. e4')).toBeVisible();
        wait(400);
        space();
        wait(300);
        expect(screen.getByText('Play 2. Nf3')).toBeVisible();
        space({ repeat: true });
        space();
        expect(screen.getByText('Play 2. Nf3')).toBeVisible();
        wait(400);
        space({ repeat: true });
        expect(status()).toBe('guided');
        fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
        expectLastMove('g1', 'f3');
    });

    it('restores the board after an incomplete promotion', () => {
        mount(`[SetUp "1"]\n[FEN "8/P6k/8/8/8/8/8/K7 w - - 0 1"]\n${GUIDED}1. a8=Q Kg6 *`, 'white');
        mocks.set.mockClear();
        move('a7', 'a8');
        expect(status()).toBe('guided');
        expect(board().fen).toBe('8/P6k/8/8/8/8/8/K7 w - - 0 1');
        expect(screen.queryByText('Not quite.')).toBeNull();
    });

    it('starts and replays from the chosen position with Black to move', () => {
        mount(
            `${GUIDED}{Game intro} 1. e4 {Black to play. [%dojoStart skip]} e5 {Solid.} *`,
            'black',
        );
        for (let run = 0; run < 2; run++) {
            expectLastMove('e2', 'e4');
            expect(screen.getByText('Black to play.')).toBeVisible();
            expect(screen.queryByText('Game intro')).toBeNull();
            expect(screen.getByText('Play 1... e5')).toBeVisible();
            wait(400);
            space();
            expect(screen.getByText('Lesson complete')).toBeVisible();
            expect(screen.getByText('Solid.')).toBeVisible();
            fireEvent.click(screen.getByRole('button', { name: 'Play again' }));
        }
    });

    it('clicks through the earlier moves without skipping their comments', () => {
        const { onComplete } = mount(
            '{Game intro} 1. e4 {Center.} e5 {Your move. [%dojoStart 1]} 2. Nf3 *',
            'white',
        );
        expect(screen.getByText('Game intro')).toBeVisible();
        expect(screen.getByText('The lesson starts after 1... e5.')).toBeVisible();
        expect(board().fen).toBe(new Chess().fen());
        expect(board().movable.dests).toBeUndefined();
        wait(400);
        fireEvent.click(startLesson());
        expectLastMove('e2', 'e4');
        expect(screen.getByText('1. e4')).toBeVisible();
        space();
        expect(screen.getByText('Center.')).toBeVisible();
        wait(400);
        space();
        expectLastMove('e7', 'e5');
        expect(screen.getByText('Your move.')).toBeVisible();
        expect(screen.queryByText('The lesson starts after 1... e5.')).toBeNull();
        expect(button('Show the move')).toBeVisible();
        expect(onComplete).not.toHaveBeenCalled();
        move('g1', 'f3');
        expect(onComplete).toHaveBeenCalledTimes(1);
        fireEvent.click(screen.getByRole('button', { name: 'Play again' }));
        expect(screen.getByText('Game intro')).toBeVisible();
        expect(board().fen).toBe(new Chess().fen());
    });
});
