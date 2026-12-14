import { Course, CourseModuleType, CourseStatus, CourseType } from '@/database/course';
import { Requirement, RequirementStatus } from '@/database/requirement';
import { ALL_COHORTS } from '@/database/user';
import { renderWithIntl } from '@/i18n/intl.test';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StudyCoursesPage from './page';

const api = vi.hoisted(() => ({
    listCourses: vi.fn(),
    listRequirements: vi.fn(),
    getCourse:
        vi.fn<
            (
                type: CourseType,
                id: string,
            ) => Promise<{ data: { course: Course; isBlocked: boolean } }>
        >(),
    setCourse: vi.fn<(course: Course) => Promise<{ data: Course }>>(),
    listMemberCoursePage: vi.fn(),
    push: vi.fn(),
}));
vi.mock('@/api/Api', () => ({ useApi: () => api }));
vi.mock('@/api/courseApi', async (load) => ({
    ...(await load<object>()),
    listMemberCoursePage: api.listMemberCoursePage,
}));
vi.mock('@/auth/Auth', () => ({
    useAuth: () => ({ user: { username: 'admin', isAdmin: true } }),
}));
vi.mock('@/hooks/useRouter', () => ({ useRouter: () => ({ push: api.push }) }));
vi.mock('@/components/navigation/Link', () => ({
    Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
        <a href={href}>{children}</a>
    ),
}));

const draft: Course = {
    type: CourseType.Study,
    id: 'draft',
    name: 'Alpha',
    status: CourseStatus.Draft,
    owner: 'admin',
    ownerDisplayName: 'Admin',
    stripeId: '',
    description: 'A study',
    includedWithSubscription: true,
    availableForFreeUsers: false,
    color: 'None',
    cohorts: [],
    cohortRange: '',
    kind: 'lesson',
    chapters: [
        {
            name: 'Section',
            modules: [
                {
                    id: 'first',
                    name: '',
                    description: '',
                    postscript: '',
                    coach: '',
                    type: CourseModuleType.PgnViewer,
                    boardOrientation: 'white',
                    pgns: ['1. e4 *', '1. d4 *'],
                },
            ],
        },
    ],
};
const published = {
    ...draft,
    id: 'legacy',
    name: 'Bravo',
    kind: undefined,
    status: undefined,
    chapters: [],
};

function task(
    id: string,
    name: string,
    counts: Requirement['counts'],
    courseIds: string[],
    sortPriority = '1',
) {
    return {
        id,
        name,
        counts,
        status: RequirementStatus.Active,
        sortPriority,
        material: courseIds.map((courseId) => ({
            kind: 'COURSE' as const,
            courseType: CourseType.Study,
            courseId,
        })),
    };
}

function orderedNames() {
    return screen
        .getAllByRole('row')
        .slice(1)
        .map((element) => within(element).getAllByRole('gridcell')[0].textContent);
}

function row(name: string) {
    const element = screen.getByText(name).closest<HTMLElement>('[role="row"]');
    if (!element) throw new Error('Missing row for ' + name);
    return within(element);
}

function select(label: string, option: string) {
    fireEvent.mouseDown(screen.getByRole('combobox', { name: label }));
    fireEvent.click(screen.getByRole('option', { name: option }));
}

