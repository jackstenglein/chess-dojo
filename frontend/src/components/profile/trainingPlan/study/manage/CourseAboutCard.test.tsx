import { renderWithIntl } from '@/i18n/intl.test';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CourseEditor, CourseOutline, EditOp } from '../courseEditor';
import { type AboutDraftKey } from './CourseAboutCard';
import { CourseProfile } from './CourseProfile';

afterEach(cleanup);

const outline: CourseOutline = {
    family: 'personal',
    owner: 'author',
    ref: { type: 'MEMBER', id: 'endgames' },
    settings: {
        name: 'Endgames',
        kind: 'endgame',
        audience: 'editors',
        allowExport: false,
        about: [
            { key: 'introduction', text: 'Study the rook ending.' },
            { key: 'outcomes', title: 'Goals', outcomes: ['Recognize opposition.'] },
            { key: 'whenToCheck', text: 'Check after two minutes.', hidden: true },
        ],
    },
    sections: [],
    size: { bytes: 100, limit: 1000 },
    coverUrl: '/endgame.jpg',
};

type Drafts = Partial<Record<'name' | AboutDraftKey, string>>;
function Profile({
    page = 'contents',
    initial = {},
    save = () => true,
    editable = true,
    setCover = vi.fn(),
}: {
    page?: 'profile' | 'contents';
    initial?: Drafts;
    save?: (op: EditOp) => boolean;
    editable?: boolean;
    setCover?: CourseEditor['setCover'];
}) {
    const [drafts, setDrafts] = useState(initial);
    const [pendingCover, setPendingCover] = useState<string | null>();
    return (
        <CourseProfile
            outline={outline}
            page={page}
            expanded={false}
            onExpand={vi.fn()}
            pendingCover={pendingCover}
            setPendingCover={setPendingCover}
            draftFor={(key) => ({
                text: drafts[key],
                change: (text) => setDrafts((previous) => ({ ...previous, [key]: text })),
            })}
            commitField={save}
            apply={vi.fn()}
            setCover={editable ? setCover : undefined}
        />
    );
}

const preview = () => within(screen.getByRole('region', { name: 'Live preview' }));

describe('Course overview', () => {
    it('previews the title and introduction while typing and restores the original on Escape', () => {
        const save = vi.fn(() => true);
        const { rerender } = renderWithIntl(<Profile page='profile' save={save} />);
        const name = screen.getByRole('textbox', { name: 'Course title' });

        expect(preview().getByRole('presentation')).toHaveAttribute('src', '/endgame.jpg');
        expect(preview().getByText('Endgames')).toBeVisible();

        fireEvent.change(name, { target: { value: 'Pawn endings' } });

        expect(preview().getByText('Pawn endings')).toBeVisible();

        expect(save).not.toHaveBeenCalled();
        fireEvent.keyDown(name, { key: 'Escape' });
        expect(preview().getByText('Endgames')).toBeVisible();
        rerender(<Profile save={save} />);
        const intro = screen.getByRole('textbox', { name: 'Introduction' });
        expect(preview().getByText('Study the rook ending.')).toBeVisible();
        fireEvent.change(intro, { target: { value: 'Find the winning move.' } });
        expect(preview().getByText('Find the winning move.')).toBeVisible();
        fireEvent.blur(intro);
        expect(save).toHaveBeenCalledWith({
            type: 'setCourseAboutField',
            field: { key: 'introduction', text: 'Find the winning move.' },
        });
    });

    it('previews visible answers and their titles even when additional fields are collapsed', () => {
        renderWithIntl(<Profile />);
        const more = screen.getByRole('button', { name: 'Additional fields' });
        expect(more).toHaveAttribute('aria-expanded', 'false');
        expect(preview().getByRole('heading', { name: 'Goals' })).toBeVisible();
        expect(preview().getByText('Recognize opposition.')).toBeVisible();
        expect(preview().queryByText('Check after two minutes.')).toBeNull();
        fireEvent.click(more);
        expect(screen.getByDisplayValue('Check after two minutes.')).toBeVisible();
        const field = screen.getByDisplayValue('Recognize opposition.');
        fireEvent.change(field, { target: { value: 'Know when to trade.' } });
        expect(preview().getByText('Know when to trade.')).toBeVisible();
        expect(preview().queryByText('Recognize opposition.')).toBeNull();
    });

    it('keeps a rejected reference visible and never links to an invalid draft URL', () => {
        renderWithIntl(
            <Profile
                initial={{ 'reference.0.label': 'Workbook', 'reference.0.url': 'ftp://invalid' }}
            />,
        );
        const input = screen.getByRole('textbox', { name: 'Link 1 (optional)' });
        expect(input).toHaveAttribute('aria-invalid', 'true');
        expect(input).toHaveValue('ftp://invalid');
        expect(preview().getByText('Workbook')).toBeVisible();
        expect(preview().queryByRole('link')).toBeNull();
        fireEvent.change(input, { target: { value: 'https://example.org/study' } });
        expect(preview().getByRole('link', { name: 'Workbook' })).toHaveAttribute(
            'href',
            'https://example.org/study',
        );
    });

    it('previews the pending cover change and restores the original if discarded', async () => {
        renderWithIntl(<Profile page='profile' setCover={() => Promise.resolve('unavailable')} />);
        fireEvent.click(screen.getByRole('button', { name: 'Remove cover' }));
        const discard = await screen.findByRole('button', { name: 'Discard change' });
        expect(preview().getByRole('presentation')).toHaveAttribute(
            'src',
            '/static/course-covers/endgame.svg',
        );
        fireEvent.click(discard);
        expect(preview().getByRole('presentation')).toHaveAttribute('src', '/endgame.jpg');
    });

    it('keeps title and type editable for admins without cover or About permissions', () => {
        const { rerender } = renderWithIntl(<Profile page='profile' editable={false} />);
        expect(screen.getByRole('textbox', { name: 'Course title' })).toBeEnabled();
        expect(screen.getByRole('combobox', { name: 'Course type' })).toBeEnabled();
        expect(screen.queryByRole('button', { name: 'Replace cover' })).toBeNull();
        rerender(<Profile editable={false} />);
        expect(screen.queryByRole('textbox', { name: 'Introduction' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Additional fields' })).toBeNull();
        expect(preview().getByText('Study the rook ending.')).toBeVisible();
    });
});
