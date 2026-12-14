import { listAdminCourses } from '@/api/courseApi';
import { Course, CourseType } from '@/database/course';
import { renderWithIntl } from '@/i18n/intl.test';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import AdminCourseListPage from './page';

vi.mock('@/api/courseApi', () => ({ listAdminCourses: vi.fn() }));
vi.mock('@/components/navigation/Link', () => ({
    Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
        <a href={href}>{children}</a>
    ),
}));

const study: Course = {
    type: CourseType.Study,
    id: 'workbook',
    name: 'Study workbook',
    owner: 'dojo',
    ownerDisplayName: 'Dojo',
    stripeId: '',
    description: '',
    color: 'None',
    cohorts: [],
    cohortRange: '',
    includedWithSubscription: true,
    availableForFreeUsers: false,
    chapters: [],
};

afterEach(cleanup);

it('lists the other course groups in order and directs study courses to the Reader', async () => {
    vi.mocked(listAdminCourses).mockResolvedValueOnce([
        { ...study, type: CourseType.Workshop, id: 'tactics', name: 'Tactics' },
        study,
        { ...study, type: CourseType.Opening, id: 'italian', name: 'Italian game' },
    ]);
    renderWithIntl(<AdminCourseListPage />);

    expect(await screen.findByRole('link', { name: /Italian game/ })).toHaveAttribute(
        'href',
        '/admin/courses/OPENING/italian',
    );
    expect(screen.getByRole('link', { name: /Tactics/ })).toHaveAttribute(
        'href',
        '/admin/courses/WORKSHOP/tactics',
    );
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
        'Opening',
        'Workshop',
    ]);
    expect(screen.queryByText(study.name)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Courses for Reader' })).toHaveAttribute(
        'href',
        '/admin/courses/study',
    );
    expect(screen.getByText(/Manage study courses in/)).toHaveTextContent(
        'Manage study courses in Courses for Reader.',
    );
});

it('shows the catalogue empty state and Reader link when all courses are studies', async () => {
    vi.mocked(listAdminCourses).mockResolvedValueOnce([study]);
    renderWithIntl(<AdminCourseListPage />);

    expect(await screen.findByText('No courses yet.')).toBeVisible();
    expect(screen.queryByText(study.name)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Courses for Reader' })).toHaveAttribute(
        'href',
        '/admin/courses/study',
    );
});
