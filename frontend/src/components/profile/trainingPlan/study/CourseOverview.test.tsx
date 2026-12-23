import { CourseType, type Course } from '@/database/course';
import { renderWithIntl } from '@/i18n/intl.test';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { concatBooks, courseBook, itemsOf } from './book';
import { CourseOverview } from './CourseOverview';
import { cohortCourse, user } from './overviewFixtures';
import type { StudySource } from './useStudy';

let viewer = user({});
vi.mock('@/auth/Auth', () => ({ useAuth: () => ({ user: viewer }) }));
vi.mock('@/hooks/useRouter', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/components/navigation/Link', async () => ({
    Link: (await import('react')).forwardRef<HTMLAnchorElement, React.ComponentProps<'a'>>(
        (props, ref) => <a {...props} ref={ref} />,
    ),
}));
vi.mock('./bookview/shared', () => ({ Position: () => null }));
afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    viewer = user({});
});

const task = { kind: 'task', taskId: 'task' } as const;

function show(courses: Course[], source: StudySource = task) {
    const books = courses.map(courseBook);
    const book = books.length === 1 ? books[0] : concatBooks('Assigned course', books);
    const current = itemsOf(book)[0];
    const path =
        source.kind === 'task'
            ? `/study/${source.taskId}`
            : `/study/course/${source.courseType}/${source.courseId}`;
    const readerHref = (key: string) => path + '?item=' + encodeURIComponent(key);
    const study = { courses, book, current, workedOn: new Set<string>() };
    renderWithIntl(<CourseOverview study={study} source={source} readerHref={readerHref} />);
    return { current, readerUrl: readerHref(current.key) };
}

describe('the Contents frame', () => {
    it('links back to Reader and hides Manage from a member reading a Dojo course', () => {
        show([cohortCourse]);
        expect(screen.getByRole('link', { name: 'Reader' })).toHaveAttribute('href', '/study');
        expect(screen.queryByRole('link', { name: 'Manage' })).toBeNull();
    });

    it('manages the part that owns the cover and About even when every chapter is in a later part', () => {
        viewer = user({ isAdmin: true });
        const first: Course = {
            ...cohortCourse,
            id: 'part-1',
            chapters: [],
            coverUrl: '/first.png',
            about: [{ key: 'introduction', text: 'Guide from the empty first part.' }],
        };
        const later: Course = {
            ...cohortCourse,
            id: 'part-2',
            coverUrl: '/later.png',
            about: [{ key: 'introduction', text: 'Guide from the second part.' }],
        };
        const { current, readerUrl } = show([first, later]);
        expect(screen.getByRole('link', { name: 'Manage' })).toHaveAttribute(
            'href',
            '/study/course/STUDY/part-1/manage?task=task',
        );
        expect(screen.getByRole('presentation')).toHaveAttribute('src', '/first.png');
        expect(screen.getByText('Guide from the empty first part.')).toBeVisible();
        expect(screen.queryByText('Guide from the second part.')).toBeNull();
        expect(screen.getByRole('link', { name: 'Start · ' + current.name })).toHaveAttribute(
            'href',
            readerUrl,
        );
    });

    it.each(['admins', 'subscribers'])('keeps Start for the owner with %s', (setting) => {
        vi.stubEnv('NEXT_PUBLIC_MEMBER_COURSES', setting);
        const personal = {
            ...cohortCourse,
            type: CourseType.Member,
            id: 'student.workbook',
            owner: 'student',
        };
        const { current, readerUrl } = show([personal], {
            kind: 'course',
            courseType: 'MEMBER',
            courseId: personal.id,
        });
        expect(screen.getByText('Personal course')).toBeVisible();
        const manage = screen.queryByRole('link', { name: 'Manage' });
        if (setting === 'subscribers') {
            expect(manage).toHaveAttribute('href', '/study/course/MEMBER/student.workbook/manage');
        } else {
            expect(manage).toBeNull();
        }
        expect(screen.getByRole('link', { name: 'Start · ' + current.name })).toHaveAttribute(
            'href',
            readerUrl,
        );
        expect(screen.queryByRole('progressbar')).toBeNull();
    });

    it('names the browsed cohort and offers Read without personal progress', () => {
        const { current, readerUrl } = show([cohortCourse], { ...task, cohort: '2400+' });
        expect(screen.getByText('Cohort 2400+')).toBeVisible();
        expect(screen.getByRole('link', { name: 'Read · ' + current.name })).toHaveAttribute(
            'href',
            readerUrl,
        );
        expect(screen.queryByRole('progressbar')).toBeNull();
    });
});
