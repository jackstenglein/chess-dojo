import { User } from '@/database/user';
import { renderWithIntl } from '@/i18n/intl.test';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { courseBook } from './book';
import { allowSubscriberCourses } from './courseEditor/testing/memberCourses';
import {
    cohortBook,
    cohortCourse,
    courses,
    member,
    memberAt1000,
    memberEntries,
    najdorfTask,
    polgarPart1,
    polgarPart2,
    polgarTask,
    requirements,
    user,
} from './overviewFixtures';
import { ReaderPage } from './ReaderPage';
import { resetCourseStore, testCourseStore } from './testCourseStore';
import { YoursBlock } from './YoursBlock';

const mocks = vi.hoisted(() => ({
    api: { listAllCourses: vi.fn(), listUserTimeline: vi.fn(), getCourse: vi.fn() },
    auth: { user: undefined as User | undefined, status: 'Authenticated' },
    requirements: [] as unknown[],
    editor: vi.fn(),
    listMemberCoursePage: vi.fn(),
}));

vi.mock('./courseEditor', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    courseStore: (await import('./testCourseStore')).testCourseStore,
}));
vi.mock('@/api/Api', () => ({ useApi: () => mocks.api }));
vi.mock('@/api/courseApi', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    listMemberCoursePage: mocks.listMemberCoursePage,
}));
vi.mock('@/hooks/useRouter', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/auth/Auth', () => ({
    AuthStatus: { Loading: 'Loading', Authenticated: 'Authenticated' },
    useAuth: () => mocks.auth,
}));
vi.mock('@/api/cache/Cache', () => ({
    useCache: () => ({ requirements: { isFetched: () => true } }),
}));
vi.mock('@/api/cache/requirements', () => ({
    useRequirements: () => ({
        requirements: mocks.requirements,
        request: { isSent: () => true, isLoading: () => false, isFailure: () => false },
    }),
}));
vi.mock('@/loading/LoadingPage', () => ({ default: () => <div data-testid='loading' /> }));
vi.mock('@/components/navigation/Link', () => ({
    Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
        <a href={href} {...rest}>
            {children}
        </a>
    ),
}));
vi.mock('@/components/profile/trainingPlan/CustomTaskEditor', () => ({
    default: (props: { open: boolean; initialName?: string; initialMaterial?: unknown }) => {
        mocks.editor(props);
        return props.open ? <div data-testid='editor'>{props.initialName}</div> : null;
    },
}));

