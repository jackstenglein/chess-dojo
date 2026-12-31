import { ChessContext } from '@/board/pgn/PgnBoard';
import GameComment from '@/board/pgn/pgnText/GameComment';
import Variation from '@/board/pgn/pgnText/Variation';
import { restorePgn } from '@/board/pgn/restorePgn';
import { renderWithIntl } from '@/i18n/intl.test';
import { Chess, Move } from '@jackstenglein/chess';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ItemPlan, newCourse, readIntro, readLesson, readMoveTexts } from '../courseEditor';
import { allowSubscriberCourses } from '../courseEditor/testing/memberCourses';
import { member } from '../overviewFixtures';
import { ChapterTextProvider } from './ChapterText';

beforeEach(allowSubscriberCourses);

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
    cleanup();
    vi.clearAllTimers();
    vi.useRealTimers();
});

function openChapter(
    plan: ItemPlan = { mode: 'lesson', side: 'white' },
    handleScroll: (target: HTMLElement | null) => void = () => undefined,
    pgn = '1. e4 (1. d4) e5 2. Nf3 *',
) {
    const result = newCourse(
        { api: { getCourse: vi.fn(), setCourse: vi.fn() }, user: member },
        { family: 'personal', name: 'Open games' },
    );
    if (!result.ok) throw Error(result.error);
    const { editor } = result;
    const section = editor.apply({ type: 'addSection', name: 'First moves' });
    if (!section.ok || !section.created.section) throw Error('Expected a section');
    editor.apply({
        type: 'addItems',
        to: { section: section.created.section },
        games: [{ pgn, settings: plan }],
        untitled: 'Game',
    });
    function open() {
        const item = editor.getState().outline.sections[0].items[0];
        const chess = new Chess({ pgn: item.pgn });
        chess.seek(null);
        const binding = editor.bindBoard(item.id, chess);
        renderWithIntl(
            <ChessContext.Provider value={{ chess }}>
                <ChapterTextProvider binding={binding} chess={chess} plan={plan}>
                    <GameComment />
                    <Variation handleScroll={handleScroll} />
                </ChapterTextProvider>
            </ChessContext.Provider>,
        );
        return { chess, binding };
    }
    const { chess, binding } = open();
    return {
        chess,
        reopen: () => {
            cleanup();
            binding.release();
            return open().chess;
        },
    };
}

const WRONG = 'If the student plays anything else';
const NEEDS_MOVE = /^Play the student's next move on the board/;
const field = (name: string) => screen.getByRole('textbox', { name });
const fieldNames = () =>
    screen.getAllByRole('textbox').map((box) => box.getAttribute('aria-label'));
function type(name: string, value: string) {
    fireEvent.change(field(name), { target: { value } });
}
function seek(chess: Chess, move: Move | null) {
    act(() => {
        chess.seek(move);
    });
}

