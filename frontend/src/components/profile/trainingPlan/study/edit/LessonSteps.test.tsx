import type { BoardApi } from '@/board/Board';
import { BlockBoardKeyboardShortcuts, ChessContext } from '@/board/pgn/PgnBoard';
import { restorePgn } from '@/board/pgn/restorePgn';
import { UndoDeleteProvider } from '@/board/pgn/UndoDelete';
import { renderWithIntl } from '@/i18n/intl.test';
import { Chess, Move } from '@jackstenglein/chess';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    ItemPlan,
    newCourse,
    readIntro,
    readLesson,
    readMoveTexts,
    type Side,
} from '../courseEditor';
import { allowSubscriberCourses } from '../courseEditor/testing/memberCourses';
import { member } from '../overviewFixtures';
import { findQuestion } from './lessonQuestion';
import { LessonSteps, PositionNavigation } from './LessonSteps';

const sound = vi.hoisted(() => ({ playSound: () => undefined }));
vi.mock('@/board/sounds/useBoardSound', () => ({ useBoardSound: () => sound }));

beforeEach(allowSubscriberCourses);
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
    cleanup();
    vi.clearAllTimers();
    vi.useRealTimers();
});

const FRENCH = [
    '1. e4 e6 2. d4 d5 3. e5 c5 4. c3 { Where can Black add pressure? }',
    '4... Nc6 { The knight attacks d4. }',
    '(4... Qb6 { Too early. } 5. Nf3 Bd7 6. Be2 (6. a3 a5) 6... a6)',
    '(4... Bd7 (4... a6)) 5. Nf3 *',
].join(' ');

