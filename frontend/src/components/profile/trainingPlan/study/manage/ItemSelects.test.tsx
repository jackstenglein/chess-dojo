import { renderWithIntl } from '@/i18n/intl.test';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { InheritedMode } from '../book';
import { ModeSelect } from './ItemSelects';

afterEach(cleanup);

it.each<[string, InheritedMode | undefined]>([
    ['Course default (Lesson)', { mode: 'lesson', from: 'course' }],
    ['Chapter default (Memorize)', { mode: 'memorize', from: 'section' }],
    ['Course default', undefined],
])('shows %s first and saves only a new choice', (name, inherited) => {
    const onChange = vi.fn();
    renderWithIntl(
        <ModeSelect look='field' value='inherit' inherited={inherited} onChange={onChange} />,
    );
    const select = screen.getByRole('combobox', { name: 'Mode' });
    expect(select.textContent).toBe(name);
    fireEvent.mouseDown(select);
    const options = within(screen.getByRole('listbox')).getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
        name,
        'Read',
        'Solve',
        'Memorize',
        'Lesson',
        'Book',
    ]);
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(options[4]);
    expect(onChange).toHaveBeenCalledExactlyOnceWith('lesson');
});
