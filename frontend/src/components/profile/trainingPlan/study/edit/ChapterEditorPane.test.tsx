import { restorePgn } from '@/board/pgn/restorePgn';
import { Course } from '@/database/course';
import { renderWithIntl } from '@/i18n/intl.test';
import { Chess } from '@jackstenglein/chess';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { ComponentProps, createRef, ReactNode, StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EditorDeps, ItemView } from '../courseEditor';
import * as courseEditor from '../courseEditor';
import type { LessonBoard } from '../LessonBoard';
import { polgarPart1, user } from '../overviewFixtures';
import { ChapterEditorHandle, ChapterEditorPane } from './ChapterEditorPane';

const admin = user({ isAdmin: true });
let viewer = admin;
let api: EditorDeps['api'];
const mocks = vi.hoisted(() => ({
    initialize: (chess: Chess): void => {
        throw new Error(`Board has not mounted at ${chess.fen()}`);
    },
    pgn: '',
    brokenBoard: false,
}));
vi.mock('@/api/Api', () => ({ useApi: () => api }));
vi.mock('@/auth/Auth', () => ({ useAuth: () => ({ user: viewer }) }));
vi.mock('@/board/pgn/PgnBoard', () => ({
    BlockBoardKeyboardShortcuts: 'blockBoardKeyboardShortcuts',
    useChess: () => ({}),
    default: ({
        pgn,
        rightTabs,
        onInitialize,
    }: {
        pgn: string;
        rightTabs: { element: ReactNode }[];
        onInitialize: (board: unknown, chess: Chess) => void;
    }) => {
        if (mocks.brokenBoard) throw new Error('Unreadable PGN');
        mocks.initialize = (chess) => onInitialize({}, chess);
        mocks.pgn = pgn;
        return rightTabs[0].element;
    },
}));
vi.mock('@/board/pgn/pgnText/PgnText', () => ({ UnderboardPgnText: () => <div>Move list</div> }));
vi.mock('../LessonBoard', () => ({
    LessonBoard: ({ board, panel, onComplete }: ComponentProps<typeof LessonBoard>) => {
        const lesson = courseEditor.readLesson(new Chess({ pgn: board.latestPgn() }), {
            mode: 'lesson',
            side: board.orientation,
        });
        const state = courseEditor.initialLessonState(lesson);
        return (
            <div data-testid='student-board'>
                <button onClick={onComplete}>Finish lesson</button>
                {panel({ kind: 'lesson', state, send: () => undefined })}
            </div>
        );
    },
}));

afterEach(() => {
    vi.useRealTimers();
    // Unmounting keeps unsaved edits, so clear the storage last.
    cleanup();
    sessionStorage.clear();
    vi.restoreAllMocks();
    mocks.brokenBoard = false;
    viewer = admin;
});

interface FixtureOptions {
    pgn?: string;
    defaultMode?: string;
    lessonPreview?: boolean;
}

async function fixture(
    selected = 0,
    { pgn = '*', defaultMode, lessonPreview }: FixtureOptions = {},
) {
    const [section] = polgarPart1.chapters ?? [];
    const course: Course = {
        ...polgarPart1,
        ...(defaultMode && { defaultMode }),
        chapters: [
            {
                ...section,
                modules: section.modules.slice(0, 2).map((module) => ({ ...module, pgns: [pgn] })),
            },
        ],
    };
    const setCourse = vi
        .fn<EditorDeps['api']['setCourse']>()
        .mockImplementation((body) =>
            Promise.resolve({ data: body } as Awaited<ReturnType<EditorDeps['api']['setCourse']>>),
        );
    api = {
        getCourse: vi.fn().mockResolvedValue({ data: { course } }),
        setCourse,
    };
    const opening = vi.spyOn(courseEditor, 'openCourse');
    const key = courseEditor.readCourse(course).sections[0].items[selected].key;
    const onDirtyChange = vi.fn();
    const onClose = vi.fn<(item?: ItemView) => void>();
    const ref = createRef<ChapterEditorHandle>();
    const pane = (itemKey: string) => (
        <StrictMode>
            <ChapterEditorPane
                ref={ref}
                courseRef={course}
                itemKey={itemKey}
                lessonPreview={lessonPreview}
                onClose={onClose}
                onDirtyChange={onDirtyChange}
            />
        </StrictMode>
    );
    const view = renderWithIntl(pane(key));
    await waitFor(() => expect(ref.current).not.toBeNull());
    const result = opening.mock.settledResults.at(-1);
    if (result?.type !== 'fulfilled' || !result.value.ok)
        throw new Error('The pane did not open the course');
    const editor = result.value.editor;
    const items = editor.getState().outline.sections[0].items;
    return {
        editor,
        item: items[selected],
        items,
        onClose,
        onDirtyChange,
        setCourse,
        ref,
        select: (key: string) => view.rerender(pane(key)),
        unmount: view.unmount,
    };
}

