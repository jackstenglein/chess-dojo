import { renderWithIntl } from '@/i18n/intl.test';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { CourseAbout } from './CourseAbout';

afterEach(cleanup);

it('shows only the fields the author filled and preserves the order of learning goals', () => {
    renderWithIntl(
        <CourseAbout
            about={[
                { key: 'outcomes', outcomes: ['Find the check', 'Verify the escape squares'] },
                {
                    key: 'references',
                    references: [{ label: 'Workbook', url: 'https://example.org/workbook' }],
                },
            ]}
        />,
    );
    expect(
        screen
            .getAllByRole('listitem')
            .map((li) => li.textContent)
            .filter((text) => text !== 'Workbook'),
    ).toEqual(['Find the check', 'Verify the escape squares']);
    expect(screen.getByRole('link', { name: 'Workbook' })).toHaveAttribute(
        'href',
        'https://example.org/workbook',
    );
    expect(screen.queryByText('Who it is for')).toBeNull();
});

it('hides an empty template and leaves unsupported source links as plain text', () => {
    const { rerender } = renderWithIntl(
        <CourseAbout
            about={[
                { key: 'introduction', text: ' ' },
                { key: 'outcomes', outcomes: [] },
            ]}
        />,
    );
    expect(screen.queryByRole('heading')).toBeNull();
    rerender(
        <CourseAbout
            about={[
                {
                    key: 'references',
                    references: [{ label: 'Workbook', url: 'ftp://example.org/file' }],
                },
            ]}
        />,
    );
    expect(screen.getByText('Workbook')).toBeVisible();
    expect(screen.queryByRole('link')).toBeNull();
});
