import type { MultipleSelectChipProps } from '@/components/ui/MultipleSelectChip';
import { Course, CourseStatus, CourseType } from '@/database/course';
import { CustomTask, RequirementCategory, ScoreboardDisplay } from '@/database/requirement';
import { ALL_COHORTS, SubscriptionStatus } from '@/database/user';
import { renderWithIntl } from '@/i18n/intl.test';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CustomTaskEditor from './CustomTaskEditor';

const task: CustomTask = {
    id: 'task-1',
    owner: 'student',
    name: 'Study Kasparov',
    description: '',
    counts: { '1500-1600': 5 },
    scoreboardDisplay: ScoreboardDisplay.ProgressBar,
    category: RequirementCategory.Games,
    numberOfCohorts: 1,
    progressBarSuffix: 'Games',
    updatedAt: '2026-09-01T00:00:00.000Z',
    material: [{ kind: 'DIRECTORY', owner: 'student', directoryId: 'kasparov-folder' }],
};

const homeDirectory = {
    owner: 'student',
    id: 'home',
    name: 'Home',
    itemIds: ['kasparov-folder', 'game-1', 'tal-folder'],
    items: {
        'kasparov-folder': {
            type: 'DIRECTORY',
            id: 'kasparov-folder',
            metadata: { name: 'Kasparov games' },
        },
        'game-1': { type: 'OWNED_GAME', id: 'game-1', metadata: { owner: 'student' } },
        'tal-folder': { type: 'DIRECTORY', id: 'tal-folder', metadata: { name: 'Tal games' } },
    },
};

function course(overrides: Partial<Course>): Course {
    return {
        owner: 'coach',
        ownerDisplayName: 'Coach',
        stripeId: '',
        type: CourseType.Opening,
        id: 'course-1',
        name: 'Najdorf Sicilian',
        description: '',
        color: 'Black',
        cohorts: [],
        cohortRange: 'Starter (1200-1800)',
        includedWithSubscription: true,
        availableForFreeUsers: false,
        status: CourseStatus.Published,
        ...overrides,
    };
}

const courses = [
    course({}),
    course({ id: 'course-2', name: 'Caro Kann', status: CourseStatus.Draft }),
    course({
        id: 'study-master-games-1500-1600',
        type: CourseType.Study,
        name: 'Master Games 1500-1600',
        cohortRange: '1500-1600',
    }),
];

const privateCourse = course({
    type: CourseType.Member,
    id: 'student.my-openings',
    owner: 'student',
    name: 'My openings',
    cohortRange: '',
    includedWithSubscription: false,
    status: CourseStatus.Draft,
});

const mocks = vi.hoisted(() => ({
    listMemberCoursePage: vi.fn(),
    api: {
        updateUser: vi.fn(),
        getDirectory: vi.fn(),
        listAllCourses: vi.fn(),
    },
    auth: {
        user: {
            username: 'student',
            isAdmin: false,
            subscriptionStatus: 'SUBSCRIBED',
            customTasks: [] as CustomTask[],
        },
    },
    request: {
        onStart: vi.fn(),
        onSuccess: vi.fn(),
        onFailure: vi.fn(),
        isLoading: () => false,
    },
    timeline: undefined as { resetRequest: ReturnType<typeof vi.fn> } | undefined,
}));

vi.mock('@/api/Api', () => ({
    useApi: () => mocks.api,
}));

vi.mock('@/api/courseApi', () => ({
    listMemberCoursePage: mocks.listMemberCoursePage,
    deleteCourse: vi.fn(),
}));

vi.mock('@/api/Request', () => ({
    useRequest: () => mocks.request,
    RequestSnackbar: () => null,
}));

vi.mock('@/auth/Auth', () => ({
    useAuth: () => mocks.auth,
}));

vi.mock('@/components/profile/activity/useTimeline', () => ({
    useOptionalTimelineContext: () => mocks.timeline,
}));

vi.mock('@/analytics/events', () => ({
    EventType: { EditNondojoTask: 'EditNondojoTask', CreateNondojoTask: 'CreateNondojoTask' },
    trackEvent: vi.fn(),
}));

vi.mock('@/components/ui/CohortSelect', () => ({
    CohortSelect: ({ label, selected, setSelected, helperText }: MultipleSelectChipProps) => (
        <>
            <label>
                {label}
                <select
                    value={selected[0] ?? ''}
                    onChange={(event) =>
                        setSelected(event.target.value ? [event.target.value] : [])
                    }
                >
                    <option value=''>None</option>
                    <option value={ALL_COHORTS}>All Cohorts</option>
                    <option value='1500-1600'>1500-1600</option>
                </select>
            </label>
            <span>{helperText}</span>
        </>
    ),
}));