function mountBoard() {
    const chess = new Chess({ pgn: mocks.pgn });
    act(() => mocks.initialize(chess));
    return chess;
}

function press(name: string) {
    fireEvent.click(screen.getByRole('button', { name }));
}

const finish = () => press('Save');

function rename(title: string) {
    const field = screen.getByRole('textbox', { name: 'Chapter name' });
    fireEvent.change(field, { target: { value: title } });
    fireEvent.blur(field);
}

/** Answer the question about unsaved edits. */
async function answer(choice: 'Save' | 'Discard' | 'Stay') {
    const dialog = await screen.findByRole('dialog', { name: 'Save your changes?' });
    fireEvent.click(within(dialog).getByRole('button', { name: choice }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
}

it('saves board moves and chapter settings before returning to the reader', async () => {
    const { editor, item, onClose, onDirtyChange, setCourse } = await fixture();
    const chess = mountBoard();
    const mode = screen.getByRole('combobox', { name: 'Opens in' });
    expect(mode).toHaveTextContent('Course default');
    expect(mode).not.toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByText('Board ready')).toBeNull();
    const footer = within(screen.getByTestId('chapter-editor-footer'));
    expect(footer.getAllByRole('button').map((button) => button.textContent)).toEqual([
        'Cancel',
        'Save',
    ]);
    expect(onDirtyChange).toHaveBeenLastCalledWith(false);
    act(() => {
        chess.move('d4');
    });
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
    rename('A new title');
    for (const [label, choice] of [
        ['Opens in', 'Lesson'],
        ['Student plays', 'Black'],
    ]) {
        fireEvent.mouseDown(screen.getByRole('combobox', { name: label }));
        fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: choice }));
    }
    expect(setCourse).not.toHaveBeenCalled();
    finish();
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(setCourse).toHaveBeenCalledOnce();
    const saved = editor.getState().outline.sections[0].items[0];
    expect(saved).toMatchObject({
        id: item.id,
        title: 'A new title',
        settings: { mode: 'lesson', side: 'black' },
    });
    expect(saved.pgn).toContain('1. d4');
    expect(onClose).toHaveBeenCalledWith(saved);
    expect(onDirtyChange).toHaveBeenLastCalledWith(false);
});

it('keeps the editor open when a flush cannot save', async () => {
    const { editor, item, onClose, onDirtyChange } = await fixture();
    const chess = mountBoard();
    act(() => {
        chess.setComment('broken }');
    });
    finish();
    await screen.findByTestId('course-notice');
    expect(onClose).not.toHaveBeenCalled();
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
    expect(screen.getByText('Board changes could not be read')).toBeVisible();
    expect(editor.getState().save).toMatchObject({ status: 'blocked', reason: { item: item.id } });
});

it('waits for a fresh binding after a discarded board, then ignores old board edits', async () => {
    const { editor, item } = await fixture();
    const boardRoot = screen.getByTestId('study-panel').closest<HTMLElement>('[inert]');
    expect(boardRoot).not.toBeNull();
    const first = mountBoard();
    act(() => {
        editor.discardBoardEdits(item.id);
        expect(boardRoot?.inert).toBe(true);
    });
    expect(screen.getByText('Opening board…')).toBeVisible();
    expect(screen.getByTestId('study-panel').closest('[inert]')).not.toBeNull();
    expect(screen.getByRole('textbox', { name: 'Chapter name' })).toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'Opens in' })).toHaveAttribute(
        'aria-disabled',
        'true',
    );
    expect(screen.getByRole('combobox', { name: 'Student plays' })).toHaveAttribute(
        'aria-disabled',
        'true',
    );
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(screen.queryByText('Move list')).toBeNull();
    const second = mountBoard();
    expect(screen.getByRole('textbox', { name: 'Chapter name' })).toBeEnabled();
    act(() => {
        first.move('e4');
        second.move('c4');
    });
    await act(async () => {
        await editor.flush();
    });
    expect(editor.getState().outline.sections[0].items[0].pgn).toContain('1. c4');
    expect(editor.getState().outline.sections[0].items[0].pgn).not.toContain('1. e4');
});

