import { renderWithIntl } from '@/i18n/intl.test';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { EditOp, ItemId, ItemMode, OfferedMode } from '../courseEditor';
import { ItemOfferedModesSelect } from './ItemOfferedModesSelect';

afterEach(cleanup);

const id = 'chapter' as ItemId;

interface Options {
    itemId?: ItemId;
    /** The chapter's own list. */
    own?: OfferedMode[];
    /** The list comes from the older tag, in which `solve` stands for any practice. */
    older?: boolean;
    section?: ItemMode[];
    course?: OfferedMode[];
    disabled?: boolean;
}

function renderModes(mode: ItemMode, options: Options = {}) {
    const apply = vi.fn<(op: EditOp) => boolean>(() => true);
    const ui = (
        mode: ItemMode,
        { itemId = id, own, older, section, course, disabled }: Options,
    ) => (
        <ItemOfferedModesSelect
            item={{
                id: itemId,
                pgn: own
                    ? older
                        ? `[StudyOfferedModes "${own.join(',') || 'own'}"]\n\n*`
                        : `[StudyAllowedModes "${own.join(',') || 'none'}"]\n\n*`
                    : '*',
                plan: { mode, side: 'white' },
                settings: { mode: 'inherit', side: 'auto', offeredModes: own },
            }}
            sectionModes={section}
            courseModes={course}
            apply={apply}
            disabled={disabled}
        />
    );
    const view = renderWithIntl(ui(mode, options));
    return {
        apply,
        rerender: (mode: ItemMode, options: Options = {}) => view.rerender(ui(mode, options)),
    };
}

const group = () =>
    screen.getByRole('group', { name: 'Modes students can choose in this chapter' });
const boxes = () => within(group()).getAllByRole<HTMLInputElement>('checkbox');
const box = (name: string) => within(group()).getByRole('checkbox', { name });
const names = (inputs: HTMLElement[]) => inputs.map((input) => input.getAttribute('aria-label'));
const checked = () => names(boxes().filter((input) => input.checked));
const reset = () => screen.queryByRole('button', { name: 'Use course default' });
const offer = (offeredModes: OfferedMode[] | undefined, item = id) => ({
    type: 'setItemSettings',
    items: [item],
    settings: { offeredModes },
});

const LABELS = ['Read', 'Solve', 'Memorize', 'Lesson', 'Book'];

it.each<[ItemMode, string]>([
    ['book', 'Book'],
    ['read', 'Read'],
    ['solve', 'Solve'],
    ['lesson', 'Lesson'],
    ['memorize', 'Memorize'],
])('shows all five modes and locks the starting mode of a %s chapter', (mode, own) => {
    const { apply } = renderModes(mode, { own: [] });
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(names(boxes())).toEqual(LABELS);
    expect(checked()).toEqual([own]);
    expect(within(group()).getAllByTestId('LockOutlinedIcon')).toHaveLength(1);
    for (const label of LABELS) {
        const input = box(label);
        const lock = within(input.closest('label') ?? group()).queryByTestId('LockOutlinedIcon');
        if (label === own) {
            expect(input).toBeDisabled();
            expect(input).toHaveAccessibleDescription('Opens first');
            expect(lock).toBeVisible();
        } else {
            expect(input).toBeEnabled();
            expect(input).not.toHaveAccessibleDescription();
            expect(lock).toBeNull();
        }
        // The outlined tile is the label, so its text and empty space toggle the checkbox.
        expect(input.closest('label')).toContainElement(within(group()).getByText(label));
    }
    expect(apply).not.toHaveBeenCalled();
});

it.each<[ItemMode, OfferedMode[] | undefined, string[]]>([
    ['book', undefined, ['Read', 'Solve', 'Book']],
    ['lesson', undefined, ['Read', 'Lesson']],
    ['read', [], ['Read']],
    ['memorize', ['book'], ['Memorize', 'Book']],
    ['read', ['read', 'solve', 'book'], ['Read', 'Solve', 'Book']],
])('shows what a %s chapter inherits from the course list %j', (mode, course, expected) => {
    const { apply } = renderModes(mode, { course });
    expect(checked()).toEqual(expected);
    expect(group()).toHaveAccessibleDescription('Course default');
    expect(screen.getByText('Course default')).toBeVisible();
    expect(reset()).toBeNull();
    expect(apply).not.toHaveBeenCalled();
});

it("shows the section's literal list as the chapter default", () => {
    const { apply, rerender } = renderModes('lesson', {
        section: ['solve', 'memorize'],
        course: ['book'],
    });
    expect(checked()).toEqual(['Solve', 'Memorize', 'Lesson']);
    expect(group()).toHaveAccessibleDescription('Chapter default');
    rerender('lesson', { section: [], course: ['book'] });
    expect(checked()).toEqual(['Lesson']);
    expect(group()).toHaveAccessibleDescription('Chapter default');
    rerender('lesson', { own: ['read'], section: [], course: ['book'] });
    expect(checked()).toEqual(['Read', 'Lesson']);
    fireEvent.click(screen.getByRole('button', { name: 'Use chapter default' }));
    expect(apply.mock.calls.map(([op]) => op)).toStrictEqual([offer(undefined)]);
});

