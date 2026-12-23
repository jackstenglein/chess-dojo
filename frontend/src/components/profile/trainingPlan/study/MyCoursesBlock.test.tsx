import { CourseStatus, CourseType } from '@/database/course';
import { SubscriptionStatus, User } from '@/database/user';
import { renderWithIntl } from '@/i18n/intl.test';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { courseStore } from './courseEditor';
import { createFakeCourseServer, FakeCourseServer } from './courseEditor/testing/fakeCourseServer';
import { allowSubscriberCourses } from './courseEditor/testing/memberCourses';
import { CourseMilestones } from './CourseMilestones';
import { MyCoursesBlock } from './MyCoursesBlock';
import { user } from './overviewFixtures';

beforeEach(allowSubscriberCourses);

const mocks = vi.hoisted(() => ({
    server: undefined as unknown as FakeCourseServer,
    user: undefined as User | undefined,
    push: vi.fn(),
}));

const api = () => mocks.server.api(() => mocks.user);

vi.mock('@/api/Api', () => ({ useApi: () => api() }));
vi.mock('@/api/courseApi', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    deleteCourse: (type: string, id: string) => api().deleteCourse(type, id),
    listMemberCoursePage: (owner?: string, startKey?: string) =>
        api().listMemberCoursePage(owner, startKey),
}));
vi.mock('@/hooks/useRouter', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('@/components/navigation/Link', () => ({
    Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
        <a href={href} {...rest}>
            {children}
        </a>
    ),
}));

const subscriber = user({ username: 'student', displayName: 'Student' });
const lapsed = user({
    username: 'student',
    displayName: 'Student',
    subscriptionStatus: SubscriptionStatus.Canceled,
});

function seed(id: string, name: string, status: CourseStatus) {
    const answer = mocks.server.put(subscriber, {
        type: CourseType.Member,
        id: `student.${id}`,
        name,
        status,
        chapters: [],
    });
    if (answer.status !== 200) throw new Error(JSON.stringify(answer.body));
}