describe('ReaderPage', () => {
    const [cohortTask] = requirements.filter((task) => task.counts[member.dojoCohort]);

    beforeEach(() => {
        resetCourseStore();
        mocks.auth.user = member;
        mocks.requirements = requirements;
        mocks.api.listAllCourses.mockReset().mockResolvedValue(courses);
        mocks.api.listUserTimeline
            .mockReset()
            .mockResolvedValue({ entries: memberEntries, lastEvaluatedKey: '' });
        mocks.api.getCourse.mockReset().mockImplementation((_type: string, id: string) =>
            Promise.resolve({
                data: {
                    course:
                        id === 'polgar-1'
                            ? polgarPart1
                            : id === 'polgar-2'
                              ? polgarPart2
                              : cohortCourse,
                },
            }),
        );
        mocks.listMemberCoursePage.mockReset().mockResolvedValue({ data: { courses: null } });
        mocks.editor.mockReset();
    });

    afterEach(() => {
        cleanup();
    });

    async function renderReader() {
        renderWithIntl(<ReaderPage />);
        await screen.findByTestId('reader-page');
    }

    it.each([false, true])(
        'starts with the training plan and omits the switch and admin shortcut (admin %s)',
        async (isAdmin) => {
            mocks.auth.user = { ...member, isAdmin };
            await renderReader();
            const headings = screen.getAllByRole('heading');
            expect(headings[0]).toHaveTextContent('From your training plan');
            expect(headings[1]).toHaveTextContent('Study Master Games');
            expect(screen.queryByRole('link', { name: 'Courses for Reader' })).toBeNull();
            expect(screen.queryByRole('combobox', { name: 'Cohort' })).toBeNull();
        },
    );

    it('shows the own courses to admins only, marked as a preview', async () => {
        await renderReader();
        expect(screen.queryByTestId('reader-my-courses')).toBeNull();
        expect(mocks.listMemberCoursePage).not.toHaveBeenCalled();
        cleanup();

        mocks.auth.user = { ...member, isAdmin: true };
        await renderReader();
        const block = await screen.findByTestId('reader-my-courses');
        expect(within(block).getByTestId('reader-admin-preview').textContent).toBe('Admin preview');
    });

    it('shows the own courses to every member, without the preview mark, once they are open', async () => {
        const restore = allowSubscriberCourses();
        try {
            await renderReader();
            const block = await screen.findByTestId('reader-my-courses');
            expect(within(block).queryByTestId('reader-admin-preview')).toBeNull();
        } finally {
            restore();
        }
    });

    it('uses only summaries on both visits to a list of ordinary and paid courses', async () => {
        const rows = Array.from({ length: 10 }, (_, index) => ({
            course: { ...courses[0], id: String(index) },
            inCohort: true,
        }));
        mocks.api.getCourse.mockImplementation((_type, id) =>
            Promise.resolve({
                data: { course: rows[Number(id)].course, isBlocked: Number(id) < 3 },
            }),
        );
        const list = (
            <YoursBlock studies={[]} courses={rows} onNewStudy={vi.fn()} onAddToPlan={vi.fn()} />
        );
        const first = renderWithIntl(list);
        expect(await screen.findAllByTestId('reader-course-row')).toHaveLength(10);
        first.unmount();
        renderWithIntl(list);
        expect(await screen.findAllByTestId('reader-course-row')).toHaveLength(10);
        expect(mocks.api.getCourse).toHaveBeenCalledTimes(0);
    });

    it('keeps the assigned study ahead of more recent personal studies and the catalog', async () => {
        await renderReader();

        const cohort = screen.getByTestId('reader-cohort-study');
        expect(within(cohort).getByText('Study Master Games')).toBeTruthy();
        expect(screen.getByTestId('reader-cohort-count').textContent).toBe('5 of 22 games');
        const nextKey = encodeURIComponent('course:STUDY/study-master-games-1500-1600/m6/0');
        await waitFor(() =>
            expect(screen.getByTestId('reader-continue').getAttribute('href')).toBe(
                `/study/study-1500-1600?item=${nextKey}`,
            ),
        );
        expect(within(cohort).getByText('Master Games 1500-1600')).toBeTruthy();
        expect(within(cohort).getByRole('link', { name: 'Continue · Game 6' })).toBeVisible();
        expect(within(cohort).getByRole('link', { name: 'Contents' })).toHaveAttribute(
            'href',
            `/study/study-1500-1600?view=contents&resume=${nextKey}`,
        );

        expect(screen.getAllByTestId('reader-study-row')).toHaveLength(2);
        expect(screen.getAllByTestId('reader-course-row').map((r) => r.textContent)).toEqual([
            expect.stringContaining('French Defense'),
            expect.stringContaining('Caro Kann'),
        ]);
        expect(screen.getAllByTestId('reader-read')[0].getAttribute('href')).toBe(
            '/study/course/OPENING/french',
        );

        expect(
            screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent),
        ).toEqual(['Study Master Games', 'My studies', 'Dojo courses']);
        expect(screen.getByTestId('reader-page').textContent).not.toMatch(/\$|buy|purchase/i);
    });

    it('explains a plan without Reader material and keeps the catalog separate from empty studies', async () => {
        mocks.auth.user = user({});
        mocks.requirements = [
            { ...cohortTask, material: [] },
            ...requirements.filter((r) => !r.counts[member.dojoCohort]),
        ];
        await renderReader();
        expect(
            screen.getByText('Your training plan has no Reader material for your cohort yet.'),
        ).toBeVisible();
        expect(screen.queryByTestId('reader-cohort-study')).toBeNull();
        const studies = screen.getByRole('region', { name: 'My studies' });
        expect(within(studies).getByTestId('reader-studies-hint')).toBeVisible();
        expect(within(studies).queryByText('French Defense')).toBeNull();
        const catalog = screen.getByRole('region', { name: 'Dojo courses' });
        expect(within(catalog).getByText('French Defense')).toBeVisible();
        fireEvent.click(within(studies).getByRole('button', { name: 'New study' }));
        expect(screen.getByTestId('editor')).toBeVisible();
    });

    it('reads older timeline pages until the last study entry is found', async () => {
        mocks.api.listUserTimeline
            .mockReset()
            .mockImplementation((_owner: string, startKey?: string) =>
                Promise.resolve(
                    startKey
                        ? { entries: [memberEntries[0]], lastEvaluatedKey: '' }
                        : { entries: memberEntries.slice(1), lastEvaluatedKey: 'older' },
                ),
            );
        await renderReader();
        const nextKey = encodeURIComponent('course:STUDY/study-master-games-1500-1600/m6/0');
        await waitFor(() =>
            expect(screen.getByTestId('reader-continue').getAttribute('href')).toBe(
                `/study/study-1500-1600?item=${nextKey}`,
            ),
        );
        expect(mocks.api.listUserTimeline).toHaveBeenCalledTimes(2);
    });

    it('prefetches a shared course once for two cohort tasks', async () => {
        mocks.requirements = [
            cohortTask,
            { ...cohortTask, id: 'second-study', name: 'Second study' },
        ];
        const response = Promise.withResolvers<{ data: { course: typeof cohortCourse } }>();
        mocks.api.getCourse.mockImplementation((_type, id) =>
            id === cohortCourse.id
                ? response.promise
                : Promise.resolve({ data: { course: cohortCourse } }),
        );
        await renderReader();
        expect(
            mocks.api.getCourse.mock.calls.filter(([, id]) => id === cohortCourse.id),
        ).toHaveLength(1);
        expect(
            within(screen.getAllByTestId('reader-cohort-study')[1]).getByRole('link', {
                name: 'Start',
            }),
        ).toHaveAttribute('href', '/study/second-study');
        expect(
            within(screen.getAllByTestId('reader-cohort-study')[0]).getByRole('link', {
                name: 'Continue',
            }),
        ).toHaveAttribute('href', '/study/study-1500-1600');
        await act(async () => {
            response.resolve({ data: { course: cohortCourse } });
            await response.promise;
        });
        expect(screen.getByText('Start · Game 1')).toBeTruthy();
        expect(screen.getByText('Continue · Game 6')).toBeTruthy();
    });

    it('reuses a blocked part when a personal course list arrives after the cohort study', async () => {
        const mine = {
            ...cohortCourse,
            type: 'MEMBER',
            id: 'my-study',
            name: 'Personal course',
            milestoneMode: 'chapter',
            milestoneCount: 6,
        };
        mocks.auth.user = user({
            // Only admins can preview personal courses.
            isAdmin: true,
            customTasks: [
                {
                    ...najdorfTask,
                    name: 'Practice my course',
                    material: [{ kind: 'COURSE', courseType: mine.type, courseId: mine.id }],
                },
            ],
        });
        mocks.requirements = [
            {
                ...cohortTask,
                material: [
                    ...(cohortTask.material ?? []),
                    { kind: 'COURSE', courseType: 'OPENING', courseId: 'paid-part' },
                ],
            },
        ];
        const list = Promise.withResolvers<{ data: { courses: (typeof mine)[] } }>();
        mocks.listMemberCoursePage.mockReturnValue(list.promise);
        mocks.api.getCourse.mockImplementation((_type, id) =>
            Promise.resolve({
                data: {
                    course: id === mine.id ? mine : cohortCourse,
                    isBlocked: id === 'paid-part',
                },
            }),
        );

        await renderReader();
        expect(await screen.findByText('Continue · Game 6')).toBeTruthy();
        await act(async () => {
            list.resolve({ data: { courses: [mine] } });
            await list.promise;
        });
        const row = screen.getByTestId('reader-study-row');
        expect(await within(row).findByText('0 of 6 milestones')).toBeTruthy();
        expect(mocks.listMemberCoursePage).toHaveBeenCalledOnce();
        expect(mocks.api.getCourse.mock.calls.map(([, id]) => String(id))).toEqual([
            cohortCourse.id,
            'paid-part',
            mine.id,
        ]);
    });

    it('keeps the next game in the accessible prefix of a set', async () => {
        mocks.requirements = [
            {
                ...cohortTask,
                material: [
                    ...(cohortTask.material ?? []),
                    { kind: 'COURSE', courseType: 'OPENING', courseId: 'paid-part' },
                ],
            },
        ];
        mocks.api.getCourse.mockImplementation((_type, id) =>
            Promise.resolve({
                data: { course: cohortCourse, isBlocked: id === 'paid-part' },
            }),
        );

        await renderReader();
        const tile = screen.getByTestId('reader-cohort-study');
        await waitFor(() =>
            expect(mocks.api.getCourse).toHaveBeenCalledWith('OPENING', 'paid-part'),
        );
        expect(await within(tile).findByText('Continue · Game 6')).toBeTruthy();
    });

    it('does not fetch an ordinary custom study to discover its milestone mode', async () => {
        await renderReader();
        await screen.findByText('Continue · Game 6');
        expect(mocks.api.getCourse.mock.calls.map(([, id]) => String(id))).not.toContain('najdorf');
    });

    it('counts older marks and opens the first unfinished milestone by key', async () => {
        mocks.requirements = [{ ...cohortTask, progressBarSuffix: 'Pages' }];
        mocks.auth.user = user({});
        const course = {
            ...cohortCourse,
            milestoneMode: 'section',
            chapters: cohortCourse.chapters?.map((section, index) => ({
                ...section,
                milestoneDescription: `Study section ${index + 1}`,
            })),
        };
        mocks.api.getCourse.mockResolvedValue({ data: { course } });
        const items = cohortBook.chapters.map((c) => c.items[0]);
        const firstMark = {
            ...memberEntries[0],
            studyInfo: {
                items: [
                    {
                        key: items[0].key,
                        name: items[0].name,
                        at: memberEntries[0].createdAt,
                        minutes: 1,
                    },
                ],
            },
        };
        mocks.api.listAllCourses.mockResolvedValue([{ ...course, milestoneCount: 6 }]);
        const older = Promise.withResolvers<{ entries: typeof memberEntries }>();
        mocks.api.listUserTimeline.mockImplementation((_user, cursor) =>
            cursor ? older.promise : Promise.resolve({ entries: [], lastEvaluatedKey: 'older' }),
        );
        await renderReader();
        const tile = screen.getByTestId('reader-cohort-study');
        expect(mocks.api.listUserTimeline.mock.calls).toEqual([
            [member.username, undefined],
            [member.username, 'older'],
        ]);
        expect(await within(tile).findByText('6 milestones')).toBeTruthy();
        expect(within(tile).queryByText('Up next')).toBeNull();
        expect(within(tile).queryByText('All milestones complete')).toBeNull();
        await act(async () => {
            older.resolve({ entries: [firstMark, memberEntries[0]] });
            await older.promise;
        });
        expect(await within(tile).findByText('3 of 6 milestones')).toBeTruthy();
        expect(within(tile).getByText('Study section 2')).toBeTruthy();
        expect(within(tile).getByText('0 of 1 chapter studied')).toBeTruthy();
        expect(within(tile).getByTestId('reader-continue').getAttribute('href')).toBe(
            `/study/study-1500-1600?item=${encodeURIComponent(items[1].key)}`,
        );
    });

    it('keeps the authored milestones if the optional older history page fails', async () => {
        mocks.requirements = [cohortTask];
        mocks.auth.user = user({});
        const course = { ...cohortCourse, milestoneMode: 'section', milestoneCount: 6 };
        mocks.api.listAllCourses.mockResolvedValue([course]);
        mocks.api.getCourse.mockResolvedValue({ data: { course } });
        const older = Promise.withResolvers<{ entries: typeof memberEntries }>();
        mocks.api.listUserTimeline
            .mockResolvedValueOnce({
                entries: memberEntries,
                lastEvaluatedKey: 'older',
            })
            .mockReturnValue(older.promise);

        await renderReader();
        const tile = screen.getByTestId('reader-cohort-study');
        expect(await within(tile).findByText('6 milestones')).toBeTruthy();
        await act(async () => {
            older.reject(new Error('unavailable'));
            await older.promise.catch(() => undefined);
        });
        expect(screen.getByTestId('reader-cohort-study')).toContainElement(tile);
        expect(within(tile).getByText('6 milestones')).toBeTruthy();
        expect(within(tile).queryByText('Up next')).toBeNull();
        expect(mocks.api.listUserTimeline).toHaveBeenCalledTimes(2);
    });

    it('keeps earlier history unread when logged pages cannot identify a milestone', async () => {
        mocks.requirements = [{ ...cohortTask, progressBarSuffix: 'Pages' }];
        const course = { ...cohortCourse, milestoneMode: 'chapter' };
        mocks.api.listAllCourses.mockResolvedValue([{ ...course, milestoneCount: 6 }]);
        mocks.api.getCourse.mockResolvedValue({ data: { course } });
        mocks.api.listUserTimeline
            .mockResolvedValueOnce({
                entries: memberEntries,
                lastEvaluatedKey: 'older',
            })
            .mockResolvedValue({ entries: [] });

        await renderReader();
        const tile = screen.getByTestId('reader-cohort-study');
        expect(await within(tile).findByText('6 milestones')).toBeTruthy();
        expect(within(tile).getByText('5 of 22 pages')).toBeTruthy();
        expect(mocks.api.listUserTimeline).toHaveBeenCalledOnce();
    });

    it('updates the milestone card when a saved course changes while the overview is open', async () => {
        mocks.requirements = requirements.filter((r) => r.counts['1500-1600']);
        mocks.auth.user = user({});
        await renderReader();
        const tile = screen.getByTestId('reader-cohort-study');
        await within(tile).findByText('Continue · Game 6');
        mocks.api.getCourse.mockResolvedValue({
            data: {
                course: {
                    ...cohortCourse,
                    revision: 'milestone-save',
                    milestoneMode: 'chapter',
                },
            },
        });
        await testCourseStore.refresh(mocks.api, cohortCourse);
        expect(await within(tile).findByText('2 of 6 milestones')).toBeTruthy();
    });

    it('shows an untracked path on an unassigned course and task marks on a custom study', async () => {
        mocks.api.listAllCourses.mockResolvedValue(
            courses.map((c) =>
                c.id === 'french' || c.id === 'najdorf' ? { ...c, milestoneCount: 6 } : c,
            ),
        );
        mocks.api.getCourse.mockResolvedValue({
            data: { course: { ...cohortCourse, milestoneMode: 'chapter' } },
        });
        await renderReader();
        const row = screen.getAllByTestId('reader-course-row')[0];
        expect(await within(row).findByText('6 milestones')).toBeTruthy();
        expect(mocks.api.getCourse.mock.calls.filter(([, id]) => id === 'french')).toHaveLength(0);
        const custom = screen
            .getAllByTestId('reader-study-row')
            .find((r) => r.textContent?.includes('Najdorf'));
        if (!custom) throw new Error('Missing custom study');
        expect(await within(custom).findByText('0 of 6 milestones')).toBeTruthy();
        const first = cohortBook.chapters[0].items[0];
        expect(
            within(custom).getByRole('link', { name: `Up next: ${first.name}` }),
        ).toHaveAttribute('href', `/study/najdorf-task?item=${encodeURIComponent(first.key)}`);
    });

    it('removes the milestone summary when a listed course becomes unavailable', async () => {
        const course = {
            ...cohortCourse,
            ...courses.find((c) => c.id === 'french'),
            milestoneMode: 'chapter',
        };
        mocks.api.listAllCourses.mockResolvedValue(
            courses.map((c) => (c.id === 'french' ? { ...c, milestoneCount: 6 } : c)),
        );
        mocks.api.getCourse.mockResolvedValue({ data: { course } });
        await renderReader();
        const row = screen.getAllByTestId('reader-course-row')[0];
        expect(await within(row).findByText('6 milestones')).toBeTruthy();
        const error = { isAxiosError: true, response: { status: 404 } };
        mocks.api.getCourse.mockRejectedValue(error);
        await expect(testCourseStore.refresh(mocks.api, course)).rejects.toEqual(error);
        await waitFor(() => expect(within(row).queryByTestId('milestone-strip')).toBeNull());
    });

    it('offers the catalog expansion when every course is outside the cohort', async () => {
        mocks.api.listAllCourses.mockResolvedValue(courses.filter((course) => course.id === 'e4'));
        await renderReader();
        expect(screen.queryByText('No course to read yet.')).toBeNull();
        expect(screen.queryByTestId('reader-course-row')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Show 1 more outside your cohort' }));
        expect(screen.getByText('The Aggressive e4 Repertoire')).toBeVisible();
    });

    it('only shows an empty catalog notice when no courses are available', async () => {
        mocks.api.listAllCourses.mockResolvedValue([]);
        await renderReader();
        expect(screen.getByText('No course to read yet.')).toBeVisible();
        expect(screen.queryByTestId('reader-show-outside')).toBeNull();
    });

    it('keeps courses outside the cohort behind the catalog expansion', async () => {
        await renderReader();
        fireEvent.click(screen.getByTestId('reader-show-outside'));
        expect(screen.getAllByTestId('reader-course-row')).toHaveLength(3);
        expect(screen.getByText('The Aggressive e4 Repertoire')).toBeTruthy();
    });

    it('opens the task editor with the course prefilled from Add to plan', async () => {
        await renderReader();
        const row = screen.getAllByTestId('reader-course-row')[0];
        fireEvent.click(within(row).getByRole('button', { name: 'Add to plan' }));
        await waitFor(() =>
            expect(screen.getByTestId('editor').textContent).toBe('French Defense'),
        );
        expect(mocks.editor).toHaveBeenLastCalledWith(
            expect.objectContaining({
                initialMaterial: { kind: 'COURSE', courseType: 'OPENING', courseId: 'french' },
                initialCategory: 'Opening',
            }),
        );
    });

    describe('a workbook on the plan', () => {
        const polgarCalls = () =>
            mocks.api.getCourse.mock.calls.filter(([, id]) => String(id).startsWith('polgar-'))
                .length;

        it('keeps the ordinary exercise pointer when no part defines milestones', async () => {
            mocks.auth.user = memberAt1000;
            mocks.requirements = [...requirements, polgarTask];
            await renderReader();
            const tile = screen
                .getAllByTestId('reader-cohort-study')
                .find((el) => el.textContent?.includes('Polgar'));
            if (!tile) throw new Error('no Polgar tile');
            expect(within(tile).getByText('114 of 344 exercises')).toBeTruthy();
            expect(within(tile).queryByText('Nothing studied yet')).toBeNull();
            expect(within(tile).getByText('Continue at exercise 421')).toBeTruthy();
            expect(within(tile).getByText('Solve Polgar M2s through Problem 650')).toBeTruthy();
            await waitFor(() => expect(polgarCalls()).toBe(1));
            expect(within(tile).getByTestId('reader-continue').getAttribute('href')).toBe(
                '/study/polgar',
            );
        });

        it('shows the saved course-wide cover from an empty first part while its index entry still has the old cover', async () => {
            mocks.auth.user = memberAt1000;
            mocks.requirements = [polgarTask];
            mocks.api.listAllCourses.mockResolvedValue([
                { ...polgarPart1, coverUrl: '/stale.png' },
                { ...polgarPart2, coverUrl: '/later.png' },
            ]);
            mocks.api.getCourse.mockImplementation((_type, id) =>
                Promise.resolve({
                    data: {
                        course:
                            id === 'polgar-1'
                                ? { ...polgarPart1, chapters: [], coverUrl: '/saved.png' }
                                : polgarPart2,
                    },
                }),
            );
            await renderReader();
            const tile = await screen.findByTestId('reader-cohort-study');
            await waitFor(() =>
                expect(within(tile).getByAltText('')).toHaveAttribute('src', '/saved.png'),
            );
        });

        it('honors out-of-order marks when milestones span both parts of a workbook', async () => {
            const task = { ...polgarTask, counts: { '1000-1100': 650 } };
            const book = courseBook(polgarPart2);
            const late = book.chapters[0].items[10];
            mocks.auth.user = user({
                dojoCohort: '1000-1100',
                progress: {
                    polgar: {
                        requirementId: 'polgar',
                        counts: { ALL_COHORTS: 432 },
                        minutesSpent: {},
                        updatedAt: '',
                    },
                },
            });
            mocks.requirements = [task];
            mocks.api.listUserTimeline.mockResolvedValue({
                entries: [
                    {
                        requirementId: 'polgar',
                        createdAt: '2026-08-10',
                        studyInfo: {
                            items: [
                                {
                                    key: late.key,
                                    name: late.name,
                                    at: '2026-08-10',
                                    minutes: 1,
                                },
                            ],
                        },
                    },
                ],
            });
            mocks.api.listAllCourses.mockResolvedValue(
                [polgarPart1, polgarPart2].map((part) => ({
                    ...part,
                    milestoneCount: 1,
                    milestoneMode: 'section',
                })),
            );
            mocks.api.getCourse.mockImplementation((_type, id) =>
                Promise.resolve({
                    data: {
                        course: {
                            ...(id === 'polgar-1' ? polgarPart1 : polgarPart2),
                            milestoneMode: 'section',
                        },
                    },
                }),
            );
            await renderReader();
            const next = await screen.findByTestId('overview-next-milestone');
            expect(next).toHaveTextContent('2 of 220 chapters studied');
            expect(within(next).getByRole('link')).toHaveAttribute(
                'href',
                `/study/polgar?item=${encodeURIComponent(book.chapters[0].items[1].key)}`,
            );
        });

        it('reads on into the next part when the pointer is past the first', async () => {
            mocks.auth.user = user({
                dojoCohort: '1000-1100',
                progress: {
                    polgar: {
                        requirementId: 'polgar',
                        counts: { ALL_COHORTS: 500 },
                        minutesSpent: {},
                        updatedAt: '',
                    },
                },
            });
            mocks.requirements = [...requirements, polgarTask];
            await renderReader();
            expect(screen.getByText('Continue at exercise 501')).toBeTruthy();
            await waitFor(() => expect(polgarCalls()).toBe(2));
        });
    });
});