it('follows a course list that changes while the chapter inherits it', () => {
    const { rerender } = renderModes('read', { course: ['solve'] });
    expect(checked()).toEqual(['Read', 'Solve']);
    rerender('read', { course: ['book'] });
    expect(checked()).toEqual(['Read', 'Book']);
    rerender('read', { own: ['solve'], course: ['book'] });
    expect(checked()).toEqual(['Read', 'Solve']);
});

it.each<{ mode: ItemMode; options: Options; click: string; saved: OfferedMode[] }>([
    // The first click keeps every other inherited choice.
    { mode: 'book', options: {}, click: 'Solve', saved: ['read'] },
    { mode: 'read', options: {}, click: 'Book', saved: ['solve', 'book'] },
    { mode: 'lesson', options: { course: ['book'] }, click: 'Read', saved: ['read', 'book'] },
    { mode: 'memorize', options: { course: [] }, click: 'Book', saved: ['book'] },
    { mode: 'read', options: { course: ['solve'] }, click: 'Solve', saved: [] },
    // The saved order never follows the click order, and the starting mode is left out.
    { mode: 'book', options: { own: ['solve', 'book'] }, click: 'Read', saved: ['read', 'solve'] },
    { mode: 'lesson', options: { own: ['solve', 'read'] }, click: 'Read', saved: ['solve'] },
    // Every kind of practice is a choice of its own.
    { mode: 'lesson', options: {}, click: 'Solve', saved: ['read', 'solve'] },
    {
        mode: 'read',
        options: { own: ['solve', 'memorize', 'book'] },
        click: 'Lesson',
        saved: ['solve', 'memorize', 'lesson', 'book'],
    },
    // An older list gains no Solve when the author edits another mode.
    {
        mode: 'lesson',
        options: { own: ['read', 'solve'], older: true },
        click: 'Book',
        saved: ['read', 'book'],
    },
])('saves $saved after $click is clicked in a $mode chapter with $options', (testCase) => {
    const { mode, options, click, saved } = testCase;
    const { apply } = renderModes(mode, options);
    fireEvent.click(box(click));
    expect(apply).toHaveBeenCalledOnce();
    expect(apply.mock.calls[0][0]).toStrictEqual(offer(saved));
});

it('restores the course default in one action and keeps focus in the group', () => {
    const { apply, rerender } = renderModes('book', { own: [], course: ['read'] });
    expect(checked()).toEqual(['Book']);
    expect(group()).not.toHaveAccessibleDescription();
    expect(screen.queryByText('Course default')).toBeNull();
    const button = reset();
    if (!button) throw new Error('Missing the reset action');
    fireEvent.click(button);
    expect(apply).toHaveBeenCalledOnce();
    // toStrictEqual tells an explicit undefined, which restores the default, from a missing key.
    expect(apply.mock.calls[0][0]).toStrictEqual(offer(undefined));
    rerender('book', { course: ['read'] });
    expect(checked()).toEqual(['Read', 'Book']);
    expect(reset()).toBeNull();
    expect(group()).toHaveFocus();
});

it('disables every control', () => {
    renderModes('book', { own: ['read'], disabled: true });
    for (const input of boxes()) expect(input).toBeDisabled();
    expect(checked()).toEqual(['Read', 'Book']);
    expect(reset()).toBeDisabled();
});

it('saves a previewed opening mode only when the author changes the available modes', () => {
    const apply = vi.fn<(op: EditOp) => boolean>(() => true);
    renderWithIntl(
        <ItemOfferedModesSelect
            item={{
                id,
                pgn: '*',
                plan: { mode: 'read', side: 'white' },
                settings: { mode: 'inherit', side: 'auto' },
            }}
            openingMode='lesson'
            courseModes={undefined}
            apply={apply}
            compact={{ label: 'Available modes', help: <button>Help</button> }}
        />,
    );
    const compact = within(screen.getByRole('group', { name: 'Available modes' }));
    const lesson = compact.getByRole('checkbox', { name: 'Lesson' });
    expect(lesson).toBeChecked();
    expect(lesson).toBeDisabled();
    expect(lesson).toHaveAccessibleDescription('Opens first');
    expect(compact.getByRole('checkbox', { name: 'Read' })).toBeEnabled();
    fireEvent.click(compact.getByRole('button', { name: 'Help' }));
    expect(apply).not.toHaveBeenCalled();
    fireEvent.click(compact.getByRole('checkbox', { name: 'Book' }));
    expect(apply.mock.calls.map(([op]) => op)).toStrictEqual([
        {
            type: 'setItemSettings',
            items: [id],
            settings: { mode: 'lesson', offeredModes: ['read', 'book'] },
        },
    ]);
});

it('shows and edits only the chapter it is given', () => {
    const other = 'other' as ItemId;
    const { apply, rerender } = renderModes('book', { own: ['read'] });
    fireEvent.click(box('Solve'));
    rerender('lesson', { itemId: other, own: ['book'] });
    expect(checked()).toEqual(['Lesson', 'Book']);
    fireEvent.click(box('Read'));
    expect(apply.mock.calls.map(([op]) => op)).toStrictEqual([
        offer(['read', 'solve']),
        offer(['read', 'book'], other),
    ]);
});
