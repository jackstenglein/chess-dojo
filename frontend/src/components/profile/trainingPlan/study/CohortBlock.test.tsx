import { CourseType } from '@/database/course';
import { Requirement, RequirementCategory, ScoreboardDisplay } from '@/database/requirement';
import { renderWithIntl } from '@/i18n/intl.test';
import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { concatBooks, courseBook, itemsOf } from './book';
import { CohortBlock } from './CohortBlock';
import { allowSubscriberCourses } from './courseEditor/testing/memberCourses';
import { buildOverview } from './overview';
import {
    cohortBook,
    cohortCourse,
    member,
    memberEntries,
    najdorfTask,
    polgarPart1,
    polgarPart2,
    polgarTask,
    requirements,
    user,
} from './overviewFixtures';
import { YoursBlock } from './YoursBlock';

beforeEach(allowSubscriberCourses);

vi.mock('@/components/navigation/Link', () => ({
    Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
        <a href={href} {...rest}>
            {children}
        </a>
    ),
}));

/** Read Silman Endgame, Part 1 counts pages on dev. */
const silmanPart1: Requirement = {
    ...polgarTask,
    id: 'silman1',
    category: RequirementCategory.Endgame,
    name: 'Read Silman Endgame, Part 1',
    counts: { '1000-1100': 30, '1100-1200': 30 },
    startCount: 0,
    progressBarSuffix: ' Pages',
    material: [{ kind: 'COURSE', courseType: 'STUDY', courseId: 'silman-1' }],
};

/** The Steinitz game on dev has no count suffix. */
const steinitz: Requirement = {
    ...polgarTask,
    id: 'steinitz',
    category: RequirementCategory.Games,
    name: 'Memorize Steinitz - von Bardeleben',
    counts: { '1000-1100': 1 },
    startCount: 0,
    scoreboardDisplay: ScoreboardDisplay.Checkbox,
    progressBarSuffix: '',
    material: [{ kind: 'COURSE', courseType: 'STUDY', courseId: 'steinitz' }],
};

describe('CohortBlock: the next lesson', () => {
    afterEach(cleanup);

    const task = {
        ...steinitz,
        id: 'morphy',
        name: 'Morphy Simulator',
        counts: { '1500-1600': 50 },
        progressBarSuffix: 'Games',
    };
    const opening = { ...cohortBook.chapters[0].items[0], name: 'Opening principles' };
    const opera = { ...cohortBook.chapters[1].items[0], name: 'The Opera Game' };
    const book = { ...cohortBook, chapters: [{ name: 'Morphy', items: [opening, opera] }] };
    const input = {
        user: user({}),
        requirements: [task],
        courses: [],
        books: new Map([[task.id, book]]),
        entries: [],
    };

    it('continues after a marked chapter even when no games have been credited', () => {
        const entry = {
            ...memberEntries[0],
            requirementId: task.id,
            studyInfo: {
                items: [
                    {
                        key: opening.key,
                        name: opening.name,
                        minutes: 0,
                        at: memberEntries[0].createdAt,
                    },
                ],
            },
        };
        const model = buildOverview({ ...input, entries: [entry] });
        renderWithIntl(<CohortBlock studies={model.cohortStudies} />);
        expect(screen.getByText('0 of 50 games')).toBeVisible();
        expect(screen.getAllByText(/The Opera Game/)).toHaveLength(1);
        const key = encodeURIComponent(opera.key);
        expect(screen.getByRole('link', { name: 'Continue · The Opera Game' })).toHaveAttribute(
            'href',
            `/study/morphy?item=${key}`,
        );
        expect(screen.getByRole('link', { name: 'Contents' })).toHaveAttribute(
            'href',
            `/study/morphy?view=contents&resume=${key}`,
        );
    });

    it('continues a timed task with no chapter marks', () => {
        const model = buildOverview({
            ...input,
            user: user({
                progress: {
                    morphy: {
                        requirementId: task.id,
                        counts: {},
                        minutesSpent: { '1500-1600': 8 },
                        updatedAt: '',
                    },
                },
            }),
        });
        renderWithIntl(<CohortBlock studies={model.cohortStudies} />);
        expect(screen.getByText('0 of 50 games')).toBeVisible();
        expect(screen.getByRole('link', { name: 'Continue · Opening principles' })).toHaveAttribute(
            'href',
            `/study/morphy?item=${encodeURIComponent(opening.key)}`,
        );
    });
});