it('lets the author leave when the PGN board fails to initialize and keeps other keyboard handlers working', async () => {
    mocks.brokenBoard = true;
    const { ref, onClose } = await fixture();
    const keydown = vi.fn();
    window.addEventListener('keydown', keydown);
    try {
        fireEvent.keyDown(document.body, { key: 'Tab' });
        expect(keydown).toHaveBeenCalledOnce();
    } finally {
        window.removeEventListener('keydown', keydown);
    }
    await act(async () => {
        expect(await ref.current?.flush()).toBe(true);
    });
    press('Cancel');
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
});

it('opens the requested chapter and releases its board when switching away, before the next board binds', async () => {
    const { editor, items, select } = await fixture(1);
    const oldBoard = mountBoard();
    const staleInitialize = mocks.initialize;
    expect(screen.getByRole('textbox', { name: 'Chapter name' })).toHaveValue(items[1].title);
    expect(mocks.pgn).toBe(items[1].pgn);
    act(() => {
        oldBoard.move('c4');
    });
    select(items[0].key);
    expect(mocks.pgn).toBe(items[0].pgn);
    act(() => {
        staleInitialize(oldBoard);
        oldBoard.move('e5');
    });
    await act(async () => {
        await editor.flush();
    });
    const [first, second] = editor.getState().outline.sections[0].items;
    expect(first.pgn).not.toContain('c4');
    expect(second.pgn).toContain('1. c4');
    expect(second.pgn).not.toContain('e5');
});

it('offers the live course modes and keeps a chapter change after switching chapters', async () => {
    const { editor, items, select } = await fixture();
    const group = () => within(screen.getByRole('group', { name: 'Available modes' }));
    const box = (name: string) => group().getByRole('checkbox', { name });
    expect(box('Book')).toBeDisabled();
    mountBoard();
    expect(box('Book')).toBeEnabled();
    expect(box('Book')).not.toBeChecked();
    act(() => {
        editor.apply({ type: 'setCourseSettings', settings: { offeredModes: ['book'] } });
    });
    expect(box('Book')).toBeChecked();
    // Read is the starting mode, so it stays although the course no longer offers it.
    expect(box('Read')).toBeChecked();
    expect(box('Read')).toBeDisabled();
    expect(box('Solve')).not.toBeChecked();
    fireEvent.click(box('Solve'));
    expect(box('Solve')).toBeChecked();
    expect(box('Book')).toBeChecked();

    select(items[1].key);
    mountBoard();
    expect(group().queryByRole('button', { name: 'Use course default' })).toBeNull();
    expect(group().getByText('Course default')).toBeVisible();
    await act(async () => {
        await editor.flush();
    });
    const [first, second] = editor.getState().outline.sections[0].items;
    expect(first.settings.offeredModes).toEqual(['solve', 'book']);
    expect(second.settings.offeredModes).toBeUndefined();

    select(items[0].key);
    mountBoard();
    fireEvent.click(group().getByRole('button', { name: 'Use course default' }));
    expect(box('Solve')).not.toBeChecked();
    expect(editor.getState().outline.sections[0].items[0].settings.offeredModes).toBeUndefined();
});

it('asks about unsaved edits when the selected chapter is missing', async () => {
    const { editor, item, select, onClose, setCourse } = await fixture();
    mountBoard();
    select('no-such-key');
    act(() => {
        editor.apply({ type: 'renameItem', item: item.id, title: 'Changed' });
    });
    press('Cancel');
    await answer('Save');
    await waitFor(() => expect(onClose).toHaveBeenCalledWith(undefined));
    expect(setCourse).toHaveBeenCalledOnce();
    expect(editor.getState().save.status).toBe('saved');
});

it('keeps a restored move and the next edit when Save follows Undo', async () => {
    const { onClose } = await fixture();
    const chess = mountBoard();
    act(() => {
        chess.move('e4');
        chess.move('e5');
    });
    const beforeDelete = chess.renderPgn();
    act(() => {
        chess.delete(chess.currentMove());
        restorePgn(chess, beforeDelete);
        chess.seek(chess.history()[1]);
        chess.setComment('My restored reply.');
    });
    finish();
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(onClose.mock.calls[0][0]?.pgn).toContain('1. e4 e5 { My restored reply. }');
});