function openLesson(pgn = FRENCH, side: Side = 'black') {
    const plan: ItemPlan = { mode: 'lesson', side };
    const result = newCourse(
        { api: { getCourse: vi.fn(), setCourse: vi.fn() }, user: member },
        { family: 'personal', name: 'French Defense' },
    );
    if (!result.ok) throw Error(result.error);
    const { editor } = result;
    const section = editor.apply({ type: 'addSection', name: 'Advance Variation' });
    if (!section.ok || !section.created.section) throw Error('Expected a section');
    editor.apply({
        type: 'addItems',
        to: { section: section.created.section },
        games: [{ pgn, settings: plan }],
        untitled: 'Lesson',
    });
    const item = editor.getState().outline.sections[0].items[0];
    const chess = new Chess({ pgn: item.pgn });
    chess.seek(null);
    const binding = editor.bindBoard(item.id, chess);
    const board = { set: vi.fn() };
    renderWithIntl(
        <ChessContext.Provider value={{ chess, board: board as unknown as BoardApi }}>
            <UndoDeleteProvider>
                <PositionNavigation chess={chess} side={side} />
                <LessonSteps chess={chess} binding={binding} plan={plan} />
            </UndoDeleteProvider>
        </ChessContext.Provider>,
    );
    /** The PGN that the course keeps once the board closes. */
    const savedPgn = () => {
        act(() => {
            expect(binding.release()).toBe(true);
        });
        return editor.getState().outline.sections[0].items[0].pgn;
    };
    return { chess, board, plan, savedPgn };
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const field = (name: string) => screen.getByRole('textbox', { name });
const type = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
const answers = () => within(screen.getByRole('group', { name: 'Feedback for' }));
const line = () => within(screen.getByRole('navigation', { name: 'Line' }));

function seek(chess: Chess, move: Move | null) {
    act(() => {
        chess.seek(move);
    });
}
function play(chess: Chess, san: string) {
    act(() => {
        chess.move(san);
    });
}

describe('main line', () => {
    it('opens the first question and shows each position on the board', () => {
        const { chess, board } = openLesson();
        const [e4, , , , e5, , c3, nc6] = chess.history();
        expect(chess.currentMove()).toBe(e4);
        expect(screen.getByText('Position 1 of 4')).toBeVisible();
        expect(button('After 1. e4')).toHaveAttribute('aria-pressed', 'true');
        expect(button('Previous')).toBeDisabled();

        for (let i = 0; i < 3; i++) click('Next');
        expect(screen.getByText('Position 4 of 4')).toBeVisible();
        expect(button('Next')).toBeDisabled();
        expect(chess.currentMove()).toBe(c3);
        expect(board.set).toHaveBeenLastCalledWith(expect.objectContaining({ fen: chess.fen() }));

        click('Solution: 4... Nc6');
        expect(chess.currentMove()).toBe(nc6);
        expect(board.set).toHaveBeenLastCalledWith(expect.objectContaining({ fen: chess.fen() }));
        expect(button('Solution: 4... Nc6')).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByText('Position 4 of 4')).toBeVisible();

        click('Previous');
        expect(chess.currentMove()).toBe(e5);
        expect(screen.getByText('Position 3 of 4')).toBeVisible();
    });

    it('stores every text where the lesson reads it', () => {
        const { chess, plan } = openLesson();
        type('Chapter intro', 'Attack the base of the chain.');
        expect(readIntro(chess)).toBe('Attack the base of the chain.');

        const c3 = chess.history()[6];
        seek(chess, c3);
        expect(screen.queryByRole('textbox', { name: 'Chapter intro' })).toBeNull();
        expect(field('Question')).toHaveValue('Where can Black add pressure?');
        type('Question', 'What supports the c-pawn?');
        type('Hint for 4... Nc6', 'Develop a piece [toward] d4.');
        type('Feedback for 4... Nc6', 'Now d4 is attacked twice.');
        click('4... Qb6');
        type('Feedback for 4... Qb6', 'Develop the knight first.');
        click('Other moves');
        type('Feedback for other moves', 'Look at d4.');

        const lesson = readLesson(chess, plan);
        expect(lesson.step(c3)?.texts.comment).toBe('What supports the c-pawn?');
        expect(lesson.after(c3)?.texts).toMatchObject({
            hint: 'Develop a piece [toward] d4.',
            comment: 'Now d4 is attacked twice.',
            wrong: 'Look at d4.',
        });
        expect(lesson.after(c3)?.answered[0].feedback).toBe('Develop the knight first.');

        type('Question', 'A } brace');
        expect(field('Question')).toHaveAccessibleDescription('PGN cannot store } in this field.');
        expect(readMoveTexts(c3).comment).toBe('What supports the c-pawn?');
    });

    it('asks the first question in the intro when the student moves first', () => {
        const { chess } = openLesson('1. e4 e5 2. Nf3 *', 'white');
        expect(chess.currentMove()).toBeNull();
        expect(button('Starting position')).toHaveAttribute('aria-pressed', 'true');
        expect(screen.queryByRole('textbox', { name: 'Chapter intro' })).toBeNull();
        type('Question', 'How do you take the center?');
        expect(readIntro(chess)).toBe('How do you take the center?');
        click('Next');
        expect(chess.currentMove()).toBe(chess.history()[1]);
        type('Question', 'What now?');
        expect(readMoveTexts(chess.history()[1]).comment).toBe('What now?');
    });

    it('returns the board to the field being edited and stays there while the author types', () => {
        const { chess } = openLesson();
        const [, , , , , , c3, nc6] = chess.history();
        seek(chess, nc6);
        const hint = field('Hint for 4... Nc6');
        act(() => hint.focus());
        fireEvent.focus(hint);
        expect(chess.currentMove()).toBe(c3);
        type('Hint for 4... Nc6', 'Which piece?');
        expect(field('Hint for 4... Nc6')).toBe(hint);
        expect(document.activeElement).toBe(hint);
        expect(chess.currentMove()).toBe(c3);
        fireEvent.focus(field('Feedback for 4... Nc6'));
        expect(chess.currentMove()).toBe(nc6);
    });

    it('writes to the restored moves after Undo', () => {
        const { chess } = openLesson();
        const stale = chess.history()[1];
        act(() => restorePgn(chess, chess.renderPgn()));
        type('Hint for 1... e6', 'Prepare d5.');
        expect(chess.history()[1]).not.toBe(stale);
        expect(readMoveTexts(chess.history()[1]).hint).toBe('Prepare d5.');
    });

    it('keeps board shortcuts away from its controls', () => {
        openLesson();
        for (const control of [button('Add move'), field('Question')]) {
            expect(control.closest(`.${BlockBoardKeyboardShortcuts}`)).not.toBeNull();
        }
    });
});