describe('CohortBlock: the unit on a set', () => {
    afterEach(() => {
        cleanup();
    });

    it("counts a set in its task's suffix, and in games with a plural when there is none", () => {
        const member = user({
            dojoCohort: '1000-1100',
            progress: {
                silman1: {
                    requirementId: 'silman1',
                    counts: { ALL_COHORTS: 30 },
                    minutesSpent: {},
                    updatedAt: '',
                },
            },
        });
        const model = buildOverview({
            user: member,
            requirements: [silmanPart1, steinitz],
            courses: [],
            entries: [],
        });
        renderWithIntl(<CohortBlock studies={model.cohortStudies} />);
        const [pages, game] = screen.getAllByTestId('reader-cohort-study');

        // Show the total only under the progress bar.
        expect(within(pages).queryByText('30 pages')).toBeNull();
        expect(within(pages).getByTestId('reader-cohort-count').textContent).toBe('30 of 30 pages');
        // Sets have no target, regardless of the unit.
        expect(within(pages).queryByText('Target reached')).toBeNull();
        expect(within(pages).getByText('Continue')).toBeTruthy();

        expect(within(game).queryByText('1 game')).toBeNull();
        expect(within(game).getByTestId('reader-cohort-count').textContent).toBe('0 of 1 studied');
        expect(within(game).getByText('Start')).toBeTruthy();
    });
});

describe('task progress with course milestones', () => {
    afterEach(cleanup);

    const part = courseBook({ ...cohortCourse, milestoneMode: 'chapter' });

    const marked = itemsOf(part).map(({ key, name }) => ({
        key,
        name,
        minutes: 5,
        at: memberEntries[0].createdAt,
    }));

    it('uses the assigned course cover when the book is already prefetched', () => {
        const coverUrl = 'https://pictures.example/edition-2.webp';
        const model = buildOverview({
            user: member,
            requirements,
            courses: [],
            entries: [],
            books: new Map([['study-1500-1600', courseBook({ ...cohortCourse, coverUrl })]]),
        });
        renderWithIntl(<CohortBlock studies={model.cohortStudies} />);
        const tile = screen.getByTestId('reader-cohort-study');
        expect(within(tile).getByAltText('')).toHaveAttribute('src', coverUrl);
    });

    it('keeps a mixed task on its ordinary card when the only marked part has milestones', () => {
        const book = concatBooks('Two parts', [
            part,
            courseBook({ ...cohortCourse, id: 'part-2' }),
        ]);
        const model = buildOverview({
            user: member,
            requirements,
            courses: [],
            entries: [{ ...memberEntries[0], studyInfo: { items: marked } }],
            books: new Map([['study-1500-1600', book]]),
            historyComplete: true,
        });
        renderWithIntl(<CohortBlock studies={model.cohortStudies} />);
        expect(screen.queryByText('All milestones complete')).toBeNull();
        expect(screen.getByText('5 of 22 games')).toBeVisible();
        expect(screen.queryByTestId('milestone-strip')).toBeNull();
    });

    it.each([5, 22])(
        'claims completion only if every item is marked and the task count of %i has reached its target',
        (count) => {
            const taskId = 'study-1500-1600';
            const model = buildOverview({
                user: user({
                    progress: {
                        [taskId]: { ...member.progress[taskId], counts: { ALL_COHORTS: count } },
                    },
                }),
                requirements,
                courses: [],
                entries: [{ ...memberEntries[0], studyInfo: { items: marked } }],
                books: new Map([[taskId, part]]),
                historyComplete: true,
            });
            renderWithIntl(<CohortBlock studies={model.cohortStudies} />);
            expect(screen.getByText('6 of 6 milestones')).toBeVisible();
            expect(screen.getByText(`${count} of 22 games`)).toBeVisible();
            expect(!!screen.queryByText('All milestones complete')).toBe(count === 22);
        },
    );

    it('shows the logged pages and authored milestones without assigning pages to chapters', () => {
        const model = buildOverview({
            user: user({
                dojoCohort: '1000-1100',
                progress: {
                    silman1: {
                        requirementId: 'silman1',
                        counts: { ALL_COHORTS: 30 },
                        minutesSpent: {},
                        updatedAt: '',
                    },
                },
            }),
            requirements: [silmanPart1],
            courses: [],
            entries: [],
            books: new Map([['silman1', part]]),
            historyComplete: true,
        });
        renderWithIntl(<CohortBlock studies={model.cohortStudies} />);
        expect(screen.queryByText('0 of 6 milestones')).toBeNull();
        expect(screen.getByText('30 of 30 pages')).toBeVisible();
        expect(screen.getByText('6 milestones')).toBeVisible();
        expect(screen.queryByText('All milestones complete')).toBeNull();
        expect(screen.queryByText('Up next')).toBeNull();
        expect(screen.getByTestId('reader-continue')).toHaveAttribute('href', '/study/silman1');
    });

    it('shows a personal course cover on its custom task without opening the book', () => {
        const coverUrl = 'https://pictures.example/personal.webp';
        const own = {
            ref: { type: 'MEMBER', id: 'student.opening' },
            name: 'My opening',
            audience: 'editors' as const,
            coverUrl,
        };
        const model = buildOverview({
            user: user({
                customTasks: [
                    {
                        ...najdorfTask,
                        material: [
                            { kind: 'COURSE', courseType: own.ref.type, courseId: own.ref.id },
                        ],
                    },
                ],
            }),
            requirements: [],
            courses: [],
            entries: [],
            ownCourses: [own],
        });
        renderWithIntl(
            <YoursBlock
                studies={model.studies}
                courses={[]}
                onNewStudy={vi.fn()}
                onAddToPlan={vi.fn()}
            />,
        );
        expect(within(screen.getByTestId('reader-study-row')).getByAltText('')).toHaveAttribute(
            'src',
            coverUrl,
        );
    });

    it('keeps the custom task count when the timeline does not identify the games it credits', () => {
        const model = buildOverview({
            user: user({
                customTasks: [najdorfTask],
                progress: {
                    [najdorfTask.id]: {
                        requirementId: najdorfTask.id,
                        counts: { ALL_COHORTS: 4 },
                        minutesSpent: {},
                        updatedAt: '',
                    },
                },
            }),
            requirements: [],
            courses: [],
            entries: [],
            books: new Map([[najdorfTask.id, part]]),
            historyComplete: true,
        });
        renderWithIntl(
            <YoursBlock
                studies={model.studies}
                courses={[]}
                onNewStudy={vi.fn()}
                onAddToPlan={vi.fn()}
            />,
        );
        expect(screen.getByText('4 of 31 studied')).toBeVisible();
        expect(screen.getByText('6 milestones')).toBeVisible();
        expect(screen.queryByRole('link', { name: /Up next/ })).toBeNull();
    });
});