describe('MyCoursesBlock', () => {
    beforeEach(() => {
        mocks.server = createFakeCourseServer();
        mocks.push.mockReset();
        seed('openings-0001', 'My openings', CourseStatus.Draft);
        seed('endgames-0001', 'Endgames I teach', CourseStatus.Published);
    });

    afterEach(() => {
        cleanup();
    });

    it('hides a stale list milestone strip when the reader already holds the course with milestones off', async () => {
        mocks.user = subscriber;
        const ref = { type: CourseType.Member, id: 'student.disabled-milestones' };
        const result = mocks.server.put(subscriber, {
            ...ref,
            name: 'Past milestones',
            milestoneMode: 'off',
            milestoneCount: 5,
            chapters: [
                {
                    name: 'Opening',
                    milestoneTasks: 'Remember this later',
                    modules: [
                        { id: 'ops', pgns: ['[StudyMilestoneTasks "Look for checks"]\n\n1. e4 *'] },
                    ],
                },
            ],
        });
        expect(result.status).toBe(200);
        await courseStore.load(api(), ref);
        const reads = mocks.server.requests.filter((r) => r.method === 'GET').length;
        renderWithIntl(<CourseMilestones {...ref} count={5} />);
        expect(screen.queryByTestId('milestone-strip')).toBeNull();
        expect(mocks.server.requests.filter((r) => r.method === 'GET')).toHaveLength(reads);
    });

    it('shows the saved milestone count without opening any courses', async () => {
        mocks.user = subscriber;
        expect(
            mocks.server.put(subscriber, {
                type: CourseType.Member,
                id: 'student.marked-0001',
                name: 'Two chapters',
                milestoneMode: 'chapter',
                milestoneCount: 99,
                chapters: [
                    { name: 'One', modules: [{ id: 'pgn', pgns: ['*', '\uFEFF', '1. d4 *'] }] },
                ],
            }).status,
        ).toBe(200);
        renderWithIntl(<MyCoursesBlock user={subscriber} />);
        expect(await screen.findAllByTestId('reader-own-course')).toHaveLength(3);
        expect(mocks.server.requests.filter((request) => request.method === 'GET')).toHaveLength(0);
        expect(screen.getByText('2 milestones')).toBeVisible();
    });

    it("lists the member's courses with Read and Manage, and starts a new one", async () => {
        mocks.user = subscriber;
        renderWithIntl(<MyCoursesBlock user={subscriber} />);

        const rows = await screen.findAllByTestId('reader-own-course');
        const openings = rows.find((row) => row.textContent?.includes('My openings'));
        const endgames = rows.find((row) => row.textContent?.includes('Endgames I teach'));
        if (!openings || !endgames) throw new Error('a course is missing');
        expect(within(openings).getByText('Private')).toBeTruthy();
        expect(within(endgames).getByText('Visible to other members')).toBeTruthy();
        expect(within(openings).getByRole('link', { name: 'Contents' }).getAttribute('href')).toBe(
            '/study/course/MEMBER/student.openings-0001',
        );
        expect(within(openings).getByRole('link', { name: 'Manage' }).getAttribute('href')).toBe(
            '/study/course/MEMBER/student.openings-0001/manage',
        );

        fireEvent.click(screen.getByRole('button', { name: 'New course' }));
        await waitFor(() =>
            expect(mocks.push).toHaveBeenCalledWith(
                expect.stringMatching(/^\/study\/course\/MEMBER\/student\.[\w-]{8,40}\/manage$/),
            ),
        );
    });

    it('offers neither a new course nor Manage to a member who may not create one', async () => {
        mocks.user = lapsed;
        renderWithIntl(<MyCoursesBlock user={lapsed} />);

        const rows = await screen.findAllByTestId('reader-own-course');
        expect(rows).toHaveLength(2);
        expect(within(rows[0]).getByRole('link', { name: 'Contents' })).toBeTruthy();
        expect(within(rows[0]).queryByRole('link', { name: 'Manage' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'New course' })).toBeNull();
    });

    /** Open the row menu to reach Delete. */
    function openDelete(row: HTMLElement) {
        expect(within(row).queryByRole('button', { name: 'Delete' })).toBeNull();
        fireEvent.click(within(row).getByRole('button', { name: /^Actions for / }));
        fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    }

    it('lets an owner who may no longer edit delete their course after confirming', async () => {
        mocks.user = lapsed;
        renderWithIntl(<MyCoursesBlock user={lapsed} />);
        const rows = await screen.findAllByTestId('reader-own-course');
        const endgames = rows.find((row) => row.textContent?.includes('Endgames I teach'));
        if (!endgames) throw new Error('a course is missing');

        openDelete(endgames);
        const dialog = screen.getByRole('dialog');
        expect(dialog.textContent).toMatch(/Delete Endgames I teach\?/);
        fireEvent.click(within(dialog).getByRole('button', { name: 'Delete course' }));

        await waitFor(() => expect(screen.getAllByTestId('reader-own-course')).toHaveLength(1));
        expect(screen.queryByText('Endgames I teach')).toBeNull();
        expect(mocks.server.stored(CourseType.Member, 'student.endgames-0001')).toBeUndefined();
        expect(mocks.server.stored(CourseType.Member, 'student.openings-0001')).toBeTruthy();
    });

    it('shows the deletion error in the dialog and lets the user retry', async () => {
        mocks.user = lapsed;
        mocks.server.schedule({ kind: 'fail', status: 500 }, 'DELETE');
        renderWithIntl(<MyCoursesBlock user={lapsed} />);
        const rows = await screen.findAllByTestId('reader-own-course');

        openDelete(rows[0]);
        const dialog = screen.getByRole('dialog');
        fireEvent.click(within(dialog).getByRole('button', { name: 'Delete course' }));
        await waitFor(() => expect(dialog.textContent).toMatch(/confirm the deletion/i));
        expect(screen.getAllByTestId('reader-own-course')).toHaveLength(2);

        fireEvent.click(within(dialog).getByRole('button', { name: 'Delete course' }));
        await waitFor(() => expect(screen.getAllByTestId('reader-own-course')).toHaveLength(1));
    });

    it('explains the course limit instead of starting a course that cannot be saved', async () => {
        mocks.user = subscriber;
        for (let i = 0; i < 18; i++) {
            seed(`another-${i}`, `Another ${i}`, CourseStatus.Draft);
        }
        renderWithIntl(<MyCoursesBlock user={subscriber} />);
        expect(await screen.findAllByTestId('reader-own-course')).toHaveLength(20);

        expect(screen.getByRole('button', { name: 'New course' })).toBeDisabled();
        expect(screen.getByTestId('reader-course-limit').textContent).toMatch(
            /20 courses.*fewer than 20/,
        );
        expect(mocks.push).not.toHaveBeenCalled();
    });
    async function deleteEndgames() {
        const row = (await screen.findByText('Endgames I teach')).closest<HTMLElement>(
            '[data-testid="reader-own-course"]',
        );
        if (!row) throw new Error('Missing course row');
        openDelete(row);
        const dialog = screen.getByRole('dialog');
        fireEvent.click(within(dialog).getByRole('button', { name: 'Delete course' }));
        return dialog;
    }

    it('removes a stale row when another author already deleted the course', async () => {
        mocks.user = lapsed;
        renderWithIntl(<MyCoursesBlock user={lapsed} />);
        await screen.findByText('Endgames I teach');
        expect(mocks.server.delete(lapsed, CourseType.Member, 'student.endgames-0001').status).toBe(
            200,
        );
        await deleteEndgames();
        await waitFor(() => expect(screen.queryByText('Endgames I teach')).toBeNull());
        expect(screen.getByText('My openings')).toBeVisible();
    });

    it('keeps a pending deletion open and prevents a second confirmation', async () => {
        mocks.user = lapsed;
        renderWithIntl(<MyCoursesBlock user={lapsed} />);
        await screen.findByText('Endgames I teach');
        mocks.user = undefined;
        mocks.server.schedule({ kind: 'delay', ms: 200 }, 'DELETE');
        const dialog = await deleteEndgames();
        const confirm = within(dialog).getByRole('button', { name: 'Delete course' });
        const cancel = within(dialog).getByRole('button', { name: 'Cancel' });
        expect(confirm).toBeDisabled();
        expect(cancel).toBeDisabled();
        fireEvent.click(confirm);
        fireEvent.click(cancel);
        fireEvent.keyDown(dialog, { key: 'Escape' });
        expect(await within(dialog).findByRole('alert')).toHaveTextContent(/owner/i);
        expect(mocks.server.requests.filter((r) => r.method === 'DELETE')).toHaveLength(1);
        expect(mocks.server.stored(CourseType.Member, 'student.endgames-0001')).toBeTruthy();
    });

    it('can confirm a deletion on retry when its first reply was lost', async () => {
        mocks.user = lapsed;
        renderWithIntl(<MyCoursesBlock user={lapsed} />);
        mocks.server.schedule({ kind: 'drop' }, 'DELETE');
        const dialog = await deleteEndgames();
        expect(await within(dialog).findByRole('alert')).toHaveTextContent(/confirm the deletion/i);
        expect(mocks.server.stored(CourseType.Member, 'student.endgames-0001')).toBeUndefined();
        fireEvent.click(within(dialog).getByRole('button', { name: 'Delete course' }));
        await waitFor(() => expect(screen.queryByText('Endgames I teach')).toBeNull());
    });

    it('lets an admin start a course at the member limit', async () => {
        mocks.user = { ...subscriber, isAdmin: true };
        for (let i = 0; i < 18; i++) seed(`another-${i}`, `Extra ${i}`, CourseStatus.Draft);
        renderWithIntl(<MyCoursesBlock user={mocks.user} />);
        expect(await screen.findAllByTestId('reader-own-course')).toHaveLength(20);
        fireEvent.click(screen.getByRole('button', { name: 'New course' }));
        expect(mocks.push).toHaveBeenCalledOnce();
    });

    it('shows the current count and how far a former admin must go before creating a course', async () => {
        const admin = { ...subscriber, isAdmin: true };
        for (let i = 0; i < 19; i++) {
            expect(
                mocks.server.put(admin, {
                    type: CourseType.Member,
                    id: `student.another-${i}`,
                    name: `Extra ${i}`,
                    status: CourseStatus.Draft,
                    chapters: [],
                }).status,
            ).toBe(200);
        }
        mocks.user = subscriber;
        renderWithIntl(<MyCoursesBlock user={subscriber} />);
        expect(await screen.findAllByTestId('reader-own-course')).toHaveLength(21);
        expect(screen.getByRole('button', { name: 'New course' })).toBeDisabled();
        expect(screen.getByTestId('reader-course-limit')).toHaveTextContent(
            /21 courses.*fewer than 20/,
        );
    });

    it('hides private courses from the previous account while the new list loads', async () => {
        mocks.user = subscriber;
        const page = renderWithIntl(<MyCoursesBlock user={subscriber} />);
        await screen.findByText('My openings');
        mocks.user = { ...subscriber, username: 'another-member' };
        mocks.server.schedule({ kind: 'delay', ms: 120 }, 'LIST');
        page.rerender(<MyCoursesBlock user={mocks.user} />);
        expect(screen.queryByText('My openings')).toBeNull();
        await waitFor(() =>
            expect(screen.getByRole('button', { name: 'New course' })).toBeEnabled(),
        );
        expect(screen.queryByTestId('reader-own-course')).toBeNull();
    });
});