describe('CustomTaskEditor', () => {
    beforeEach(() => {
        mocks.api.updateUser.mockReset().mockResolvedValue({});
        mocks.api.getDirectory
            .mockReset()
            .mockResolvedValue({ data: { directory: homeDirectory } });
        mocks.api.listAllCourses.mockReset().mockResolvedValue(courses);
        vi.stubEnv('NEXT_PUBLIC_MEMBER_COURSES', '');
        mocks.listMemberCoursePage
            .mockReset()
            .mockResolvedValue({ data: { courses: [privateCourse] } });
        mocks.auth.user.username = 'student';
        mocks.auth.user.isAdmin = false;
        mocks.request.onFailure.mockReset();
        mocks.auth.user.customTasks = [task];
        mocks.auth.user.subscriptionStatus = SubscriptionStatus.Subscribed;
        mocks.timeline = { resetRequest: vi.fn() };
    });

    afterEach(() => {
        cleanup();
    });

    it('clears the required-name error when the name becomes nonblank', () => {
        renderWithIntl(
            <CustomTaskEditor open onClose={vi.fn()} initialCategory={RequirementCategory.Games} />,
        );
        const name = screen.getByRole('textbox', { name: /Task Name/ });
        const message = 'This field is required and must be non-empty';

        expect(screen.queryByText(message)).toBeNull();
        fireEvent.click(screen.getByTestId('custom-task-submit-button'));
        fireEvent.change(name, { target: { value: '  ' } });
        expect(screen.getByText(message)).toBeTruthy();

        fireEvent.change(name, { target: { value: 'Review games' } });
        expect(screen.queryByText(message)).toBeNull();
        expect(mocks.api.updateUser).not.toHaveBeenCalled();
    });

    it('clears the goal and starting point errors as each value becomes valid', () => {
        renderWithIntl(
            <CustomTaskEditor open onClose={vi.fn()} initialCategory={RequirementCategory.Games} />,
        );
        const goal = screen.getByRole('textbox', { name: 'Goal (Optional)' });
        const start = screen.getByRole('textbox', { name: /Starting Point/ });
        fireEvent.change(start, { target: { value: '5' } });
        fireEvent.change(goal, { target: { value: '-1' } });
        fireEvent.click(screen.getByTestId('custom-task-submit-button'));
        expect(screen.getByText('Must be a positive integer or empty')).toBeTruthy();
        expect(screen.getByText('Must be less than Goal')).toBeTruthy();

        fireEvent.change(goal, { target: { value: '4' } });
        expect(screen.queryByText('Must be a positive integer or empty')).toBeNull();
        expect(screen.getByText('Must be less than Goal')).toBeTruthy();
        fireEvent.change(goal, { target: { value: '6' } });
        expect(screen.queryByText('Must be less than Goal')).toBeNull();
        expect(screen.getByText('This field is required and must be non-empty')).toBeTruthy();
    });

    it('clears the custom goal type error when its description is filled', () => {
        renderWithIntl(
            <CustomTaskEditor open onClose={vi.fn()} initialCategory={RequirementCategory.Games} />,
        );
        fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Goal Type' }));
        fireEvent.click(screen.getByRole('option', { name: 'Other' }));
        fireEvent.click(screen.getByTestId('custom-task-submit-button'));
        expect(screen.getByText('This field is required')).toBeTruthy();

        fireEvent.change(screen.getByRole('textbox', { name: 'Other Goal Type' }), {
            target: { value: 'Endgames' },
        });
        expect(screen.queryByText('This field is required')).toBeNull();
    });

    it('clears the cohort error when a cohort is selected', () => {
        renderWithIntl(
            <CustomTaskEditor open onClose={vi.fn()} initialCategory={RequirementCategory.Games} />,
        );
        const cohorts = screen.getByRole('combobox', { name: 'Cohorts' });
        fireEvent.change(cohorts, { target: { value: '' } });
        fireEvent.click(screen.getByTestId('custom-task-submit-button'));
        expect(screen.getByText('At least one cohort is required')).toBeTruthy();

        fireEvent.change(cohorts, { target: { value: '1500-1600' } });
        expect(screen.queryByText('At least one cohort is required')).toBeNull();
    });

    it('keeps the study material when another field is edited', async () => {
        renderWithIntl(
            <CustomTaskEditor
                task={task}
                open
                onClose={vi.fn()}
                initialCategory={RequirementCategory.Games}
            />,
        );

        fireEvent.change(screen.getByDisplayValue('Study Kasparov'), {
            target: { value: 'Study Kasparov deeply' },
        });
        fireEvent.click(screen.getByTestId('custom-task-submit-button'));

        const saved = await savedTasks();
        expect(saved).toHaveLength(1);
        expect(saved[0].name).toBe('Study Kasparov deeply');
        expect(saved[0].material).toEqual(task.material);
    });

    it('keeps every material entry of a task that has several', async () => {
        const parts: CustomTask = {
            ...task,
            material: [
                { kind: 'COURSE', courseType: 'STUDY', courseId: 'polgar-1' },
                { kind: 'COURSE', courseType: 'STUDY', courseId: 'polgar-2' },
            ],
        };
        mocks.auth.user.customTasks = [parts];
        renderWithIntl(
            <CustomTaskEditor
                task={parts}
                open
                onClose={vi.fn()}
                initialCategory={RequirementCategory.Games}
            />,
        );
        fireEvent.change(screen.getByDisplayValue('Study Kasparov'), {
            target: { value: 'Study Kasparov deeply' },
        });
        fireEvent.click(screen.getByTestId('custom-task-submit-button'));

        const saved = await savedTasks();
        expect(saved[0].material).toEqual(parts.material);
    });

    async function savedTasks(): Promise<CustomTask[]> {
        await waitFor(() => expect(mocks.api.updateUser).toHaveBeenCalledTimes(1));
        const [update] = mocks.api.updateUser.mock.calls[0] as [{ customTasks: CustomTask[] }];
        return update.customTasks;
    }

    function materialCombobox() {
        const select = screen.getByTestId('custom-task-material-select');
        const combobox = select.querySelector('[role="combobox"]');
        if (!combobox) {
            throw new Error('material select has no combobox');
        }
        return combobox;
    }

    async function openMaterialSelect() {
        const combobox = materialCombobox();
        await waitFor(() => expect(mocks.api.listAllCourses).toHaveBeenCalledTimes(1));
        fireEvent.mouseDown(combobox);
        await screen.findByRole('option', { name: 'Kasparov games' });
    }

    /** MUI also renders group headers as options, but headers have no value. */
    function optionLabels(): (string | null)[] {
        return screen
            .getAllByRole('option')
            .filter((option) => option.hasAttribute('data-value'))
            .map((option) => option.textContent);
    }

    it('lists the home subfolders and the courses the user can open, without study courses', async () => {
        renderWithIntl(
            <CustomTaskEditor open onClose={vi.fn()} initialCategory={RequirementCategory.Games} />,
        );
        await openMaterialSelect();

        const options = optionLabels();
        expect(options).toEqual([
            'None',
            'Kasparov games',
            'Tal games',
            'Najdorf Sicilian (Starter (1200-1800))',
        ]);
        expect(mocks.api.getDirectory).toHaveBeenCalledWith('student', 'home');
        expect(screen.getByText('Your folders')).toBeTruthy();
        expect(screen.getByText('Courses')).toBeTruthy();
        expect(mocks.listMemberCoursePage).not.toHaveBeenCalled();
    });

    it('lets an admin save their own private course as study material during the preview', async () => {
        mocks.auth.user.isAdmin = true;
        mocks.api.listAllCourses.mockResolvedValue([
            ...courses,
            {
                ...privateCourse,
                owner: 'other',
                id: 'other.openings',
                name: 'Other private course',
            },
        ]);
        renderWithIntl(
            <CustomTaskEditor
                open
                onClose={vi.fn()}
                initialCategory={RequirementCategory.Games}
                initialName='Opening study'
            />,
        );
        await openMaterialSelect();
        expect(optionLabels()).toContain('My openings (Private)');
        expect(screen.queryByRole('option', { name: /Other private course/ })).toBeNull();
        expect(mocks.listMemberCoursePage).toHaveBeenCalledWith(undefined, undefined);
        fireEvent.click(screen.getByRole('option', { name: 'My openings (Private)' }));
        fireEvent.click(screen.getByTestId('custom-task-submit-button'));

        const saved = await savedTasks();
        expect(saved[1].material).toEqual([
            { kind: 'COURSE', courseType: 'MEMBER', courseId: 'student.my-openings' },
        ]);
    });

    it('offers a subscriber their own courses once alongside public courses and folders', async () => {
        vi.stubEnv('NEXT_PUBLIC_MEMBER_COURSES', 'subscribers');
        const shared = course({
            type: CourseType.Member,
            id: 'student.shared-course',
            owner: 'student',
            name: 'Shared course',
        });
        mocks.api.listAllCourses.mockResolvedValue([...courses, shared]);
        mocks.listMemberCoursePage.mockResolvedValue({
            data: { courses: [privateCourse, shared] },
        });
        renderWithIntl(
            <CustomTaskEditor open onClose={vi.fn()} initialCategory={RequirementCategory.Games} />,
        );
        await openMaterialSelect();
        expect(optionLabels()).toEqual([
            'None',
            'Kasparov games',
            'Tal games',
            'My openings (Private)',
            'Najdorf Sicilian (Starter (1200-1800))',
            'Shared course',
        ]);
    });

    it('keeps folders and public courses available if personal courses fail to load', async () => {
        vi.stubEnv('NEXT_PUBLIC_MEMBER_COURSES', 'subscribers');
        mocks.listMemberCoursePage.mockRejectedValue(new Error('offline'));
        renderWithIntl(
            <CustomTaskEditor open onClose={vi.fn()} initialCategory={RequirementCategory.Games} />,
        );
        await openMaterialSelect();
        expect(optionLabels()).toContain('Najdorf Sicilian (Starter (1200-1800))');
        expect(mocks.request.onFailure).toHaveBeenCalledWith(
            new Error('Your courses could not be loaded.'),
        );
    });

    it('discards the old selection and ignores late private courses after switching accounts', async () => {
        vi.stubEnv('NEXT_PUBLIC_MEMBER_COURSES', 'subscribers');
        const editor = () => (
            <CustomTaskEditor open onClose={vi.fn()} initialCategory={RequirementCategory.Games} />
        );
        const { rerender } = renderWithIntl(editor());
        await openMaterialSelect();
        fireEvent.click(screen.getByRole('option', { name: 'My openings (Private)' }));

        const pending = Promise.withResolvers<{ data: { courses: Course[] } }>();
        mocks.listMemberCoursePage.mockReturnValueOnce(pending.promise);
        mocks.auth.user = { ...mocks.auth.user, username: 'second', customTasks: [] };
        rerender(editor());
        expect(screen.getByTestId('custom-task-material-select').textContent).not.toContain(
            'My openings',
        );
        mocks.listMemberCoursePage.mockResolvedValue({ data: { courses: [] } });
        mocks.auth.user = { ...mocks.auth.user, username: 'third' };
        rerender(editor());
        await act(async () => {
            pending.resolve({
                data: {
                    courses: [
                        {
                            ...privateCourse,
                            id: 'second.other-course',
                            name: 'Second private course',
                        },
                    ],
                },
            });
            await pending.promise;
        });
        fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Study material' }));
        expect(optionLabels()).not.toContain('Current selection');
        expect(
            screen.queryByRole('option', { name: /My openings|Second private course/ }),
        ).toBeNull();
    });

    it('starts from a course chosen elsewhere and saves it as the material', async () => {
        renderWithIntl(
            <CustomTaskEditor
                open
                onClose={vi.fn()}
                initialCategory={RequirementCategory.Opening}
                initialName='Najdorf Sicilian'
                initialMaterial={{ kind: 'COURSE', courseType: 'OPENING', courseId: 'course-1' }}
            />,
        );
        expect(screen.getByDisplayValue('Najdorf Sicilian')).toBeTruthy();
        await waitFor(() =>
            expect(screen.getByTestId('custom-task-material-select').textContent).toContain(
                'Najdorf Sicilian (Starter (1200-1800))',
            ),
        );
        fireEvent.click(screen.getByTestId('custom-task-submit-button'));

        const saved = await savedTasks();
        expect(saved[1].name).toBe('Najdorf Sicilian');
        expect(saved[1].category).toBe(RequirementCategory.Opening);
        expect(saved[1].material).toEqual([
            { kind: 'COURSE', courseType: 'OPENING', courseId: 'course-1' },
        ]);
    });

    it('saves the chosen folder as the task material', async () => {
        renderWithIntl(
            <CustomTaskEditor open onClose={vi.fn()} initialCategory={RequirementCategory.Games} />,
        );
        fireEvent.change(screen.getByLabelText(/Task Name/), {
            target: { value: 'Tal attacks' },
        });
        await openMaterialSelect();
        fireEvent.click(screen.getByRole('option', { name: 'Tal games' }));
        fireEvent.click(screen.getByTestId('custom-task-submit-button'));

        const saved = await savedTasks();
        expect(saved).toHaveLength(2);
        expect(saved[1].name).toBe('Tal attacks');
        expect(saved[1].material).toEqual([
            { kind: 'DIRECTORY', owner: 'student', directoryId: 'tal-folder' },
        ]);
    });

    it('saves a course as the task material', async () => {
        renderWithIntl(
            <CustomTaskEditor open onClose={vi.fn()} initialCategory={RequirementCategory.Games} />,
        );
        fireEvent.change(screen.getByLabelText(/Task Name/), {
            target: { value: 'Najdorf' },
        });
        await openMaterialSelect();
        fireEvent.click(
            screen.getByRole('option', { name: 'Najdorf Sicilian (Starter (1200-1800))' }),
        );
        fireEvent.click(screen.getByTestId('custom-task-submit-button'));

        const saved = await savedTasks();
        expect(saved[1].material).toEqual([
            { kind: 'COURSE', courseType: 'OPENING', courseId: 'course-1' },
        ]);
    });

    it('drops the material when None is chosen', async () => {
        renderWithIntl(
            <CustomTaskEditor
                task={task}
                open
                onClose={vi.fn()}
                initialCategory={RequirementCategory.Games}
            />,
        );
        await openMaterialSelect();
        fireEvent.click(screen.getByRole('option', { name: 'None' }));
        fireEvent.click(screen.getByTestId('custom-task-submit-button'));

        const saved = await savedTasks();
        expect(saved[0].material).toBeUndefined();
    });

    it('still lists the courses when the folder fetch fails', async () => {
        const error = new Error('directory unavailable');
        mocks.api.getDirectory.mockRejectedValue(error);
        renderWithIntl(
            <CustomTaskEditor open onClose={vi.fn()} initialCategory={RequirementCategory.Games} />,
        );
        await waitFor(() => expect(mocks.request.onFailure).toHaveBeenCalledWith(error));

        fireEvent.mouseDown(materialCombobox());
        await screen.findByRole('option', { name: 'Najdorf Sicilian (Starter (1200-1800))' });
        expect(optionLabels()).toEqual(['None', 'Najdorf Sicilian (Starter (1200-1800))']);
        expect(mocks.request.onFailure).toHaveBeenCalledTimes(1);
    });

    it('keeps material that is not among the options and lists no subscriber course for a free user', async () => {
        mocks.auth.user.subscriptionStatus = SubscriptionStatus.NotSubscribed;
        const elsewhere: CustomTask = {
            ...task,
            material: [{ kind: 'DIRECTORY', owner: 'student', directoryId: 'deleted-folder' }],
        };
        mocks.auth.user.customTasks = [elsewhere];
        renderWithIntl(
            <CustomTaskEditor
                task={elsewhere}
                open
                onClose={vi.fn()}
                initialCategory={RequirementCategory.Games}
            />,
        );
        await openMaterialSelect();
        const options = optionLabels();
        expect(options).toEqual(['None', 'Current selection', 'Kasparov games', 'Tal games']);
        fireEvent.click(screen.getByRole('option', { name: 'Current selection' }));
        fireEvent.click(screen.getByTestId('custom-task-submit-button'));

        const saved = await savedTasks();
        expect(saved[0].material).toEqual(elsewhere.material);
    });

    async function chooseCategory(name: string) {
        fireEvent.mouseDown(screen.getByRole('combobox', { name: /Category/ }));
        fireEvent.click(await screen.findByRole('option', { name }));
    }

    it('reloads the timeline when an edit moves the task to another category', async () => {
        renderWithIntl(
            <CustomTaskEditor
                task={task}
                open
                onClose={vi.fn()}
                initialCategory={RequirementCategory.Games}
            />,
        );
        await chooseCategory('Opening');
        fireEvent.click(screen.getByTestId('custom-task-submit-button'));

        const saved = await savedTasks();
        expect(saved[0].category).toBe(RequirementCategory.Opening);
        await waitFor(() => expect(mocks.timeline?.resetRequest).toHaveBeenCalledTimes(1));
    });

    it('saves the same edit where no timeline provider is mounted', async () => {
        mocks.timeline = undefined;
        const onClose = vi.fn();
        renderWithIntl(
            <CustomTaskEditor
                task={task}
                open
                onClose={onClose}
                initialCategory={RequirementCategory.Games}
            />,
        );
        await chooseCategory('Opening');
        fireEvent.click(screen.getByTestId('custom-task-submit-button'));

        const saved = await savedTasks();
        expect(saved[0].category).toBe(RequirementCategory.Opening);
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });
});