const LESSON = '{ Take the center. } 1. e4 e5 2. Nf3 *';

it.each<[string, FixtureOptions, string]>([
    ['its own mode', { pgn: `[StudyMode "lesson"]\n\n${LESSON}` }, 'lesson'],
    ['the course default', { pgn: LESSON, defaultMode: 'lesson' }, 'inherit'],
    ['the reader preview', { pgn: LESSON, lessonPreview: true }, 'inherit'],
])('opens a lesson from %s in the step editor', async (_, options, mode) => {
    const { editor, setCourse } = await fixture(0, options);
    const chess = mountBoard();
    act(() => {
        chess.seek(null);
    });
    expect(screen.getByTestId('lesson-steps')).toBeVisible();
    expect(screen.getByText('Position 1 of 2')).toBeVisible();
    expect(screen.getByRole('textbox', { name: 'Question' })).toHaveValue('Take the center.');
    expect(screen.queryByText('Move list')).toBeNull();
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();

    // The settings need no extra click, and the effective mode shows without being saved.
    expect(screen.queryByRole('button', { name: 'Settings' })).toBeNull();
    expect(screen.getByRole('combobox', { name: 'Opens in' })).toBeVisible();
    expect(screen.getByRole('combobox', { name: 'Student plays' })).toBeVisible();
    const modes = within(screen.getByRole('group', { name: 'Available modes' }));
    expect(modes.getByRole('checkbox', { name: 'Lesson' })).toBeChecked();
    expect(modes.getByRole('checkbox', { name: 'Lesson' })).toBeDisabled();
    expect(modes.getByRole('checkbox', { name: 'Read' })).toBeChecked();
    expect(modes.getByRole('checkbox', { name: 'Read' })).toBeEnabled();

    const moves = screen.getByRole('button', { name: 'Moves' });
    // Arrow keys on these controls must not also step through the board.
    for (const control of [
        moves,
        screen.getByRole('button', { name: 'Next' }),
        screen.getByRole('button', { name: 'About Opens in' }),
    ]) {
        expect(control.closest('.blockBoardKeyboardShortcuts')).not.toBeNull();
    }
    act(() => moves.focus());
    fireEvent.click(moves);
    expect(screen.getByRole('button', { name: 'Moves' })).toHaveFocus();
    expect(screen.getByText('Move list')).toBeVisible();
    expect(screen.queryByTestId('lesson-steps')).toBeNull();
    expect(screen.queryByText('Position 1 of 2')).toBeNull();
    expect(screen.getByRole('combobox', { name: 'Opens in' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Positions' }));
    expect(screen.getByTestId('lesson-steps')).toBeVisible();
    expect(screen.getByText('Position 1 of 2')).toBeVisible();

    const { outline, save } = editor.getState();
    expect(outline.sections[0].items[0].settings.mode).toBe(mode);
    expect(save.status).toBe('saved');
    expect(setCourse).not.toHaveBeenCalled();
});

it.each<[string, FixtureOptions, string]>([
    ['the reader preview', { pgn: LESSON, lessonPreview: true }, 'Course default (Lesson)'],
    ['the course', { pgn: LESSON, defaultMode: 'memorize' }, 'Course default (Memorize)'],
    [
        'the course over the preview',
        { pgn: LESSON, defaultMode: 'read', lessonPreview: true },
        'Course default (Read)',
    ],
    ['the position', { pgn: LESSON }, 'Course default (Read)'],
])('lists the default first with the mode from %s', async (_, options, name) => {
    await fixture(0, options);
    mountBoard();
    const select = screen.getByRole('combobox', { name: 'Opens in' });
    expect(select).toHaveTextContent(name);
    fireEvent.mouseDown(select);
    const choices = within(screen.getByRole('listbox')).getAllByRole('option');
    expect(choices.map((choice) => choice.textContent)).toEqual([
        name,
        'Read',
        'Solve',
        'Memorize',
        'Lesson',
        'Book',
    ]);
});

it('saves the previewed lesson with the modes the author picks, and nothing before that', async () => {
    const { editor, onClose, setCourse } = await fixture(0, { pgn: LESSON, lessonPreview: true });
    mountBoard();
    const box = (name: string) =>
        within(screen.getByRole('group', { name: 'Available modes' })).getByRole('checkbox', {
            name,
        });
    const settings = () => editor.getState().outline.sections[0].items[0].settings;
    expect(settings()).toEqual({ mode: 'inherit', side: 'auto' });
    expect(editor.getState().save.status).toBe('saved');

    fireEvent.click(box('Book'));
    expect(screen.getByTestId('lesson-steps')).toBeVisible();
    expect(screen.getByRole('combobox', { name: 'Opens in' })).toHaveTextContent(/^Lesson$/);
    expect(box('Lesson')).toBeDisabled();
    fireEvent.click(box('Solve'));
    fireEvent.click(box('Memorize'));
    fireEvent.click(box('Read'));
    expect(settings()).toEqual({
        mode: 'lesson',
        side: 'auto',
        offeredModes: ['solve', 'memorize', 'book'],
    });
    finish();
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(setCourse).toHaveBeenCalledOnce();
    const [saved] = courseEditor.readCourse(setCourse.mock.calls[0][0]).sections[0].items;
    expect(saved.plan.mode).toBe('lesson');
    expect(saved.pgn).toContain('[StudyAllowedModes "solve,memorize,book"]');
});

it('keeps the step editor through a change of modes, but not of the opening mode', async () => {
    const { editor, item } = await fixture(0, {
        pgn: `[StudyMode "read"]\n\n${LESSON}`,
        lessonPreview: true,
    });
    mountBoard();
    expect(screen.getByText('Move list')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Positions' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Preview as student' })).toBeNull();
    act(() => {
        editor.apply({
            type: 'setItemSettings',
            items: [item.id],
            settings: { mode: 'inherit' },
        });
    });
    expect(screen.getByTestId('lesson-steps')).toBeVisible();
    expect(screen.getByRole('combobox', { name: 'Opens in' })).toBeVisible();
    act(() => {
        editor.apply({
            type: 'setItemSettings',
            items: [item.id],
            settings: { offeredModes: ['book'] },
        });
    });
    expect(screen.getByTestId('lesson-steps')).toBeVisible();
    act(() => {
        editor.apply({ type: 'setCourseSettings', settings: { defaultMode: 'read' } });
    });
    expect(screen.queryByTestId('lesson-steps')).toBeNull();
    expect(screen.getByText('Move list')).toBeVisible();
});

it.each<[string, FixtureOptions, string]>([
    ['the reader preview', { pgn: LESSON, lessonPreview: true }, 'Lesson'],
    ['the course default', { pgn: LESSON, defaultMode: 'memorize' }, 'Memorize'],
    ['the position', { pgn: LESSON }, 'Read'],
    ['the chapter', { pgn: `[StudyMode "book"]\n\n${LESSON}`, defaultMode: 'read' }, 'Book'],
])('explains the settings with the mode from %s and saves nothing', async (_, options, mode) => {
    const { editor, item, setCourse } = await fixture(0, options);
    mountBoard();
    const available = () => {
        const group = screen.getByRole('group', { name: 'Available modes' });
        return within(group)
            .getAllByRole<HTMLInputElement>('checkbox')
            .map((box) => [box.getAttribute('aria-label'), box.checked]);
    };
    const checked = available();
    for (const [topic, sentence] of [
        [
            'Opens in',
            `This chapter opens in ${mode}. Choose Course default to follow the course setting.`,
        ],
        ['Available modes', `${mode} stays checked because it opens first.`],
        ['Available modes', `To remove ${mode}, choose another view under Opens in first.`],
    ]) {
        fireEvent.click(screen.getByRole('button', { name: `About ${topic}` }));
        const help = screen.getByRole('dialog', { name: topic });
        expect(help).toHaveTextContent(sentence);
        expect(help).toHaveTextContent('students can start in Lesson and switch to Read');
        const terms = Array.from(help.querySelectorAll('dt'));
        expect(terms.map((term) => term.textContent)).toEqual([
            'Read',
            'Solve',
            'Memorize',
            'Lesson',
            'Book',
        ]);
        for (const term of terms) expect(term.nextElementSibling).not.toBeEmptyDOMElement();
        fireEvent.keyDown(help, { key: 'Escape' });
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
    expect(available()).toEqual(checked);
    const { outline, save } = editor.getState();
    expect(outline.sections[0].items[0].settings).toEqual(item.settings);
    expect(save.status).toBe('saved');
    expect(setCourse).not.toHaveBeenCalled();
});

it('previews unsaved edits as a student without saving them or leaving the step', async () => {
    const { onClose, setCourse } = await fixture(0, { pgn: LESSON, defaultMode: 'lesson' });
    const chess = mountBoard();
    const [e4] = chess.history();
    act(() => {
        chess.seek(e4);
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Question' }), {
        target: { value: 'Which pawn takes space?' },
    });
    const preview = screen.getByRole('button', { name: 'Preview as student' });
    expect(screen.getByTestId('chapter-editor-footer')).toContainElement(preview);
    fireEvent.click(preview);
    const student = within(screen.getByTestId('student-board'));
    expect(student.getByText('Which pawn takes space?')).toBeVisible();
    expect(student.getByRole('region', { name: 'Student preview' })).toHaveTextContent(
        'Progress won’t be saved.',
    );
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    const before = chess.renderPgn();
    fireEvent.click(student.getByRole('button', { name: 'Finish lesson' }));
    fireEvent.click(student.getByRole('button', { name: 'Back to editing' }));

    expect(screen.queryByTestId('student-board')).toBeNull();
    expect(screen.getByRole('button', { name: 'Preview as student' })).toHaveFocus();
    expect(screen.getByRole('textbox', { name: 'Question' })).toHaveValue(
        'Which pawn takes space?',
    );
    expect(chess.currentMove()).toBe(e4);
    expect(chess.renderPgn()).toBe(before);
    expect(setCourse).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
});

it('sends nothing until Save, however long the author waits, hides the page or leaves', async () => {
    const { onDirtyChange, setCourse, unmount } = await fixture();
    const chess = mountBoard();
    vi.useFakeTimers();
    act(() => {
        chess.move('d4');
    });
    rename('Local title');
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
    fireEvent(window, new Event('pagehide'));
    unmount();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(setCourse).not.toHaveBeenCalled();
});

it('closes without a request when nothing changed', async () => {
    const { item, onClose, setCourse } = await fixture();
    mountBoard();
    press('Cancel');
    await waitFor(() => expect(onClose).toHaveBeenLastCalledWith(undefined));
    finish();
    await waitFor(() => expect(onClose).toHaveBeenLastCalledWith(item));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(setCourse).not.toHaveBeenCalled();
});

it('asks before Cancel drops edits, then returns the unmodified chapter', async () => {
    const { editor, item, onClose, onDirtyChange, setCourse } = await fixture();
    const chess = mountBoard();
    act(() => {
        chess.move('d4');
    });
    press('Cancel');
    await answer('Stay');
    expect(onClose).not.toHaveBeenCalled();
    expect(chess.renderPgn()).toContain('1. d4');
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);

    press('Cancel');
    await answer('Discard');
    await waitFor(() => expect(onClose).toHaveBeenCalledExactlyOnceWith(undefined));
    expect(editor.getState().outline.sections[0].items[0]).toEqual(item);
    expect(onDirtyChange).toHaveBeenLastCalledWith(false);
    expect(setCourse).not.toHaveBeenCalled();
    expect(sessionStorage).toHaveLength(0);
});

it('lets the reader change chapters only after an explicit choice', async () => {
    const { ref, editor, item, items, select, setCourse } = await fixture();
    const leave = () => {
        const left = ref.current?.flush();
        if (!left) throw new Error('The pane has no handle');
        return left;
    };
    mountBoard();
    await act(async () => {
        expect(await leave()).toBe(true);
    });

    rename('First');
    let left = leave();
    await answer('Stay');
    expect(await left).toBe(false);
    expect(screen.getByRole('textbox', { name: 'Chapter name' })).toHaveValue('First');

    left = leave();
    await answer('Discard');
    expect(await left).toBe(true);
    expect(setCourse).not.toHaveBeenCalled();
    expect(editor.getState().outline.sections[0].items[0].title).toBe(item.title);

    mountBoard();
    rename('Second');
    left = leave();
    await answer('Save');
    expect(await left).toBe(true);
    expect(setCourse).toHaveBeenCalledOnce();
    select(items[1].key);
    expect(screen.getByRole('textbox', { name: 'Chapter name' })).toHaveValue(items[1].title);
    expect(editor.getState().outline.sections[0].items[0].title).toBe('Second');
});

it('counts text that a field has not committed as an unsaved edit', async () => {
    const { onClose, onDirtyChange, setCourse } = await fixture();
    mountBoard();
    const field = screen.getByRole('textbox', { name: 'Chapter name' });
    act(() => field.focus());
    fireEvent.change(field, { target: { value: 'Still typing' } });
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
    // Tapping a button on iOS leaves the focus in the field.
    finish();
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(onClose.mock.calls[0][0]?.title).toBe('Still typing');
    expect(setCourse).toHaveBeenCalledOnce();
});

it('sends one request for repeated Save clicks and waits for it', async () => {
    const { onClose, ref, setCourse } = await fixture();
    let respond: () => void = () => {
        throw new Error('Save never started');
    };
    setCourse.mockImplementationOnce(
        (body) =>
            new Promise((resolve) => {
                respond = () =>
                    resolve({ data: body } as Awaited<ReturnType<EditorDeps['api']['setCourse']>>);
            }),
    );
    mountBoard();
    rename('Once');
    finish();
    finish();
    expect(await screen.findByRole('button', { name: 'Saving…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    const left = ref.current?.flush();
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => {
        respond();
        expect(await left).toBe(true);
    });
    expect(setCourse).toHaveBeenCalledOnce();
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
});

it('keeps the draft after a failed save and retries only when asked', async () => {
    const { onClose, onDirtyChange, setCourse } = await fixture();
    setCourse.mockRejectedValueOnce(new Error('Network Error'));
    const chess = mountBoard();
    act(() => {
        chess.move('d4');
    });
    rename('Kept');
    vi.useFakeTimers();
    finish();
    await act(() => vi.advanceTimersByTimeAsync(120_000));
    expect(setCourse).toHaveBeenCalledOnce();
    expect(onClose).not.toHaveBeenCalled();
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
    const notice = screen.getByTestId('course-notice');
    expect(notice).toHaveTextContent('Your changes are still here.');
    expect(within(notice).queryByRole('button')).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Chapter name' })).toHaveValue('Kept');

    finish();
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(setCourse).toHaveBeenCalledTimes(2);
    expect(onClose).toHaveBeenCalledOnce();
    expect(onClose.mock.calls[0][0]).toMatchObject({ title: 'Kept' });
    expect(onClose.mock.calls[0][0]?.pgn).toContain('1. d4');
});

describe('after a reload', () => {
    async function reloadWithEdits() {
        const first = await fixture();
        const chess = mountBoard();
        act(() => {
            chess.move('d4');
        });
        rename('Local title');
        fireEvent(window, new Event('pagehide'));
        first.unmount();
        expect(first.setCourse).not.toHaveBeenCalled();
        return first;
    }

    it('restores the edits on request and saves them only with Save', async () => {
        await reloadWithEdits();
        const { onClose, onDirtyChange, setCourse } = await fixture();
        const offer = screen.getByTestId('recovered-draft');
        expect(offer).toHaveTextContent('unsaved changes to Local title');
        expect(screen.queryByTestId('study-panel')).toBeNull();
        expect(onDirtyChange).toHaveBeenLastCalledWith(false);

        press('Restore');
        expect(mocks.pgn).toContain('1. d4');
        expect(onDirtyChange).toHaveBeenLastCalledWith(true);
        expect(setCourse).not.toHaveBeenCalled();
        mountBoard();
        finish();
        await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
        expect(onClose.mock.calls[0][0]?.title).toBe('Local title');
        expect(setCourse).toHaveBeenCalledOnce();
        expect(sessionStorage).toHaveLength(0);
    });

    it('drops the edits on request', async () => {
        const { item } = await reloadWithEdits();
        const { setCourse } = await fixture();
        press('Discard');
        mountBoard();
        expect(screen.getByRole('textbox', { name: 'Chapter name' })).toHaveValue(item.title);
        expect(sessionStorage).toHaveLength(0);
        expect(setCourse).not.toHaveBeenCalled();
    });

    it('keeps the offer until the author decides', async () => {
        await reloadWithEdits();
        const { onClose, ref, unmount } = await fixture();
        await act(async () => {
            expect(await ref.current?.flush()).toBe(true);
        });
        press('Cancel');
        expect(onClose).toHaveBeenCalledExactlyOnceWith();
        fireEvent(window, new Event('pagehide'));
        unmount();
        await fixture();
        expect(screen.getByTestId('recovered-draft')).toBeVisible();
    });

    it('never offers the edits to another user', async () => {
        await reloadWithEdits();
        viewer = user({ username: 'other', isAdmin: true });
        await fixture();
        expect(screen.queryByTestId('recovered-draft')).toBeNull();
        expect(sessionStorage).toHaveLength(0);
    });
});
