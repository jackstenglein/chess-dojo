import { renderWithIntl } from '@/i18n/intl.test';
import { fireEvent, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { readCourse } from '../courseEditor';
import { cohortCourse } from '../overviewFixtures';
import { ContentPreview } from './ContentPreview';
import { SettingsPreview } from './SettingsPreview';

it('browses nonempty sections, opens the chosen chapter and follows the editor', () => {
    const outline = readCourse({ ...cohortCourse, defaultMode: 'lesson' });
    const [opening, empty, ending] = outline.sections;
    opening.name = 'Part I: Openings';
    ending.name = 'Part II: Endings';
    empty.items = [];
    outline.sections = [opening, empty, ending];
    const first = opening.items[0];
    const last = ending.items[0];
    first.title = 'Opera Game';
    last.title = 'Rook Mate';
    const onOpenItem = vi.fn();
    const props = { outline, onOpenItem };
    const { rerender } = renderWithIntl(<ContentPreview {...props} />);
    const picker = screen.getByRole('combobox', { name: 'Section 1 of 2' });
    expect(picker).toHaveTextContent('1. Openings');
    expect(screen.getByText('Lesson')).toBeVisible();
    expect(screen.getByText('White')).toBeVisible();
    fireEvent.mouseDown(picker);
    fireEvent.click(screen.getByRole('option', { name: '2. Endings' }));
    expect(screen.queryByRole('button', { name: /Opera Game/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Rook Mate/ }));
    expect(onOpenItem).toHaveBeenCalledWith(last.id);
    rerender(<ContentPreview {...props} activeItem={first.id} />);
    expect(screen.getByRole('button', { name: /Opera Game/ })).toHaveAttribute(
        'aria-current',
        'true',
    );
});

it('shows course permissions and live milestone drafts beyond the compact list', () => {
    const outline = readCourse({ ...cohortCourse, offeredModes: ['book'], allowExport: true });
    outline.settings.milestoneMode = 'chapter';
    const item = outline.sections[4].items[0];
    item.milestone = { description: 'Stored instructions', tasks: 'Find the mate.' };
    const change = vi.fn();
    const { rerender } = renderWithIntl(
        <SettingsPreview outline={outline} draftFor={() => ({ change })} />,
    );
    expect(screen.getByText('Book')).toBeVisible();
    expect(screen.getByText('Members')).toBeVisible();
    expect(screen.getByText(/Students can export/)).toBeVisible();
    expect(screen.queryByText('Stored instructions')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Read more' }));
    expect(screen.getByText('Stored instructions')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Show less' }));
    rerender(
        <SettingsPreview
            outline={outline}
            draftFor={(target, field) => ({
                text:
                    'item' in target && target.item === item.id && field === 'description'
                        ? 'New instructions'
                        : undefined,
                change,
            })}
        />,
    );
    expect(screen.getByText('New instructions')).toBeVisible();
    expect(screen.getByText('Find the mate.')).toBeVisible();
    expect(screen.queryByText('Stored instructions')).toBeNull();
    expect(change).not.toHaveBeenCalled();
});
