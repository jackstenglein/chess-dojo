import { renderWithIntl } from '@/i18n/intl.test';
import { act, cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    CourseEditor,
    EditError,
    EditorState,
    newCourse,
    openCourse,
    readCourse,
} from '../courseEditor';
import { createFakeCourseServer } from '../courseEditor/testing/fakeCourseServer';
import { allowSubscriberCourses } from '../courseEditor/testing/memberCourses';
import { user } from '../overviewFixtures';
import { CourseNotice } from './CourseNotice';
import { useEditorState } from './useCourseSession';

beforeEach(allowSubscriberCourses);

afterEach(cleanup);

async function sharedCourse() {
    const member = user({ username: 'student' });
    const server = createFakeCourseServer();
    const deps = { api: server.api(() => member), user: member };
    const created = newCourse(deps, { family: 'personal', name: 'Openings' });
    if (!created.ok) throw new Error(created.error);
    const local = created.editor;
    const section = local.apply({ type: 'addSection', name: 'Indian defences' });
    if (!section.ok || !section.created.section) throw new Error('Section was not created');
    const id = section.created.section;
    const chapters = local.apply({
        type: 'addItems',
        to: { section: id },
        untitled: 'Chapter',
        games: ['Nimzo', 'Benoni', 'Grünfeld'].map((title) => ({
            pgn: '1. d4 Nf6 *',
            title,
            settings: {},
        })),
    });
    if (!chapters.ok) throw new Error(chapters.error.kind);
    expect((await local.flush()).status).toBe('saved');
    const other = await openCourse(deps, local.ref);
    if (!other.ok) throw new Error(other.error);
    const stored = () => {
        const course = server.stored(local.ref.type, local.ref.id);
        if (!course) throw new Error('Missing stored course');
        return readCourse(course);
    };
    return { local, remote: other.editor, id, items: chapters.created.items, stored };
}

function Notice({
    editor,
    state,
    refusal,
}: {
    editor: CourseEditor;
    state?: EditorState;
    refusal?: EditError;
}) {
    const live = useEditorState(editor);
    return (
        <CourseNotice
            editor={editor}
            state={state ?? live}
            refusal={refusal}
            onDiscard={vi.fn()}
            onDismissRefusal={vi.fn()}
        />
    );
}

