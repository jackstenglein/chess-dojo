import { renderWithIntl } from '@/i18n/intl.test';
import { fireEvent, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { ItemId, newCourse } from '../courseEditor';
import { createFakeCourseServer } from '../courseEditor/testing/fakeCourseServer';
import { allowSubscriberCourses } from '../courseEditor/testing/memberCourses';
import { user } from '../overviewFixtures';
import { ContentsCard } from './ContentsCard';
import { useEditorState } from './useCourseSession';

beforeEach(allowSubscriberCourses);

function open() {
    const member = user({ username: 'student' });
    const server = createFakeCourseServer();
    const result = newCourse(
        { api: server.api(() => member), user: member, manual: true },
        { family: 'personal', name: 'Games' },
    );
    if (!result.ok) throw Error(result.error);
    const editor = result.editor;
    for (const [name, titles] of [
        ['Openings', ['Opera', 'London']],
        ['Endings', ['Rooks']],
    ] as const) {
        const created = editor.apply({ type: 'addSection', name });
        if (!created.ok || !created.created.section) throw Error('Missing section');
        editor.apply({
            type: 'addItems',
            to: { section: created.created.section },
            untitled: 'Chapter',
            games: titles.map((title) => ({ title, pgn: '1. e4 *', settings: {} })),
        });
    }
    const onCopy = vi.fn();
    const onCopySection = vi.fn();
    const onSelectItem = vi.fn();
    const onAddChapters = vi.fn();
    function List() {
        const [checked, onCheck] = useState<ItemId[]>([]);
        const { outline } = useEditorState(editor);
        return (
            <ContentsCard
                {...{
                    checked,
                    onCheck,
                    outline,
                    onCopy,
                    onCopySection,
                    onAddChapters,
                    onSelectItem,
                }}
                apply={(op) => editor.apply(op)}
            />
        );
    }
    renderWithIntl(<List />);
    const sections = () => editor.getState().outline.sections;
    return { sections, onCopy, onCopySection, onSelectItem, onAddChapters };
}

const click = (name: string, role = 'button') => fireEvent.click(screen.getByRole(role, { name }));

it('finds a collapsed chapter by name and restores the original sections after searching', () => {
    const { onCopy, sections } = open();
    click('Compact');
    expect(screen.getByRole('button', { name: 'Compact' })).toHaveAttribute('aria-pressed', 'true');
    click('Collapse all');
    expect(screen.queryByText('London')).toBeNull();
    fireEvent.keyDown(document, { key: '/' });
    const search = screen.getByRole('textbox', { name: 'Search chapters' });
    expect(search).toHaveFocus();
    fireEvent.change(search, { target: { value: 'lOnd' } });
    expect(screen.getByText('2')).toBeVisible();
    expect(screen.queryByText('Opera')).toBeNull();
    click('Select section Openings', 'checkbox');
    click('Copy');
    expect(onCopy).toHaveBeenCalledWith([sections()[0].items[1].id]);
    click('Clear selection');
    click('Clear search');
    expect(screen.queryByText('London')).toBeNull();
    click('Expand all');
    expect(screen.getByText('Rooks')).toBeVisible();
});

it('moves a selection to the start of another section in reading order', () => {
    const { sections } = open();
    click('Select London', 'checkbox');
    expect(
        screen.getByRole('checkbox', { name: 'Select section Openings' }),
    ).toBePartiallyChecked();
    click('Select section Openings', 'checkbox');
    click('Move to');
    const dialog = within(screen.getByRole('dialog'));
    fireEvent.mouseDown(dialog.getByRole('combobox', { name: 'Section' }));
    click('Endings', 'option');
    fireEvent.mouseDown(dialog.getByRole('combobox', { name: 'Position' }));
    click('At the beginning', 'option');
    click('Move');
    expect(sections()[0].items).toHaveLength(0);
    expect(sections()[1].items.map((i) => i.title)).toEqual(['Opera', 'London', 'Rooks']);
    expect(screen.queryByTestId('contents-selection')).toBeNull();
});

it('keeps individual chapter commands separate from checked chapters', () => {
    const { onSelectItem, onAddChapters, onCopySection, sections } = open();
    click('Opera');
    expect(onSelectItem).toHaveBeenCalledWith(sections()[0].items[0].id);
    click('Actions for Endings');
    click('Add chapters', 'menuitem');
    expect(onAddChapters).toHaveBeenCalledWith(sections()[1].id);
    click('Actions for Openings');
    click('Duplicate section', 'menuitem');
    expect(onCopySection).toHaveBeenCalledWith(sections()[0].id);
    click('Select London', 'checkbox');
    click('Options for chapter 1');
    click('Delete chapter', 'menuitem');
    expect(sections()[0].items).toHaveLength(2);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
    expect(sections()[0].items.map((i) => i.title)).toEqual(['London']);
    expect(screen.getByRole('checkbox', { name: 'Select London' })).toBeChecked();
});

it('supports reordering sections by drag and by their menu', () => {
    const { sections } = open();
    const handle = screen
        .getByText('Endings')
        .closest('[role=row]')
        ?.querySelector('[draggable=true]');
    if (!handle) throw new Error('No drag handle');
    fireEvent.dragStart(handle);
    fireEvent.dragOver(screen.getByText('Openings'));
    fireEvent.drop(screen.getByText('Openings'));
    expect(sections().map((s) => s.name)).toEqual(['Endings', 'Openings']);
    click('Actions for Endings');
    click('Move down', 'menuitem');
    expect(sections().map((s) => s.name)).toEqual(['Openings', 'Endings']);
});
