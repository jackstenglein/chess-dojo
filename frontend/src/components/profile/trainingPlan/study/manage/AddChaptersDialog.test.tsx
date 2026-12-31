import { renderWithIntl } from '@/i18n/intl.test';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CourseEditor, newCourse } from '../courseEditor';
import { createFakeCourseServer } from '../courseEditor/testing/fakeCourseServer';
import { allowSubscriberCourses } from '../courseEditor/testing/memberCourses';
import { user } from '../overviewFixtures';
import { AddChaptersDialog } from './AddChaptersDialog';

beforeEach(allowSubscriberCourses);

afterEach(cleanup);

function Dialog({ editor }: { editor: CourseEditor }) {
    const [advanced, setAdvanced] = useState(false);
    return (
        <AddChaptersDialog
            editor={editor}
            outline={editor.getState().outline}
            advanced={advanced}
            onAdvancedChange={setAdvanced}
            onClose={vi.fn()}
            onAdded={vi.fn()}
        />
    );
}

function openDialog(
    sectionNames = ['First', 'Last'],
    family: 'personal' | 'dojo' = 'personal',
    prepare?: (editor: CourseEditor) => void,
) {
    const member = user({ username: 'student', isAdmin: family === 'dojo' });
    const server = createFakeCourseServer();
    const result = newCourse(
        { user: member, api: server.api(() => member) },
        { family, name: 'Examples' },
    );
    if (!result.ok) throw new Error(result.error);
    const editor = result.editor;
    for (const name of sectionNames) {
        const created = editor.apply({ type: 'addSection', name });
        if (!created.ok) throw new Error(created.error.kind);
    }
    prepare?.(editor);
    vi.spyOn(editor, 'listImportCourses').mockResolvedValue({ kind: 'ok', courses: [] });
    const preview = vi.spyOn(editor, 'previewImport');
    renderWithIntl(<Dialog editor={editor} />);
    return { editor, preview };
}

function toggle() {
    fireEvent.click(screen.getByRole('switch', { name: 'Advanced' }));
}

function choose(field: string, value: string) {
    fireEvent.mouseDown(screen.getByRole('combobox', { name: field }));
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: value }));
}

async function upload(file: File) {
    fireEvent.click(screen.getByRole('tab', { name: 'Upload file' }));
    fireEvent.change(screen.getByTestId('add-file'), { target: { files: [file] } });
    await screen.findByText(/games? read\./);
}

const groupedFile = new File(
    ['[ChapterName "Example"]\n\n1. e4 *\n\n[ChapterName "Notes"]\n\n{ Introduction. } *'],
    'study.pgn',
);

describe('PGN file selection', () => {
    it('imports the last selected file even when an earlier read finishes later', async () => {
        const { editor } = openDialog();
        fireEvent.click(screen.getByRole('tab', { name: 'Upload file' }));
        const input = screen.getByTestId('add-file');
        const delayed = Promise.withResolvers<string>();
        const first = { name: 'first.pgn', text: () => delayed.promise };
        const second = new File(['[White "Second"]\n[Black "Game"]\n\n1. d4 *'], 'second.pgn');
        fireEvent.change(input, { target: { files: [first] } });
        fireEvent.change(input, { target: { files: [second] } });
        await screen.findByRole('button', { name: 'Add 1 chapter' });
        await act(async () => {
            delayed.resolve('[White "First"]\n[Black "Game"]\n\n1. e4 *');
            await delayed.promise;
        });
        fireEvent.click(screen.getByRole('button', { name: 'Add 1 chapter' }));
        await waitFor(() => {
            expect(
                editor
                    .getState()
                    .outline.sections.at(-1)
                    ?.items.map((item) => item.title),
            ).toEqual(['Second vs Game']);
        });
    });

    it('clears the previous file on a read failure and accepts a replacement', async () => {
        openDialog();
        const good = new File(['1. d4 *'], 'good.pgn');
        await upload(good);
        const input = screen.getByTestId('add-file');
        const delayed = Promise.withResolvers<string>();
        fireEvent.change(input, {
            target: { files: [{ name: 'bad.pgn', text: () => delayed.promise }] },
        });
        expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled();
        delayed.reject(new Error('private path'));
        expect(
            await screen.findByText(
                'This file could not be read. Choose it again or try another PGN file.',
            ),
        ).toBeVisible();
        expect(screen.getByRole('button', { name: 'Add' })).toBeDisabled();
        fireEvent.change(input, { target: { files: [good] } });
        expect(await screen.findByRole('button', { name: 'Add 1 chapter' })).toBeEnabled();
    });
});