describe('CourseNotice', () => {
    it('offers the blocked exit only when the host provides a discard action', async () => {
        const { local } = await sharedCourse();
        renderWithIntl(
            <CourseNotice
                editor={local}
                state={{
                    ...local.getState(),
                    save: { status: 'blocked', reason: { kind: 'forbidden' } },
                }}
                onDismissRefusal={() => undefined}
            />,
        );
        expect(screen.getByRole('alert')).toBeVisible();
        expect(screen.queryByRole('button', { name: 'Discard changes and leave' })).toBeNull();
    });

    it('names the retained section and invites review before another delete, before and after the conflict', async () => {
        const { local, remote, id, stored } = await sharedCourse();
        renderWithIntl(<Notice editor={local} />);
        await act(async () => {
            local.apply({ type: 'deleteSection', section: id });
            remote.apply({
                type: 'addItems',
                to: { section: id },
                untitled: 'Chapter',
                games: [{ pgn: '1. c4 *', title: 'English', settings: {} }],
            });
            await remote.flush();
            expect((await local.flush()).status).toBe('conflict');
        });
        expect(screen.getByRole('alert')).toHaveTextContent(/Indian defences.*changed.*review/i);
        await act(async () => {
            await local.resolveConflict('keepMine');
        });
        expect(screen.getByRole('alert')).toHaveTextContent(/Indian defences.*changed.*review/i);
        expect(stored().sections[0].items.at(-1)?.title).toBe('English');
    });

    it('identifies competing milestone changes before and after keeping them', async () => {
        const { local, remote, id, items } = await sharedCourse();
        for (const [editor, value, milestoneMode] of [
            [local, 'Local notes', 'chapter'],
            [remote, 'Remote notes', 'section'],
        ] as const) {
            editor.apply({ type: 'setCourseSettings', settings: { milestoneMode } });
            editor.apply({ type: 'setSectionMilestone', section: id, milestone: { tasks: value } });
            editor.apply({
                type: 'setItemMilestone',
                item: items[0],
                milestone: { description: value },
            });
        }
        expect((await remote.flush()).status).toBe('saved');
        expect((await local.flush()).status).toBe('conflict');
        renderWithIntl(<Notice editor={local} />);
        const notice = screen.getByRole('alert');
        expect(notice).toHaveTextContent(
            'For Openings, keeping your version would replace their edits to the milestone unit.',
        );
        expect(notice).toHaveTextContent(
            'For Indian defences, keeping your version would replace their edits to the student tasks.',
        );
        expect(notice).toHaveTextContent(
            'For Nimzo, keeping your version would replace their edits to the milestone description.',
        );
        await act(async () => {
            expect((await local.resolveConflict('keepMine')).status).toBe('saved');
        });
        expect(screen.getByRole('alert')).toHaveTextContent(
            'For Nimzo, you kept your changes to the milestone description.',
        );
    });

    it('shows the current title and the reason before and after keeping the other deletions', async () => {
        const { local, remote, items, stored } = await sharedCourse();
        local.apply({ type: 'deleteItems', items: items.slice(0, 2) });
        remote.apply({ type: 'renameItem', item: items[1], title: 'Modern Benoni' });
        expect((await remote.flush()).status).toBe('saved');
        expect((await local.flush()).status).toBe('conflict');
        renderWithIntl(<Notice editor={local} />);
        const expected =
            /Someone else changed Modern Benoni, so the chapter was kept\. Review it before deleting it again/;
        expect(screen.getByRole('alert')).toHaveTextContent(expected);
        await act(async () => {
            expect((await local.resolveConflict('keepMine')).status).toBe('saved');
        });
        expect(screen.getByRole('alert')).toHaveTextContent(expected);
        expect(stored().sections[0].items.map((item) => item.title)).toEqual([
            'Modern Benoni',
            'Grünfeld',
        ]);
    });

    it('counts retained chapters even when two chapters have the same title', async () => {
        const { local, remote, items } = await sharedCourse();
        local.apply({ type: 'deleteItems', items });
        for (const item of items.slice(0, 2)) {
            remote.apply({ type: 'renameItem', item, title: 'Modern Benoni' });
        }
        expect((await remote.flush()).status).toBe('saved');
        expect((await local.flush()).status).toBe('conflict');
        renderWithIntl(<Notice editor={local} />);
        expect(screen.getByRole('alert')).toHaveTextContent(
            /Modern Benoni, Modern Benoni.*2 chapters were kept/,
        );
    });

    it('names the changed fields once per chapter before and after keeping local edits', async () => {
        const {
            local,
            remote,
            items: [nimzo, benoni, grunfeld],
            id,
        } = await sharedCourse();
        local.apply({ type: 'renameItem', item: nimzo, title: 'Local Nimzo' });
        local.apply({
            type: 'setItemSettings',
            items: [nimzo],
            settings: { mode: 'lesson', side: 'white' },
        });
        local.apply({ type: 'moveItems', items: [nimzo], to: { section: id } });
        local.apply({ type: 'deleteItems', items: [benoni] });
        remote.apply({ type: 'renameItem', item: nimzo, title: 'Remote Nimzo' });
        remote.apply({
            type: 'setItemSettings',
            items: [nimzo],
            settings: { mode: 'solve', side: 'black' },
        });
        remote.apply({ type: 'moveItems', items: [nimzo], to: { section: id, before: grunfeld } });
        remote.apply({ type: 'renameItem', item: benoni, title: 'Modern Benoni' });
        expect((await remote.flush()).status).toBe('saved');
        expect((await local.flush()).status).toBe('conflict');
        renderWithIntl(<Notice editor={local} />);

        const alert = screen.getByRole('alert');
        expect(alert).toHaveTextContent(
            'Someone else changed Modern Benoni, so the chapter was kept.',
        );
        expect(alert).toHaveTextContent(
            'For Remote Nimzo, keeping your version would replace their edits to the chapter title, the study mode, the side the student plays, and the chapter placement.',
        );
        expect(alert.textContent?.match(/Remote Nimzo/g)).toHaveLength(1);
        await act(async () => {
            expect((await local.resolveConflict('keepMine')).status).toBe('saved');
        });
        const report = screen.getByRole('alert');
        expect(report).toHaveTextContent(
            'Someone else changed Modern Benoni, so the chapter was kept.',
        );
        expect(report).toHaveTextContent(
            'For Local Nimzo, you kept your changes to the chapter title, the study mode, the side the student plays, and the chapter placement.',
        );
        expect(report.textContent?.match(/Local Nimzo/g)).toHaveLength(1);
    });

    it('groups chapters that share the same field conflicts in a bulk edit', async () => {
        const { local, remote, items } = await sharedCourse();
        local.apply({ type: 'setItemSettings', items, settings: { side: 'white' } });
        remote.apply({ type: 'setItemSettings', items, settings: { side: 'black' } });
        local.apply({ type: 'setItemSettings', items: [items[1]], settings: { mode: 'lesson' } });
        remote.apply({ type: 'setItemSettings', items: [items[1]], settings: { mode: 'solve' } });
        expect((await remote.flush()).status).toBe('saved');
        expect((await local.flush()).status).toBe('conflict');
        renderWithIntl(<Notice editor={local} />);

        const alert = screen.getByRole('alert');
        expect(alert).toHaveTextContent(
            'For Nimzo and Grünfeld, keeping your version would replace their edits to the side the student plays.',
        );
        expect(alert).toHaveTextContent(
            'For Benoni, keeping your version would replace their edits to the study mode and the side the student plays.',
        );
    });

    it('names each missing chapter and distinguishes the rest of the bulk edit after saving', async () => {
        const { local, remote, id, items, stored } = await sharedCourse();
        renderWithIntl(<Notice editor={local} />);
        await act(async () => {
            local.apply({ type: 'setItemSettings', items, settings: { mode: 'solve' } });
            remote.apply({ type: 'deleteItems', items: items.slice(0, 2) });
            await remote.flush();
            expect((await local.flush()).status).toBe('conflict');
        });
        expect(screen.getByRole('alert')).toHaveTextContent(/Nimzo, Benoni/);
        expect(screen.getByRole('alert')).toHaveTextContent(/remaining chapters/i);
        await act(async () => {
            await local.resolveConflict('keepMine');
        });
        expect(screen.getByRole('alert')).toHaveTextContent(/Nimzo, Benoni/);
        expect(screen.getByRole('alert')).toHaveTextContent(/remaining chapters/i);
        expect(
            stored()
                .sections.find((s) => s.id === id)
                ?.items.map((i) => [i.title, i.settings.mode]),
        ).toEqual([['Grünfeld', 'solve']]);
    });

    it('shortens oversized titles in the notice and tells the author what to change', async () => {
        const { local, items } = await sharedCourse();
        const result = local.apply({
            type: 'renameItem',
            item: items[0],
            title: 'Nimzo'.repeat(82000),
        });
        if (result.ok) throw new Error('Expected a size refusal');
        renderWithIntl(<Notice editor={local} refusal={result.error} />);
        const alert = screen.getByRole('alert');
        expect(alert.textContent?.length).toBeLessThan(700);
        expect(alert).toHaveTextContent(/Nimzo.*…/);
        expect(alert).toHaveTextContent(/shorten/i);
    });

    it('gives a correction for an unknown refusal without exposing the server message', async () => {
        const { local } = await sharedCourse();
        const error = { kind: 'invalid', message: 'Internal validation detail' } as const;
        renderWithIntl(
            <Notice
                editor={local}
                state={{ ...local.getState(), save: { status: 'blocked', reason: error } }}
                refusal={error}
            />,
        );
        for (const alert of screen.getAllByRole('alert')) {
            expect(alert).not.toHaveTextContent(error.message);
            expect(alert).toHaveTextContent(/check|review/i);
        }
    });
});