describe('Study course administration', () => {
    beforeEach(() => {
        vi.resetAllMocks();
        api.listRequirements.mockResolvedValue([]);
        api.listCourses.mockResolvedValue(
            [draft, published].map(({ id, type, status, name }) => ({ id, type, status, name })),
        );
        api.getCourse.mockImplementation((_type, id) =>
            Promise.resolve({
                data: { course: id === 'draft' ? draft : published, isBlocked: false },
            }),
        );
        api.setCourse.mockImplementation((course) =>
            Promise.resolve({
                data: { ...course, revision: 'saved' },
            }),
        );
    });
    afterEach(cleanup);

    it('keeps the cover in the name cell before and after the details load', async () => {
        const coverUrl = 'https://pictures.example/edition-2.webp';
        api.listCourses.mockResolvedValue([{ ...draft, coverUrl }]);
        const details = Promise.withResolvers<Awaited<ReturnType<typeof api.getCourse>>>();
        api.getCourse.mockReturnValue(details.promise);
        renderWithIntl(<StudyCoursesPage />);
        await screen.findByText('Alpha');
        expect(row('Alpha').getByAltText('')).toHaveAttribute('src', coverUrl);
        details.resolve({ data: { course: { ...draft, coverUrl }, isBlocked: false } });
        await screen.findByText('Lesson');
        expect(row('Alpha').getByAltText('')).toHaveAttribute('src', coverUrl);
    });

    it('shows the active tasks and their cohorts, and distinguishes courses with no task', async () => {
        const lower = task(
            'lower',
            'Workbook through {{count}}',
            { '900-1000': 0, '1100-1200': 30 },
            ['draft', 'draft'],
        );
        api.listRequirements.mockResolvedValue([
            lower,
            task('upper', 'Master games', { '2400+': 4 }, ['draft']),
            {
                ...lower,
                id: 'archived',
                name: 'Archived task',
                status: RequirementStatus.Archived,
                material: [{ kind: 'COURSE', courseType: 'STUDY', courseId: 'legacy' }],
            },
            {
                ...lower,
                id: 'other-type',
                name: 'A catalogue task',
                material: [
                    { kind: 'COURSE', courseType: 'OPENING', courseId: 'legacy' },
                    { kind: 'DIRECTORY', directoryId: 'legacy', owner: 'admin' },
                ],
            },
        ]);
        renderWithIntl(<StudyCoursesPage />);
        await screen.findByText('Lesson');
        expect(screen.getByRole('heading', { name: 'Courses for Reader' })).toBeVisible();
        expect(screen.getByText(/seed script/i)).toBeVisible();
        expect(screen.getByRole('combobox', { name: 'Cohort' })).toHaveTextContent('All cohorts');
        expect(row('Alpha').getByText('Workbook through 0–30')).toBeVisible();
        expect(row('Alpha').getByText('Master games')).toBeVisible();
        expect(row('Alpha').getByText(/900-1000.*1100-1200.*2400\+/)).toBeVisible();
        expect(row('Bravo').getByText('No task')).toBeVisible();
        select('Cohort', 'No task');
        expect(screen.queryByText('Alpha')).toBeNull();
        expect(row('Bravo').getByRole('link', { name: 'Manage' })).toBeVisible();
    });

    it('lists each course at its first appearance for the selected cohort and reads tasks once', async () => {
        api.listRequirements.mockResolvedValue([
            task(
                'later',
                'Workbook through {{count}}',
                { '900-1000': 2, '1100-1200': 4 },
                ['legacy', 'draft'],
                '3',
            ),
            task('early', 'Early training', { '1100-1200': 0 }, ['draft'], '1'),
        ]);
        renderWithIntl(
            <StrictMode>
                <StudyCoursesPage />
            </StrictMode>,
        );
        await screen.findByText('Lesson');
        fireEvent.click(screen.getByRole('columnheader', { name: /^Name/ }));
        select('Cohort', '900-1000');
        expect(orderedNames()).toEqual(['Bravo', 'Alpha']);
        expect(row('Alpha').getByText('Workbook through 2')).toBeVisible();
        expect(screen.queryByText('Early training')).toBeNull();
        select('Cohort', '1100-1200');
        expect(orderedNames()).toEqual(['Alpha', 'Bravo']);
        expect(row('Alpha').getByText('Workbook through 4')).toBeVisible();
        expect(row('Alpha').getByText('Early training')).toBeVisible();
        fireEvent.click(screen.getByRole('tab', { name: 'Member courses' }));
        expect(screen.queryByRole('combobox', { name: 'Cohort' })).toBeNull();
        fireEvent.click(screen.getByRole('tab', { name: 'Dojo courses' }));
        await screen.findByText('Lesson');
        expect(api.listRequirements.mock.calls).toEqual([[ALL_COHORTS, false]]);
    });

    it('sorts by cohort in rating order and includes a task for all cohorts', async () => {
        api.listRequirements.mockResolvedValue([
            task('upper', 'Advanced book', { '1100-1200': 5 }, ['draft']),
            task('all', 'Everyone reads', { [ALL_COHORTS]: 1 }, ['legacy']),
        ]);
        renderWithIntl(<StudyCoursesPage />);
        await screen.findByText('Lesson');
        const header = screen.getByRole('columnheader', { name: 'Cohorts' });
        fireEvent.click(header);
        await waitFor(() => expect(header).toHaveAttribute('aria-sort', 'ascending'));
        expect(orderedNames()).toEqual(['Bravo', 'Alpha']);
        fireEvent.click(header);
        await waitFor(() => expect(orderedNames()).toEqual(['Alpha', 'Bravo']));
        select('Cohort', '2400+');
        expect(orderedNames()).toEqual(['Bravo']);
        expect(row('Bravo').getByText('Everyone reads')).toBeVisible();
    });

    it('keeps unknown assignments distinct from courses with no task and retries a failed task list', async () => {
        const request = Promise.withResolvers<Requirement[]>();
        api.listRequirements.mockReturnValueOnce(request.promise).mockResolvedValueOnce([]);
        renderWithIntl(<StudyCoursesPage />);
        await screen.findByText('Lesson');
        expect(screen.queryByText('No task')).toBeNull();
        await act(() => {
            request.reject(new Error('Unavailable'));
            return request.promise.catch(() => undefined);
        });
        const warning = await screen.findByRole('alert');
        expect(warning).toHaveTextContent(/task assignments could not be loaded/i);
        expect(screen.queryByText('No task')).toBeNull();
        expect(row('Bravo').getByRole('link', { name: 'Manage' })).toBeVisible();
        fireEvent.click(within(warning).getByRole('button', { name: 'Retry' }));
        await waitFor(() => expect(row('Bravo').getByText('No task')).toBeVisible());
        expect(api.listRequirements).toHaveBeenCalledTimes(2);
    });

    it('lists study summaries with reader chapter counts, legacy audiences and both destinations', async () => {
        renderWithIntl(<StudyCoursesPage />);
        await screen.findByText('Lesson');
        expect(api.listCourses).toHaveBeenCalledWith(CourseType.Study);
        expect(row('Alpha').getByText('2')).toBeVisible();
        expect(row('Alpha').getByText('Editors only')).toBeVisible();
        expect(row('Bravo').getByText('Members')).toBeVisible();
        expect(row('Bravo').getByText('0')).toBeVisible();
        expect(row('Alpha').getByRole('link', { name: 'Manage' })).toHaveAttribute(
            'href',
            '/study/course/STUDY/draft/manage',
        );
        expect(row('Alpha').getByRole('link', { name: 'Read' })).toHaveAttribute(
            'href',
            '/study/course/STUDY/draft',
        );
    });

    it('searches names and combines kind and audience filters', async () => {
        renderWithIntl(<StudyCoursesPage />);
        await screen.findByText('Lesson');
        const search = screen.getByRole('textbox', { name: 'Search by name' });
        fireEvent.change(search, { target: { value: 'rAv' } });
        expect(screen.queryByText('Alpha')).toBeNull();
        expect(screen.getByText('Bravo')).toBeVisible();
        fireEvent.change(search, { target: { value: '' } });
        select('Kind', 'Lesson');
        expect(screen.queryByText('Bravo')).toBeNull();
        expect(screen.getByText('Alpha')).toBeVisible();
        select('Who can open it', 'Members');
        expect(screen.queryByText('Alpha')).toBeNull();
    });

    it('keeps both links and marks missing detail when one course cannot load', async () => {
        api.getCourse.mockRejectedValueOnce(new Error('Unavailable'));
        renderWithIntl(<StudyCoursesPage />);
        await screen.findByRole('alert');
        expect(row('Alpha').getByRole('link', { name: 'Manage' })).toBeVisible();
        expect(row('Alpha').queryByText('0')).toBeNull();
        expect(row('Bravo').getByText('0')).toBeVisible();
    });

    it('lists every page for the submitted member and shows private drafts', async () => {
        api.listMemberCoursePage
            .mockResolvedValueOnce({ data: { courses: null, lastEvaluatedKey: 'next' } })
            .mockResolvedValueOnce({
                data: {
                    courses: [
                        {
                            ...draft,
                            type: CourseType.Member,
                            id: 'member.draft',
                            name: 'Private lesson',
                        },
                    ],
                },
            });
        api.getCourse.mockImplementation((type, id) =>
            Promise.resolve({
                data: { course: { ...draft, type, id, name: 'Private lesson' }, isBlocked: false },
            }),
        );
        renderWithIntl(<StudyCoursesPage />);
        fireEvent.click(screen.getByRole('tab', { name: 'Member courses' }));
        expect(api.listMemberCoursePage).not.toHaveBeenCalled();
        fireEvent.change(screen.getByRole('textbox', { name: 'Username' }), {
            target: { value: ' member ' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Find courses' }));
        await screen.findByText('Private lesson');
        expect(api.listMemberCoursePage.mock.calls).toEqual([
            ['member', undefined],
            ['member', 'next'],
        ]);
        expect(row('Private lesson').getByText('Private')).toBeVisible();
        expect(row('Private lesson').getByRole('link', { name: 'Manage' })).toHaveAttribute(
            'href',
            '/study/course/MEMBER/member.draft/manage',
        );
    });

    it('sorts by reader chapter count', async () => {
        renderWithIntl(<StudyCoursesPage />);
        await screen.findByText('Lesson');
        const header = screen.getByRole('columnheader', { name: 'Chapters' });
        fireEvent.click(header);
        await waitFor(() => expect(header).toHaveAttribute('aria-sort', 'ascending'));
        const orderedNames = () =>
            screen
                .getAllByRole('row')
                .slice(1)
                .map((element) => within(element).getByText(/^(Alpha|Bravo)$/).textContent);
        expect(orderedNames()).toEqual(['Bravo', 'Alpha']);
        fireEvent.click(header);
        await waitFor(() => expect(orderedNames()).toEqual(['Alpha', 'Bravo']));
    });

    it('keeps the latest username lookup when earlier results arrive late', async () => {
        const first = Promise.withResolvers<{ data: { courses: Course[] } }>();
        api.listMemberCoursePage.mockReturnValueOnce(first.promise).mockResolvedValueOnce({
            data: {
                courses: [
                    { ...draft, type: CourseType.Member, id: 'current.draft', name: 'Current' },
                ],
            },
        });
        api.getCourse.mockImplementation((type, id) =>
            Promise.resolve({
                data: { course: { ...draft, type, id, name: 'Current' }, isBlocked: false },
            }),
        );
        renderWithIntl(<StudyCoursesPage />);
        fireEvent.click(screen.getByRole('tab', { name: 'Member courses' }));
        const username = screen.getByRole('textbox', { name: 'Username' });
        for (const value of ['first', 'current']) {
            fireEvent.change(username, { target: { value } });
            fireEvent.click(screen.getByRole('button', { name: 'Find courses' }));
        }
        await screen.findByText('Current');
        await act(async () => {
            first.resolve({
                data: {
                    courses: [
                        { ...draft, type: CourseType.Member, id: 'first.draft', name: 'Earlier' },
                    ],
                },
            });
            await first.promise;
        });
        expect(screen.queryByText('Earlier')).toBeNull();
        expect(row('Current').getByRole('link', { name: 'Manage' })).toHaveAttribute(
            'href',
            '/study/course/MEMBER/current.draft/manage',
        );
        expect(api.getCourse).not.toHaveBeenCalledWith(CourseType.Member, 'first.draft');
    });

    it('requires a name and saves a draft Dojo course at its management URL', async () => {
        renderWithIntl(<StudyCoursesPage />);
        fireEvent.click(screen.getByRole('button', { name: 'New course' }));
        const dialog = within(screen.getByRole('dialog'));
        const field = dialog.getByRole('textbox', { name: 'Course name' });
        const create = dialog.getByRole('button', { name: 'Create' });
        fireEvent.change(field, { target: { value: '   ' } });
        expect(create).toBeDisabled();
        expect(api.setCourse).not.toHaveBeenCalled();
        fireEvent.change(field, { target: { value: '  New lessons  ' } });
        fireEvent.click(create);
        await waitFor(() => expect(api.setCourse).toHaveBeenCalledTimes(1));
        const [saved] = api.setCourse.mock.calls[0];
        expect(saved).toMatchObject({
            type: CourseType.Study,
            name: 'New lessons',
            status: CourseStatus.Draft,
            description: 'New lessons',
        });
        expect(api.push).toHaveBeenCalledWith(`/study/course/STUDY/${saved.id}/manage`);
    });
});
