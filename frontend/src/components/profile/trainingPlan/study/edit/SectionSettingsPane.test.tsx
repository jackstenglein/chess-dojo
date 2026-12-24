import { Course, CourseModuleType, CourseType } from '@/database/course';
import { renderWithIntl } from '@/i18n/intl.test';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import {
    CourseOutline,
    EditOp,
    ItemId,
    readCourse,
    SECTION_DESCRIPTION_LIMIT,
    SectionId,
} from '../courseEditor';
import { adopt, applyOp, sealOp } from '../courseEditor/courseDoc';
import { findSection, SectionSettingsPane, SectionTarget } from './SectionSettingsPane';

vi.mock('@/board/pgn/PgnBoard', () => ({
    BlockBoardKeyboardShortcuts: 'blockBoardKeyboardShortcuts',
}));

afterEach(cleanup);

const PUZZLE = '[FEN "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1"]\n[SetUp "1"]\n\n1. Rd8# *';

/** `empty` is a section the reader does not show. */
const CHAPTERS: Record<string, string[]> = {
    games: ['1. e4 *', '1. d4 *'],
    empty: [],
    mixed: ['1. c4 *', PUZZLE],
    last: ['1. Nf3 *'],
};

function courseOf(fields: Partial<Course> = {}): Course {
    return {
        type: CourseType.Study,
        id: 'x',
        owner: '',
        ownerDisplayName: '',
        stripeId: '',
        name: 'Course',
        description: '',
        color: 'None',
        cohorts: [],
        cohortRange: '',
        includedWithSubscription: true,
        availableForFreeUsers: false,
        chapters: Object.entries(CHAPTERS).map(([id, pgns]) => ({
            name: `The ${id} chapter`,
            modules: [
                {
                    id,
                    name: '',
                    type: CourseModuleType.PgnViewer,
                    description: '',
                    postscript: '',
                    coach: '',
                    pgns,
                    boardOrientation: 'white',
                },
            ],
        })),
        ...fields,
    };
}

const targetOf = (id: string, fields: Partial<SectionTarget> = {}): SectionTarget => ({
    course: { type: CourseType.Study, id: 'x' },
    id: id as SectionId,
    itemKey: `course:STUDY/x/${id}/0`,
    ...fields,
});

function open(id: string, fields: Partial<Course> = {}, target = targetOf(id)) {
    const ops: EditOp[] = [];
    const onClose = vi.fn();
    const mint = { itemId: () => 'item' as ItemId, moduleId: () => 'module' };
    let outline: CourseOutline | undefined;
    function Harness() {
        const [draft, setDraft] = useState(() => adopt(courseOf(fields)));
        outline = readCourse(draft);
        return (
            <SectionSettingsPane
                target={target}
                outline={outline}
                disabled={false}
                onClose={onClose}
                apply={(op) => {
                    ops.push(op);
                    const result = applyOp(draft, sealOp(op, mint, draft));
                    if (result.ok) setDraft(result.course);
                    return result.ok;
                }}
            />
        );
    }
    renderWithIntl(<Harness />);
    const sections = () => outline?.sections ?? [];
    return {
        ops,
        onClose,
        order: () => sections().map((s) => s.id),
        section: () => sections().find((s) => s.id === id),
    };
}

const modes = () => within(screen.getByRole('group', { name: 'Available modes' }));
const box = (name: string) => modes().getByRole('checkbox', { name });
const opensIn = () => screen.getByRole('combobox', { name: 'Opens in' });

function choose(name: string) {
    fireEvent.mouseDown(opensIn());
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name }));
}

it('lists the effective course default first and writes nothing until a change', () => {
    const { ops } = open('games', { defaultMode: 'lesson', offeredModes: ['book'] });
    expect(screen.getByRole('heading', { name: 'Chapter settings' })).toHaveFocus();
    expect(opensIn()).toHaveTextContent('Course default (Lesson)');
    fireEvent.mouseDown(opensIn());
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
        'Course default (Lesson)',
        'Read',
        'Solve',
        'Memorize',
        'Lesson',
        'Book',
    ]);
    expect(ops).toEqual([]);
});