describe('answers', () => {
    it('edits the feedback of one move at a time and keeps the text of the others', () => {
        const { chess } = openLesson();
        const [, , , , , , c3, nc6] = chess.history();
        const [[qb6]] = nc6.variations;
        const feedback = () => screen.getAllByRole('textbox', { name: /^Feedback for/ });
        const pick = (name: string) => fireEvent.click(answers().getByRole('button', { name }));
        seek(chess, c3);
        expect(answers().getByRole('button', { name: '4... Nc6' })).toHaveAttribute(
            'aria-pressed',
            'true',
        );
        expect(answers().getByRole('button', { name: '4... Nc6' })).toHaveAccessibleDescription(
            'Main move',
        );
        expect(field('Feedback for 4... Nc6')).toHaveValue('The knight attacks d4.');
        // The main move is always correct, so only the others can be accepted.
        expect(screen.queryByRole('checkbox', { name: 'Accept as correct' })).toBeNull();
        type('Feedback for 4... Nc6', 'Good. The knight attacks d4.');

        pick('4... Qb6');
        expect(feedback()).toHaveLength(1);
        expect(field('Feedback for 4... Qb6')).toHaveValue('Too early.');
        type('Feedback for 4... Qb6', 'Too early for the queen.');
        type('Feedback for 4... Qb6', 'A } brace');
        expect(field('Feedback for 4... Qb6')).toHaveAccessibleDescription(
            'PGN cannot store } in this field.',
        );

        pick('Other moves');
        expect(feedback()).toHaveLength(1);
        expect(field('Feedback for other moves')).toHaveValue('');
        expect(field('Feedback for other moves')).not.toHaveAccessibleDescription();
        type('Feedback for other moves', 'Look at d4.');

        pick('4... Nc6');
        expect(chess.currentMove()).toBe(nc6);
        expect(field('Feedback for 4... Nc6')).toHaveValue('Good. The knight attacks d4.');
        expect(readMoveTexts(nc6)).toMatchObject({
            comment: 'Good. The knight attacks d4.',
            wrong: 'Look at d4.',
        });
        expect(readMoveTexts(qb6).comment).toBe('Too early for the queen.');
        pick('Other moves');
        expect(field('Feedback for other moves')).toHaveValue('Look at d4.');
    });

    it('offers every answer in the PGN and keeps the question while the author picks one', () => {
        const { chess } = openLesson();
        const c3 = chess.history()[6];
        seek(chess, c3);
        const names = answers()
            .getAllByRole('button')
            .map((chip) => chip.textContent);
        expect(names).toEqual([
            '4... Nc6',
            '4... Qb6',
            '4... Bd7',
            '4... a6',
            'Other moves',
            'Add move',
        ]);

        // This answer is a variation of another variation.
        fireEvent.click(answers().getByRole('button', { name: '4... a6' }));
        const a6 = chess.currentMove();
        expect(a6?.san).toBe('a6');
        expect(screen.getByText('Position 4 of 4')).toBeVisible();
        type('Feedback for 4... a6', 'Too slow.');
        expect(a6?.commentAfter).toBe('Too slow.');

        fireEvent.focus(field('Hint for 4... Nc6'));
        expect(chess.currentMove()).toBe(c3);
        expect(field('Feedback for 4... a6')).toHaveValue('Too slow.');
        click('Other moves');
        expect(chess.currentMove()).toBe(c3);
        expect(field('Feedback for other moves')).toHaveValue('');
    });

    it('accepts an answer and takes that back', () => {
        const { chess } = openLesson();
        const nc6 = chess.history()[7];
        const qb6 = nc6.variations[0][0];
        seek(chess, qb6);
        const accept = screen.getByRole('checkbox', { name: 'Accept as correct' });
        expect(accept).not.toBeChecked();
        fireEvent.click(accept);
        expect(readMoveTexts(qb6).accepted).toBe(true);
        expect(accept).toBeChecked();
        expect(answers().getByRole('button', { name: /Accepted.*4\.\.\. Qb6/ })).toBeVisible();
        expect(readMoveTexts(qb6).comment).toBe('Too early.');
        expect(readMoveTexts(nc6).accepted).not.toBe(true);

        fireEvent.click(accept);
        expect(readMoveTexts(qb6).accepted).not.toBe(true);
        expect(accept).not.toBeChecked();
    });

    it.each<[string, (dialog: HTMLElement) => void]>([
        ['Escape', (dialog) => fireEvent.keyDown(dialog, { key: 'Escape' })],
        [
            'a click outside',
            () => {
                const backdrop = document.querySelector('.MuiBackdrop-root');
                if (!backdrop) throw Error('Expected a backdrop');
                fireEvent.click(backdrop);
            },
        ],
        [
            'its close button',
            (dialog) =>
                fireEvent.click(within(dialog).getByRole('button', { name: 'Close explanation' })),
        ],
    ])('explains Accept as correct without changing it and closes with %s', (_, close) => {
        const { chess } = openLesson();
        const qb6 = chess.history()[7].variations[0][0];
        seek(chess, qb6);
        const before = chess.renderPgn();
        const accept = screen.getByRole('checkbox', { name: 'Accept as correct' });
        const info = button('About Accept as correct');
        expect(info.closest('label')).toBeNull();
        expect(info).toHaveAttribute('aria-expanded', 'false');

        const boardKeys = vi.fn();
        window.addEventListener('keydown', boardKeys);
        try {
            act(() => info.focus());
            fireEvent.click(info);
            const dialog = screen.getByRole('dialog', { name: 'Accept as correct' });
            expect(info).toHaveAttribute('aria-expanded', 'true');
            expect(dialog).toHaveTextContent(
                '4... Qb6 gets full credit. Students see your feedback and the main move, 4... Nc6. Continue takes them back to the main line.',
            );
            fireEvent.keyDown(dialog, { key: 'ArrowLeft' });
            expect(chess.currentMove()).toBe(qb6);
            close(dialog);
            expect(boardKeys).not.toHaveBeenCalled();
        } finally {
            window.removeEventListener('keydown', boardKeys);
        }
        expect(info).toHaveAttribute('aria-expanded', 'false');
        expect(info).toHaveFocus();
        expect(accept).not.toBeChecked();
        expect(chess.renderPgn()).toBe(before);
    });

    it('opens the steps of a variation at any depth and returns to the main line', () => {
        const { chess } = openLesson();
        const qb6 = chess.history()[7].variations[0][0];
        seek(chess, qb6);
        click('Open line');
        expect(chess.currentMove()).toBe(qb6.next);
        expect(screen.getByText('Position 1 of 2')).toBeVisible();
        type('Hint for 5... Bd7', 'Prepare Bb5.');
        const bd7 = qb6.next?.next;
        if (!bd7) throw Error('Expected 5... Bd7');
        expect(readMoveTexts(bd7).hint).toBe('Prepare Bb5.');
        click('Next');
        expect(screen.getByText('Position 2 of 2')).toBeVisible();
        expect(button('Solution: 6... a6')).toBeVisible();

        const a3 = bd7.next?.variations[0][0];
        if (!a3?.next) throw Error('Expected 6. a3 a5');
        seek(chess, a3.next);
        expect(screen.getByText('Position 1 of 1')).toBeVisible();
        expect(button('Solution: 6... a5')).toHaveAttribute('aria-pressed', 'true');
        expect(line().getByText('6. a3')).toBeVisible();

        fireEvent.click(line().getByRole('button', { name: '4... Qb6' }));
        expect(chess.currentMove()).toBe(bd7);
        expect(screen.getByText('Position 1 of 2')).toBeVisible();
        fireEvent.click(line().getByRole('button', { name: 'Main line' }));
        expect(chess.currentMove()).toBe(qb6);
        expect(screen.getByText('Position 4 of 4')).toBeVisible();
        expect(field('Feedback for 4... Qb6')).toHaveValue('Too early.');
        expect(screen.queryByRole('navigation', { name: 'Line' })).toBeNull();
    });

    it('adds the move the author plays from the question', () => {
        const { chess } = openLesson();
        const [, , , , , , c3, nc6] = chess.history();
        const help = 'Play another move on the board to add it here.';
        seek(chess, nc6);
        click('Add move');
        expect(chess.currentMove()).toBe(c3);
        expect(screen.getByText(help)).toBeVisible();
        play(chess, 'cxd4');
        expect(screen.queryByText(help)).toBeNull();
        expect(screen.getByText('Position 4 of 4')).toBeVisible();
        expect(chess.history()[7]).toBe(nc6);
        type('Feedback for 4... cxd4', 'Keep the tension.');
        expect(chess.currentMove()?.commentAfter).toBe('Keep the tension.');
    });

    it('invites a first alternative when there is none', () => {
        const { chess } = openLesson('1. e4 e6 *');
        const empty = /^Add a move to give it its own feedback/;
        expect(screen.getByText(empty)).toBeVisible();
        expect(field('Feedback for 1... e6')).toBeVisible();
        click('Other moves');
        expect(field('Feedback for other moves')).toBeVisible();
        click('Add move');
        play(chess, 'c5');
        expect(screen.queryByText(empty)).toBeNull();
        expect(field('Feedback for 1... c5')).toBeVisible();
    });
});

