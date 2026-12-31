import { renderWithIntl } from '@/i18n/intl.test';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CourseOutline } from '../courseEditor';
import { SettingsCard } from './SettingsCard';

afterEach(cleanup);

const outline: CourseOutline = {
    family: 'dojo',
    owner: 'author',
    ref: { type: 'STUDY', id: 'endgames' },
    settings: {
        name: 'Endgames',
        audience: 'members',
        allowExport: false,
        offeredModes: ['read', 'lesson'],
    },
    sections: [],
    size: { bytes: 100, limit: 1000 },
};

describe('Course settings', () => {
    it('keeps stored modes the course editor cannot offer and limits deletion to owners', () => {
        const apply = vi.fn();
        const props = {
            apply,
            outline,
            commitField: vi.fn(),
            draftFor: () => ({ change: vi.fn() }),
            onDeleted: vi.fn(),
        };
        const { rerender } = renderWithIntl(<SettingsCard {...props} />);
        expect(screen.getByRole('combobox', { name: 'Default mode' })).toHaveTextContent(
            'Automatic',
        );
        expect(
            screen.getByRole('combobox', { name: 'Who can open this course' }),
        ).toHaveTextContent('Members');
        expect(screen.getByRole('button', { name: 'Off' })).toHaveAttribute('aria-pressed', 'true');
        expect(screen.queryByRole('button', { name: 'Delete course' })).toBeNull();
        const modes = screen.getByRole('group', { name: 'Modes students can choose' });
        expect(modes).toHaveAccessibleDescription(
            'Students can switch to Read from a practice or Book chapter.',
        );
        const group = within(modes);
        expect(group.queryByRole('checkbox', { name: 'Lesson' })).toBeNull();
        fireEvent.click(group.getByRole('checkbox', { name: 'Solve' }));
        expect(apply).toHaveBeenCalledWith({
            type: 'setCourseSettings',
            settings: { offeredModes: ['read', 'solve', 'lesson'] },
        });
        const allowExport = screen.getByRole('switch', { name: 'Allow PGN export' });
        expect(allowExport).toHaveAccessibleDescription(
            'The Reader hides PGN export and copy tools from students.',
        );
        fireEvent.click(allowExport);
        expect(apply).toHaveBeenCalledWith({
            type: 'setCourseSettings',
            settings: { allowExport: true },
        });
        rerender(<SettingsCard {...props} onDelete={vi.fn()} />);
        expect(screen.getByRole('button', { name: 'Delete course' })).toBeVisible();
    });
});