it('changes the opening mode and the offered modes independently', () => {
    const { section } = open('games');
    expect(opensIn()).toHaveTextContent('Course default (Automatic)');
    expect(screen.getByText('Read for games and Solve for positions.')).toBeVisible();
    expect(modes().getAllByRole('checkbox')).toHaveLength(5);
    // Both items open in Read, so students can always use it.
    expect(box('Read')).toBeChecked();
    expect(box('Read')).toBeDisabled();
    expect(box('Solve')).toBeChecked();
    expect(modes().getByText('Course default')).toBeVisible();

    fireEvent.click(box('Memorize'));
    expect(section()).toMatchObject({ offeredModes: ['solve', 'memorize'] });
    expect(section()?.defaultMode).toBeUndefined();

    choose('Book');
    expect(section()).toMatchObject({ defaultMode: 'book', offeredModes: ['solve', 'memorize'] });
    expect(section()?.items.map((item) => item.plan.mode)).toEqual(['book', 'book']);
    expect(box('Book')).toBeDisabled();
    expect(box('Read')).toBeEnabled();
    expect(box('Read')).not.toBeChecked();

    fireEvent.click(box('Solve'));
    fireEvent.click(box('Memorize'));
    expect(section()?.offeredModes).toEqual([]);
    expect(box('Book')).toBeChecked();

    fireEvent.click(modes().getByRole('button', { name: 'Use course default' }));
    expect(section()?.offeredModes).toBeUndefined();
    expect(section()?.defaultMode).toBe('book');
    expect(screen.getByRole('group', { name: 'Available modes' })).toHaveFocus();

    choose('Course default (Automatic)');
    expect(section()?.defaultMode).toBeUndefined();
});

it('leaves every mode editable when opening modes differ', () => {
    const { section } = open('mixed');
    for (const checkbox of modes().getAllByRole('checkbox')) expect(checkbox).toBeEnabled();
    fireEvent.click(box('Lesson'));
    expect(section()?.offeredModes).toEqual(['read', 'solve', 'lesson']);
});

it('commits a one-line title and a separate description', () => {
    const { ops, section } = open('games');
    const title = screen.getByRole('textbox', { name: 'Chapter title' });
    expect(title).toHaveValue('The games chapter');
    act(() => title.focus());
    fireEvent.change(title, { target: { value: '  Open \n games ' } });
    fireEvent.keyDown(title, { key: 'Enter' });
    expect(section()?.name).toBe('Open games');
    fireEvent.change(title, { target: { value: '  ' } });
    fireEvent.blur(title);
    expect(title).toHaveValue('Open games');

    const description = screen.getByRole('textbox', { name: 'Description' });
    expect(description).toHaveAttribute('maxlength', String(SECTION_DESCRIPTION_LIMIT));
    fireEvent.change(description, { target: { value: 'Start here.\nThen replay. ' } });
    fireEvent.blur(description);
    expect(section()?.description).toBe('Start here.\nThen replay.');
    expect(section()?.milestone).toBeUndefined();
    fireEvent.change(description, { target: { value: '' } });
    fireEvent.blur(description);
    expect(section()?.description).toBeUndefined();
    expect(ops).toHaveLength(3);
});

it('skips empty sections when moving chapters and keeps focus at either end', () => {
    const { order, ops } = open('mixed');
    const up = screen.getByRole('button', { name: 'Move chapter up' });
    const down = screen.getByRole('button', { name: 'Move chapter down' });
    expect(screen.getByText('Position 2 of 3 in the course')).toBeVisible();
    act(() => up.focus());
    fireEvent.click(up);
    expect(order()).toEqual(['mixed', 'games', 'empty', 'last']);
    expect(up).toHaveFocus();
    expect(up).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(up);
    expect(ops).toHaveLength(1);

    fireEvent.click(down);
    expect(order()).toEqual(['games', 'mixed', 'empty', 'last']);
    fireEvent.click(down);
    expect(order()).toEqual(['games', 'empty', 'last', 'mixed']);
    expect(screen.getByText('Position 3 of 3 in the course')).toBeVisible();
    expect(down).toHaveAttribute('aria-disabled', 'true');
});

it('hides settings for a chapter from another course', () => {
    const course = { type: CourseType.Member, id: 'x' };
    const { onClose } = open('games', {}, targetOf('games', { course }));
    expect(screen.getByText('The chapter or section no longer exists.')).toBeVisible();
    expect(screen.queryByRole('textbox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Close chapter settings' }));
    expect(onClose).toHaveBeenCalledOnce();
});

it('finds a section by item key after the editor assigns a section ID', () => {
    const [first] = courseOf().chapters ?? [];
    const legacy = courseOf({
        chapters: [{ ...first, modules: first.modules.map((held) => ({ ...held, id: '' })) }],
    });
    const [seen] = readCourse(legacy).sections;
    const outline = readCourse(adopt(legacy));
    expect(outline.sections[0].id).not.toBe(seen.id);
    const target = targetOf(seen.id, { itemKey: seen.items[0].key });
    expect(findSection(outline, target)).toBe(outline.sections[0]);
    expect(findSection(outline, targetOf('gone'))).toBeUndefined();
});