describe('deleting a variation', () => {
    const chip = (name: string) => answers().getByRole('button', { name });
    const names = () =>
        answers()
            .getAllByRole('button')
            .map((control) => control.textContent)
            .slice(0, -2);
    const dialog = () => screen.getByRole('dialog');
    const chooseDelete = () =>
        fireEvent.click(screen.getByRole('menuitem', { name: 'Delete variation' }));
    const confirmDelete = () =>
        fireEvent.click(within(dialog()).getByRole('button', { name: 'Delete variation' }));
    function deleteMove(name: string) {
        fireEvent.contextMenu(chip(name));
        chooseDelete();
        confirmDelete();
    }
    /** The answers to the question after `path`, as a fresh board reads them from the PGN. */
    function reload(pgn: string, path: string[], side: Side = 'black') {
        const chess = new Chess({ pgn });
        chess.seek(null);
        for (const san of path) chess.move(san, { existingOnly: true });
        const question = findQuestion(chess, side, chess.currentMove());
        return [question?.expected, ...(question?.alternatives ?? [])].map((move) => move?.san);
    }
    const TO_C3 = ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3'];

    it('names the move and what goes with it, then deletes that line only', () => {
        const { chess, board, savedPgn } = openLesson();
        const [, , , , , , c3, nc6] = chess.history();
        seek(chess, c3);
        click('Other moves');
        type('Feedback for other moves', 'Look at d4.');
        click('4... Qb6');

        fireEvent.contextMenu(chip('4... Qb6'));
        expect(screen.getByRole('menu', { name: 'Options for 4... Qb6' })).toBeInTheDocument();
        expect(screen.getAllByRole('menuitem')).toHaveLength(1);
        chooseDelete();
        expect(screen.queryByRole('menu')).toBeNull();
        expect(dialog()).toHaveAccessibleName('Delete 4... Qb6?');
        expect(dialog()).toHaveAccessibleDescription(
            'This deletes the move, its feedback and the rest of its line: 6 more moves with any comments.',
        );
        expect(chess.renderPgn()).toContain('Qb6');
        confirmDelete();

        expect(screen.queryByRole('dialog')).toBeNull();
        expect(chess.currentMove()).toBe(c3);
        expect(board.set).toHaveBeenLastCalledWith(expect.objectContaining({ fen: chess.fen() }));
        expect(screen.getByText('Position 4 of 4')).toBeVisible();
        expect(field('Question')).toHaveValue('Where can Black add pressure?');
        expect(names()).toEqual(['4... Nc6', '4... Bd7', '4... a6']);
        expect(chip('4... Nc6')).toHaveAttribute('aria-pressed', 'true');
        expect(chip('4... Nc6')).toHaveFocus();
        expect(field('Feedback for 4... Nc6')).toHaveValue('The knight attacks d4.');
        expect(chess.history()[7]).toBe(nc6);
        expect(nc6.next?.san).toBe('Nf3');
        expect(readMoveTexts(nc6).wrong).toBe('Look at d4.');

        // The move list renders this PGN.
        expect(chess.renderPgn()).not.toMatch(/Qb6|Too early|6\. a3/);
        const saved = savedPgn();
        expect(saved).not.toMatch(/Qb6|Too early|6\. a3/);
        expect(reload(saved, TO_C3)).toEqual(['Nc6', 'Bd7', 'a6']);
    });

    it.each([
        ['4... Bd7', ['Nc6', 'Qb6', 'a6']],
        ['4... a6', ['Nc6', 'Qb6', 'Bd7']],
    ])('deletes %s without the answers nested around it', (name, left) => {
        const { chess, savedPgn } = openLesson();
        seek(chess, chess.history()[6]);
        fireEvent.contextMenu(chip(name));
        chooseDelete();
        expect(dialog()).toHaveAccessibleDescription('This deletes the move and its feedback.');
        confirmDelete();
        expect(names()).toEqual(left.map((san) => `4... ${san}`));
        expect(reload(savedPgn(), TO_C3)).toEqual(left);
    });

    it('keeps the selected answer when another one is deleted', () => {
        const { chess } = openLesson();
        const c3 = chess.history()[6];
        seek(chess, chess.history()[7].variations[0][0]);
        deleteMove('4... Bd7');
        expect(chess.currentMove()).toBe(c3);
        expect(chip('4... Qb6')).toHaveAttribute('aria-pressed', 'true');
        expect(chip('4... Qb6')).toHaveFocus();
        expect(field('Feedback for 4... Qb6')).toHaveValue('Too early.');
    });

    it('deletes an answer inside a variation and stays in that line', () => {
        const { chess } = openLesson(
            '1. e4 e6 (1... c5 2. Nf3 d6 (2... Nc6 3. Bb5) 3. d4) 2. d4 *',
        );
        const nf3 = chess.history()[1].variations[0][0].next;
        if (!nf3) throw Error('Expected 2. Nf3');
        seek(chess, nf3);
        deleteMove('2... Nc6');
        expect(chess.currentMove()).toBe(nf3);
        expect(names()).toEqual(['2... d6']);
        expect(line().getByText('1... c5')).toBeVisible();
        expect(reload(chess.renderPgn(), [])).toEqual(['e6', 'c5']);
        expect(nf3.next?.next?.san).toBe('d4');
    });

    it('deletes an alternative first move and keeps the game', () => {
        const { chess } = openLesson('1. e4 (1. d4 d5) (1. c4) 1... e5 *', 'white');
        deleteMove('1. d4');
        expect(chess.currentMove()).toBeNull();
        expect(chess.history().map((move) => move.san)).toEqual(['e4', 'e5']);
        expect(names()).toEqual(['1. e4', '1. c4']);
        expect(reload(chess.renderPgn(), [], 'white')).toEqual(['e4', 'c4']);
    });

    it('offers the menu on alternative moves only', () => {
        const { chess } = openLesson();
        seek(chess, chess.history()[6]);
        for (const name of ['4... Nc6', 'Other moves']) {
            // The browser shows its own menu.
            expect(fireEvent.contextMenu(chip(name))).toBe(true);
            fireEvent.keyDown(chip(name), { key: 'F10', shiftKey: true });
            expect(screen.queryByRole('menu')).toBeNull();
            click(name);
            expect(answers().queryByRole('button', { name: /^Options for/ })).toBeNull();
        }
        expect(fireEvent.contextMenu(chip('4... Bd7'))).toBe(false);
        expect(screen.getByRole('menu')).toBeInTheDocument();
    });

    it.each<[string, () => HTMLElement, (control: HTMLElement) => void]>([
        [
            'Shift+F10',
            () => chip('4... Qb6'),
            (control) => fireEvent.keyDown(control, { key: 'F10', shiftKey: true }),
        ],
        [
            'the button of the selected move',
            () => chip('Options for 4... Qb6'),
            (control) => fireEvent.click(control),
        ],
    ])('opens from %s and cancels without a change', (_, find, open) => {
        const { chess } = openLesson();
        const qb6 = chess.history()[7].variations[0][0];
        seek(chess, qb6);
        const pgn = chess.renderPgn();
        const boardKeys = vi.fn();
        window.addEventListener('keydown', boardKeys);
        try {
            open(find());
            boardKeys.mockClear();
            fireEvent.keyDown(screen.getByRole('menuitem'), { key: 'Escape' });
            expect(screen.queryByRole('menu')).toBeNull();
            expect(find()).toHaveFocus();

            open(find());
            chooseDelete();
            boardKeys.mockClear();
            fireEvent.keyDown(dialog(), { key: 'ArrowLeft' });
            fireEvent.keyDown(dialog(), { key: 'Escape' });
            expect(boardKeys).not.toHaveBeenCalled();
        } finally {
            window.removeEventListener('keydown', boardKeys);
        }
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(find()).toHaveFocus();

        open(find());
        chooseDelete();
        fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(chess.currentMove()).toBe(qb6);
        expect(chess.renderPgn()).toBe(pgn);
    });

    it('drops the confirmation when the board replaces the move', () => {
        const { chess } = openLesson();
        seek(chess, chess.history()[6]);
        fireEvent.contextMenu(chip('4... Qb6'));
        chooseDelete();
        act(() => restorePgn(chess, chess.renderPgn()));
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(names()).toEqual(['4... Nc6', '4... Qb6', '4... Bd7', '4... a6']);
    });

    it('brings the line back with Undo', () => {
        const { chess, savedPgn } = openLesson();
        seek(chess, chess.history()[6]);
        deleteMove('4... Bd7');
        expect(names()).toEqual(['4... Nc6', '4... Qb6', '4... a6']);
        click('Undo');
        expect(chess.currentMove()).toBe(chess.history()[6]);
        expect(names()).toEqual(['4... Nc6', '4... Qb6', '4... Bd7', '4... a6']);
        expect(reload(savedPgn(), TO_C3)).toEqual(['Nc6', 'Qb6', 'Bd7', 'a6']);
    });
});