describe('chapter text in the move list', () => {
    it('edits prompts before each student move and restores them on reopen', () => {
        const { chess, reopen } = openChapter();
        expect(fieldNames()).toEqual(['Chapter intro', 'Hint', WRONG]);
        expect(field('Hint')).toHaveAttribute(
            'placeholder',
            'Optional. Shown only when the student asks for help with the next move.',
        );
        type('Chapter intro', 'Look at the centre.');
        expect(field('Chapter intro')).toHaveValue('Look at the centre.');
        expect(readIntro(chess)).toBe('Look at the centre.');
        type('Hint', 'Use a pawn.\nWhich one?');
        expect(field('Hint')).toHaveValue('Use a pawn.\nWhich one?');
        type(WRONG, 'Try a central pawn.');
        expect(field(WRONG)).toHaveValue('Try a central pawn.');

        const [first, reply, last] = chess.history();
        seek(chess, first);
        expect(fieldNames()).toEqual(['Comment']);
        type('Comment', 'The e-pawn takes space.');
        seek(chess, reply);
        expect(fieldNames()).toEqual(['Comment', 'Hint', WRONG]);
        expect(field('Hint')).toHaveValue('');
        type('Comment', 'Black replies in kind.');
        type('Hint', 'Develop a knight.');
        type(WRONG, 'Attack the pawn.');
        seek(chess, last);
        expect(fieldNames()).toEqual(['Comment']);
        expect(field('Comment')).toHaveValue('');
        expect(screen.queryByText(NEEDS_MOVE)).toBeNull();
        seek(chess, first.variations[0][0]);
        expect(fieldNames()).toEqual(['Why this move is wrong']);
        type('Why this move is wrong', 'Try the other central pawn.');

        const reopened = reopen();
        expect(reopened).not.toBe(chess);
        expect(field('Chapter intro')).toHaveValue('Look at the centre.');
        expect(field('Hint')).toHaveValue('Use a pawn.\nWhich one?');
        expect(field(WRONG)).toHaveValue('Try a central pawn.');
        seek(reopened, reopened.history()[1]);
        expect(field('Comment')).toHaveValue('Black replies in kind.');
        expect(field('Hint')).toHaveValue('Develop a knight.');
        expect(field(WRONG)).toHaveValue('Attack the pawn.');

        const lesson = readLesson(reopened, { mode: 'lesson', side: 'white' });
        expect(lesson.after(null)).toMatchObject({
            texts: {
                comment: 'The e-pawn takes space.',
                hint: 'Use a pawn.\nWhich one?',
                wrong: 'Try a central pawn.',
            },
            answered: [{ feedback: 'Try the other central pawn.' }],
        });
        expect(lesson.step(reopened.history()[1])?.texts).toEqual({
            comment: 'Black replies in kind.',
            hint: '',
            wrong: '',
        });
    });

    it('prompts a Black student only after the opponent moves', () => {
        const { chess } = openChapter({ mode: 'lesson', side: 'black' });
        expect(fieldNames()).toEqual(['Chapter intro']);
        expect(screen.queryByText(NEEDS_MOVE)).toBeNull();
        const [first, reply] = chess.history();
        seek(chess, first);
        expect(fieldNames()).toEqual(['Comment', 'Hint', WRONG]);
        type('Hint', 'Meet it in the centre.');
        expect(readMoveTexts(reply).hint).toBe('Meet it in the centre.');
        expect(readMoveTexts(first).hint).toBe('');
        seek(chess, first.variations[0][0]);
        expect(fieldNames()).toEqual(['Comment']);
    });

    it('asks for the first move of an empty lesson, then offers its hint at the start', () => {
        const { chess } = openChapter({ mode: 'lesson', side: 'white' }, undefined, '*');
        expect(fieldNames()).toEqual(['Chapter intro']);
        expect(screen.getByText(NEEDS_MOVE)).toBeInTheDocument();
        act(() => {
            chess.move('d4');
        });
        expect(fieldNames()).toEqual(['Comment']);
        seek(chess, null);
        expect(screen.queryByText(NEEDS_MOVE)).toBeNull();
        type('Hint', 'Start with the queen pawn.');
        expect(readMoveTexts(chess.history()[0]).hint).toBe('Start with the queen pawn.');
    });

    it('edits the restored first move after Undo', () => {
        const { chess } = openChapter();
        type('Hint', 'Before undo.');
        const [stale] = chess.history();
        act(() => {
            restorePgn(chess, chess.renderPgn());
        });
        type('Hint', 'After undo.');
        expect(chess.history()[0]).not.toBe(stale);
        expect(readMoveTexts(chess.history()[0]).hint).toBe('After undo.');
    });

    it('keeps the focused hint in view while the author types', () => {
        const handleScroll = vi.fn();
        const { chess } = openChapter({ mode: 'lesson', side: 'white' }, handleScroll);
        seek(chess, chess.history()[1]);
        act(() => {
            field('Hint').focus();
        });
        handleScroll.mockClear();
        type('Hint', 'Look in the centre.');
        expect(handleScroll).not.toHaveBeenCalled();
    });

    it('explains why an intro or comment was rejected and keeps the last valid text', () => {
        const { chess } = openChapter({ mode: 'read', side: 'black' });
        expect(fieldNames()).toEqual(['Chapter intro']);
        type('Chapter intro', 'Start here.');
        type('Chapter intro', 'Start [%again].');
        expect(field('Chapter intro')).toHaveAccessibleDescription(
            'PGN cannot store [% in this field.',
        );
        expect(readIntro(chess)).toBe('Start here.');

        const first = chess.history()[0];
        act(() => {
            chess.seek(first);
        });
        expect(screen.getAllByRole('textbox')).toHaveLength(1);
        type('Comment', 'A sound move.');
        type('Comment', 'A } move.');
        expect(field('Comment')).toHaveAccessibleDescription('PGN cannot store } in this field.');
        expect(field('Comment')).toHaveValue('A sound move.');
        expect(first.commentAfter).toBe('A sound move.');
        type('Comment', 'A good move.');
        expect(field('Comment')).not.toHaveAttribute('aria-invalid', 'true');
        expect(first.commentAfter).toBe('A good move.');
    });
});

describe('guided moves in the move list', () => {
    it('switches the next student move and hides its question fields', () => {
        const { chess, reopen } = openChapter();
        type('Hint', 'Use a pawn.');
        fireEvent.click(screen.getByRole('button', { name: 'Guided' }));
        expect(fieldNames()).toEqual(['Chapter intro']);
        expect(readMoveTexts(chess.history()[0])).toMatchObject({
            step: 'guided',
            hint: 'Use a pawn.',
        });
        // Guided moves hide feedback on alternative lines.
        seek(chess, chess.history()[0].variations[0][0]);
        expect(fieldNames()).toEqual(['Comment']);

        const reopened = reopen();
        expect(fieldNames()).toEqual(['Chapter intro']);
        fireEvent.click(screen.getByRole('button', { name: 'Question' }));
        expect(field('Hint')).toHaveValue('Use a pawn.');
        expect(reopened.history()[0].variations).toHaveLength(1);
    });

    it('sets the start of the lesson from the move list', () => {
        const { chess } = openChapter();
        seek(chess, chess.history()[1]);
        fireEvent.click(screen.getByRole('button', { name: 'Start lesson here' }));
        expect(screen.getByText('The lesson starts here.')).toBeInTheDocument();
        expect(readLesson(chess, { mode: 'lesson', side: 'white' }).start?.san).toBe('e5');
        seek(chess, chess.history()[2]);
        expect(screen.queryByRole('button', { name: 'Start lesson here' })).toBeNull();
    });

    it('offers neither control outside Lesson mode', () => {
        openChapter({ mode: 'read', side: 'white' });
        expect(screen.queryByRole('button', { name: 'Guided' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Start lesson here' })).toBeNull();
    });
});
