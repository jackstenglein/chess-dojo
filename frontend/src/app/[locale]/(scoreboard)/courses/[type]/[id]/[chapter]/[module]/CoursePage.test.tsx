import { polgarPart1 } from '@/components/profile/trainingPlan/study/overviewFixtures';
import { Course, CourseModule, CourseType } from '@/database/course';
import { renderWithIntl } from '@/i18n/intl.test';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CoursePage } from './CoursePage';

const mocks = vi.hoisted(() => ({ course: undefined as Course | undefined, module: vi.fn() }));
vi.mock('@/api/Request', async (original) => ({
    ...(await original<object>()),
    useRequest: () => ({
        data: { course: mocks.course },
        isSent: () => true,
        isLoading: () => false,
    }),
    RequestSnackbar: () => null,
}));
vi.mock('@/hooks/useNextSearchParams', () => ({
    useNextSearchParams: () => ({ searchParams: new URLSearchParams() }),
}));
vi.mock('@/coep/syncCrossOriginIsolation', () => ({ useCoepMode: () => undefined }));
vi.mock('next/navigation', async (original) => ({
    ...(await original<object>()),
    usePathname: () => '/courses/STUDY/polgar-1/0/1',
}));
vi.mock('./Module', () => ({
    default: ({ module }: { module: CourseModule }) => {
        mocks.module();
        return <div data-testid='legacy-module'>{module.name}</div>;
    },
}));
vi.mock('./Contents', () => ({ default: () => null }));

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

function open(course: Course) {
    mocks.course = course;
    return renderWithIntl(
        <CoursePage params={{ type: course.type, id: course.id, chapter: '0', module: '1' }} />,
    );
}

describe('old links to course modules', () => {
    it.each([{ offeredModes: ['solve'] }, { offeredModes: [] }, { allowExport: true }])(
        'redirects a configured study before mounting its module (%o)',
        (settings) => {
            expect(() => open({ ...polgarPart1, ...settings })).toThrow('NEXT_REDIRECT');
            expect(mocks.module).not.toHaveBeenCalled();
        },
    );

    it('keeps the bookmarked module of a study with neither setting', () => {
        open(polgarPart1);
        expect(screen.getByTestId('legacy-module')).toHaveTextContent('Problem 308');
    });

    it('keeps catalogue courses in the old viewer', () => {
        open({ ...polgarPart1, type: CourseType.Opening, allowExport: true });
        expect(screen.getByTestId('legacy-module')).toHaveTextContent('Problem 308');
    });
});