describe('new steps', () => {
    const ADD_SOLUTION = "Play the student's move on the board to add this position.";
    const ADD_REPLY = "Play the opponent's reply on the board to continue this line.";

    it('guides the author through the first moves of an empty lesson', () => {
        const { chess } = openLesson('*');
        expect(
            screen.getByText("Play the opponent's first move on the board to start the lesson."),
        ).toBeVisible();
        type('Chapter intro', 'Welcome.');
        expect(readIntro(chess)).toBe('Welcome.');
        play(chess, 'e4');
        expect(screen.getByText('New position')).toBeVisible();
        expect(screen.getByText(ADD_SOLUTION)).toBeVisible();
        type('Question', 'How do you answer?');
        play(chess, 'e6');
        expect(screen.getByText('Position 1 of 1')).toBeVisible();
        expect(field('Question')).toHaveValue('How do you answer?');
    });

    it('starts with the solution when the student moves first', () => {
        const { chess } = openLesson('*', 'white');
        expect(screen.getByText(ADD_SOLUTION)).toBeVisible();
        play(chess, 'd4');
        expect(button('Solution: 1. d4')).toHaveAttribute('aria-pressed', 'true');
        expect(screen.queryByText(ADD_SOLUTION)).toBeNull();
    });

    it('adds a step after the last one', () => {
        const { chess } = openLesson('1. e4 e6 *');
        click('Add position');
        expect(chess.currentMove()).toBe(chess.history()[1]);
        expect(screen.getByText(ADD_REPLY)).toBeVisible();
        play(chess, 'd4');
        expect(screen.getByText('New position')).toBeVisible();
        expect(screen.getByText(ADD_SOLUTION)).toBeVisible();
        play(chess, 'd5');
        expect(screen.getByText('Position 2 of 2')).toBeVisible();
    });
});