describe('Import preview', () => {
    it('omits the section notice when a new course has no other destination', async () => {
        openDialog([]);
        fireEvent.change(screen.getByRole('textbox', { name: 'PGN' }), {
            target: { value: '1. e4 e5 *' },
        });
        expect(await screen.findByText('1 game read.')).toBeVisible();
        expect(screen.getByRole('button', { name: 'Add 1 chapter' })).toBeEnabled();
        expect(screen.queryByText('A new section will be created.')).toBeNull();

        toggle();
        fireEvent.change(screen.getByRole('textbox', { name: 'Section name' }), {
            target: { value: 'Practice' },
        });
        toggle();
        expect(screen.getByText('The import creates a section named "Practice".')).toBeVisible();
    });

    it('keeps the import preview consistent when toggling Advanced', async () => {
        const { preview } = openDialog();
        expect(screen.getAllByRole('tab')).toHaveLength(5);
        expect(screen.queryAllByRole('combobox')).toHaveLength(0);
        await upload(groupedFile);
        expect(screen.getByText('2 games read.')).toBeVisible();
        expect(screen.getByText('Each file heading starts a new section.')).toBeVisible();
        expect(screen.getByText('1 chapter without moves will become a text page.')).toBeVisible();
        expect(screen.queryByText(/split into .* courses/)).toBeNull();
        expect(screen.queryByRole('checkbox')).toBeNull();
        expect(screen.queryByText(/The import adds chapters to/)).toBeNull();
        const simple = preview.mock.lastCall;
        expect(simple?.[1]).toEqual({ mode: 'inherit', side: 'auto', emptyPagesAsBook: true });
        toggle();
        preview.mockClear();
        await upload(groupedFile);
        expect(preview.mock.lastCall).toEqual(simple);
        expect(
            screen.getByRole('checkbox', {
                name: 'Start a new section at each game without moves',
            }),
        ).toBeChecked();
        const pages = screen.getByRole('checkbox', {
            name: 'Chapters without moves are text pages',
        });
        expect(pages).toBeChecked();
        expect(screen.getByRole('textbox', { name: 'Section name' })).toBeVisible();
        fireEvent.click(
            screen.getByRole('checkbox', {
                name: 'Start a new section at each game without moves',
            }),
        );
        fireEvent.click(pages);
        choose('Add to', 'First');
        choose('Mode', 'Lesson');
        choose('Student plays', 'Black');
        toggle();
        expect(screen.getByText('File headings will not start new sections.')).toBeVisible();
        expect(
            screen.getByText('1 chapter without moves will not become a text page.'),
        ).toBeVisible();
        expect(screen.getByText('The import adds chapters to "First".')).toBeVisible();
        expect(screen.getByText('The default mode for imported chapters is Lesson.')).toBeVisible();
        expect(
            screen.getByText('The default playing side for imported chapters is Black.'),
        ).toBeVisible();
        expect(preview.mock.lastCall?.[1]).toEqual({
            mode: 'lesson',
            side: 'black',
            defaultStep: 'guided',
            emptyPagesAsBook: false,
        });
        toggle();
        expect(screen.getByRole('combobox', { name: 'Mode' })).toHaveTextContent('Lesson');
        choose('Add to', 'A new section');
        toggle();
        expect(screen.getByText('A new section will be created.')).toBeVisible();
        toggle();
        fireEvent.change(screen.getByRole('textbox', { name: 'Section name' }), {
            target: { value: 'Practice' },
        });
        toggle();
        expect(screen.getByText('The import creates a section named "Practice".')).toBeVisible();
    });

    it('shows the destination and hides defaults that PGN tags override', async () => {
        openDialog();
        const file = new File(['[StudyMode "read"]\n[StudySide "white"]\n\n1. e4 *'], 'tagged.pgn');
        await upload(file);
        expect(screen.getByText('The import adds chapters to "Last".')).toBeVisible();
        expect(screen.queryByText(/file headings|chapter without moves/i)).toBeNull();
        toggle();
        choose('Mode', 'Lesson');
        choose('Student plays', 'Black');
        toggle();
        expect(screen.queryByText(/default mode for imported chapters/)).toBeNull();
        expect(screen.queryByText(/default playing side for imported chapters/)).toBeNull();
    });

    it.each([
        ['personal', 'New parts appear in the course list for the owner.'],
        [
            'dojo',
            'New parts appear as drafts in Courses for Reader. Review and publish them, then attach them to the task in part order.',
        ],
    ] as const)(
        'explains where %s parts go in both views and lists them in Advanced',
        async (family, note) => {
            openDialog(undefined, family);
            const pgn = [1, 2]
                .map((n) => `[ChapterName "Game ${n}"]\n\n1. e4 { ${'x'.repeat(220_000)} } *`)
                .join('\n\n');
            await upload(new File([pgn], 'parts.pgn'));
            expect(
                await screen.findByText('This import will be split into 2 courses.'),
            ).toBeVisible();
            expect(screen.getByRole('button', { name: 'Import across 2 courses' })).toBeEnabled();
            expect(screen.queryByRole('list')).toBeNull();
            expect(screen.getByText(note)).toBeVisible();
            toggle();
            expect(screen.getAllByRole('listitem').map((part) => part.textContent)).toEqual([
                'Examples · 1 chapter',
                'Examples (2) · 1 chapter',
            ]);
            expect(screen.getByRole('alert')).toHaveTextContent(note);
        },
    );

    it('lists the first five parse failures and reports skipped chapters in both views', async () => {
        openDialog();
        await upload(
            new File(
                [
                    '[ChapterName "Oversized"]\n\n{ ' +
                        'x'.repeat(420_000) +
                        ' } *\n\n' +
                        '[ChapterName "Illegal"]\n\n1. e4 e5 2. Ke3 *\n\n'.repeat(6) +
                        '[ChapterName "Example"]\n\n1. d4 *',
                ],
                'warnings.pgn',
            ),
        );
        expect(
            screen.getByText(
                'The source has 1 chapter without moves, which opens as a text page if imported.',
            ),
        ).toBeVisible();
        for (const advanced of [false, true]) {
            if (advanced) toggle();
            const readLine = screen.getByTestId('add-read-line');
            for (let game = 2; game <= 6; game++) {
                expect(readLine).toHaveTextContent(
                    `Game ${game} left out: it has an illegal move after 2 half-moves.`,
                );
            }
            expect(readLine).toHaveTextContent('1 more game left out.');
            expect(readLine).not.toHaveTextContent('Game 7 left out');
            expect(screen.getByRole('alert')).toHaveTextContent(/The import will skip "Oversized"/);
            expect(screen.getByRole('alert')).toHaveTextContent(/Shorten its comments/);
            expect(screen.getByRole('button', { name: 'Add 1 chapter' })).toBeEnabled();
        }
    });

    it('keeps the stale preview warning visible when toggling Advanced', async () => {
        const { editor } = openDialog();
        await upload(new File(['1. e4 *'], 'game.pgn'));
        editor.apply({ type: 'addSection', name: 'Edited while previewing' });
        fireEvent.click(screen.getByRole('button', { name: 'Add 1 chapter' }));
        expect(screen.getByRole('alert')).toHaveTextContent(
            'The course changed. Review the updated preview and confirm again.',
        );
        toggle();
        expect(screen.getByRole('alert')).toHaveTextContent(
            'The course changed. Review the updated preview and confirm again.',
        );
    });
});