describe('CohortBlock: Manage', () => {
    afterEach(() => {
        cleanup();
    });

    const studies = () =>
        buildOverview({
            user: user({ dojoCohort: '1000-1100' }),
            requirements: [silmanPart1],
            courses: [],
            entries: [],
        }).cohortStudies;

    it('links an admin to the management page of the course beside Contents', () => {
        renderWithIntl(
            <CohortBlock
                studies={studies()}
                user={user({ dojoCohort: '1000-1100', isAdmin: true })}
            />,
        );

        expect(screen.getByRole('link', { name: 'Manage' }).getAttribute('href')).toBe(
            '/study/course/STUDY/silman-1/manage',
        );
    });

    it('uses the first assigned part for the home cover and manager while the workbook pointer continues in the second', () => {
        const studies = buildOverview({
            user: user({
                dojoCohort: '1000-1100',
                progress: {
                    polgar: {
                        requirementId: 'polgar',
                        counts: { '1000-1100': 510, ALL_COHORTS: 510 },
                        minutesSpent: {},
                        updatedAt: '',
                    },
                },
            }),
            requirements: [polgarTask],
            courses: [
                { ...polgarPart1, coverUrl: '/task-cover.png' },
                { ...polgarPart2, coverUrl: '/later-cover.png' },
            ],
            entries: [],
        }).cohortStudies;
        renderWithIntl(<CohortBlock studies={studies} user={user({ isAdmin: true })} />);
        expect(studies[0].nextPosition).toBe(511);
        expect(screen.getByAltText('')).toHaveAttribute('src', '/task-cover.png');
        expect(screen.getByRole('link', { name: 'Manage' })).toHaveAttribute(
            'href',
            '/study/course/STUDY/polgar-1/manage?task=polgar',
        );
        expect(screen.getByRole('link', { name: 'Contents' })).toHaveAttribute(
            'href',
            '/study/polgar?view=contents',
        );
        expect(screen.getByTestId('reader-continue')).toHaveAttribute('href', '/study/polgar');
    });

    it('does not offer the course-wide manager to a member who can edit only a later part', () => {
        const owner = user({ dojoCohort: '1000-1100' });
        const studies = buildOverview({
            user: owner,
            requirements: [
                {
                    ...polgarTask,
                    material: [
                        { kind: 'COURSE', courseType: 'STUDY', courseId: 'polgar-1' },
                        { kind: 'COURSE', courseType: 'MEMBER', courseId: 'student.later' },
                    ],
                },
            ],
            courses: [
                {
                    ...polgarPart2,
                    type: CourseType.Member,
                    id: 'student.later',
                    owner: owner.username,
                },
            ],
            entries: [],
        }).cohortStudies;
        renderWithIntl(<CohortBlock studies={studies} user={owner} />);
        expect(screen.queryByRole('link', { name: 'Manage' })).toBeNull();
    });

    it('allows a subscribed owner to manage personal material assigned to the task', () => {
        const owner = user({ dojoCohort: '1000-1100' });
        const course = {
            ...cohortCourse,
            type: CourseType.Member,
            id: owner.username + '.endgames',
            owner: owner.username,
        };
        const task = {
            ...silmanPart1,
            material: [{ kind: 'COURSE' as const, courseType: course.type, courseId: course.id }],
        };
        const studies = buildOverview({
            user: owner,
            requirements: [task],
            courses: [course],
            entries: [],
        }).cohortStudies;
        renderWithIntl(<CohortBlock studies={studies} user={owner} />);
        expect(screen.getByRole('link', { name: 'Manage' })).toHaveAttribute(
            'href',
            '/study/course/MEMBER/student.endgames/manage',
        );
    });

    it('offers Manage to nobody who may not edit the course', () => {
        renderWithIntl(
            <CohortBlock studies={studies()} user={user({ dojoCohort: '1000-1100' })} />,
        );

        expect(screen.getByRole('link', { name: 'Contents' })).toBeTruthy();
        expect(screen.queryByRole('link', { name: 'Manage' })).toBeNull();
    });
});