describe('Student moves in imported lessons', () => {
    const choice = (name: RegExp) => screen.getByRole('radio', { name });
    const paste = (value: string) =>
        fireEvent.change(screen.getByRole('textbox', { name: 'PGN' }), { target: { value } });
    const imported = (editor: CourseEditor) =>
        editor.getState().outline.sections.at(-1)?.items.at(-1)?.settings;
    const add = async () =>
        fireEvent.click(await screen.findByRole('button', { name: 'Add 1 chapter' }));

    it('lets the author switch from Guided to Question before importing a lesson', async () => {
        const { editor } = openDialog();
        paste('1. e4 {Center. [%cal Ge2e4]} e5 *');
        await screen.findByText('1 game read.');
        expect(screen.queryByRole('radio')).toBeNull();
        toggle();
        choose('Mode', 'Lesson');
        expect(choice(/^Guided/)).toBeChecked();
        fireEvent.click(choice(/^Question/));
        toggle();
        expect(choice(/^Question/)).toBeChecked();
        await add();
        await waitFor(() => expect(imported(editor)?.defaultStep).toBe('question'));
    });

    it('shows the move type when the section defaults to Lesson mode', async () => {
        openDialog(undefined, undefined, (editor) => {
            const [first] = editor.getState().outline.sections;
            editor.apply({
                type: 'addItems',
                to: { section: first.id },
                games: [{ pgn: '1. c4 *', settings: {} }],
                untitled: 'Chapter',
            });
            editor.apply({
                type: 'setSectionSettings',
                section: first.id,
                settings: { defaultMode: 'lesson' },
            });
        });
        paste('1. e4 e5 *');
        await screen.findByText('1 game read.');
        expect(screen.queryByRole('radio')).toBeNull();
        toggle();
        choose('Add to', 'First');
        toggle();
        expect(choice(/^Guided/)).toBeChecked();
    });

    it('defaults to Guided only for new lessons in a mixed import', async () => {
        const { editor } = openDialog();
        paste('[StudyDefaultStep "question"]\n\n1. d4 *\n\n[Event "New"]\n\n1. e4 e5 *');
        toggle();
        choose('Mode', 'Lesson');
        expect(choice(/^Guided/)).toBeChecked();
        fireEvent.click(await screen.findByRole('button', { name: 'Add 2 chapters' }));
        await waitFor(() =>
            expect(
                editor
                    .getState()
                    .outline.sections.at(-1)
                    ?.items.map((item) => item.settings.defaultStep),
            ).toEqual(['question', 'guided']),
        );
    });

    it('preserves questions in older Reader lessons', async () => {
        const { editor } = openDialog();
        paste('[StudyMode "lesson"]\n[StudySide "white"]\n\n1. e4 {[%dojoHint Pawn]} e5 *');
        await screen.findByText('1 game read.');
        expect(screen.queryByRole('radio')).toBeNull();
        await add();
        await waitFor(() => expect(imported(editor)?.defaultStep).toBe('question'));
    });
});
