import { ALL_COHORTS, SubscriptionStatus } from '@/database/user';
import { describe, expect, it } from 'vitest';
import { buildOverview } from './overview';
import {
    cohortBook,
    courses,
    folderTask,
    member,
    memberAt1000,
    memberEntries,
    najdorfTask,
    polgarPartBook,
    polgarTask,
    requirements,
    user,
} from './overviewFixtures';

const books = new Map([['study-1500-1600', cohortBook]]);

describe('buildOverview', () => {
    it('describes a member in 1500-1600 with progress and two custom studies', () => {
        const model = buildOverview({
            user: member,
            requirements,
            courses,
            entries: memberEntries,
            books,
        });

        expect(model.cohortStudies).toHaveLength(1);
        expect(model.cohortStudies[0]).toMatchObject({
            done: 5,
            total: 22,
            started: true,
            unit: 'games',
            lastEntry: { id: 'e1' },
            next: { name: 'Game 6' },
        });

        expect(model.studies.map((s) => s.task.id)).toEqual(['folder-task', 'najdorf-task']);
        expect(model.studies[0]).toMatchObject({ done: 3, total: 12, lastEntry: { id: 'e2' } });
        expect(model.studies[1]).toMatchObject({ done: 0, total: 31 });
        expect(model.studies[1].lastEntry).toBeUndefined();

        expect(model.courses.map((c) => [c.course.id, c.inCohort])).toEqual([
            ['french', true],
            ['caro', true],
            ['e4', false],
        ]);

        expect(model.cohortStudies[0].nextPosition).toBeUndefined();
    });

    it('names the item after the last one marked in the newest study entry', () => {
        const newer = {
            ...memberEntries[0],
            id: 'e0',
            createdAt: '2026-09-11T00:00:00Z',
            studyInfo: {
                items: [
                    {
                        key: cohortBook.chapters[0].items[0].key,
                        name: 'Game 1',
                        minutes: 10,
                        at: '2026-09-11T00:00:00Z',
                    },
                    {
                        key: cohortBook.chapters[1].items[0].key,
                        name: 'Game 2',
                        minutes: 10,
                        at: '2026-09-11T00:10:00Z',
                    },
                ],
            },
        };
        const model = buildOverview({
            user: member,
            requirements,
            courses,
            entries: [memberEntries[0], newer],
            books,
        });
        expect(model.cohortStudies[0]).toMatchObject({
            lastEntry: { id: 'e0' },
            next: { name: 'Game 3' },
        });
    });

    it('starts a new member on the first game with zero progress', () => {
        const model = buildOverview({
            user: user({ dojoCohort: '1800-1900' }),
            requirements,
            courses,
            entries: [],
            books: new Map([['study-1800-1900', cohortBook]]),
        });
        expect(model.cohortStudies[0]).toMatchObject({
            done: 0,
            started: false,
            next: { name: 'Game 1' },
        });
        expect(model.cohortStudies[0].lastEntry).toBeUndefined();
        expect(model.studies).toEqual([]);
        expect(model.courses.map((c) => [c.course.id, c.inCohort])).toEqual([
            ['najdorf', false],
            ['french', false],
            ['caro', false],
            ['e4', true],
        ]);
    });

    it("excludes a custom study with no count for the member's cohort", () => {
        const foreign = { ...folderTask, id: 'foreign', counts: { '2000-2100': 12 } };
        const model = buildOverview({
            user: user({ customTasks: [foreign, najdorfTask] }),
            requirements,
            courses,
            entries: [],
        });
        expect(model.studies.map((s) => s.task.id)).toEqual(['najdorf-task']);
    });

    it('leaves the next game unknown until the course is loaded', () => {
        const model = buildOverview({
            user: member,
            requirements,
            courses,
            entries: memberEntries,
        });
        expect(model.cohortStudies[0].next).toBeUndefined();
    });

    it.each([4, 5])(
        'waits for the next part when the last mark is game 5 and only %i games have loaded',
        (length) => {
            const partial = {
                ...cohortBook,
                chapters: cohortBook.chapters.slice(0, length),
                partial: true,
            };
            const input = {
                user: member,
                requirements,
                courses,
                entries: memberEntries,
            };
            const loading = buildOverview({
                ...input,
                books: new Map([['study-1500-1600', partial]]),
            });
            expect(loading.cohortStudies[0].next).toBeUndefined();
            expect(buildOverview({ ...input, books }).cohortStudies[0].next?.name).toBe('Game 6');
        },
    );

    it('leaves the plan empty when all material belongs to other cohorts', () => {
        const model = buildOverview({
            user: user({ dojoCohort: '0-300' }),
            requirements,
            courses,
            entries: [],
        });
        expect(model.cohortStudies).toEqual([]);
    });

    it('lists own and shared requirements once each, including a workbook with several parts', () => {
        const shared = { ...requirements[0], id: 'shared', counts: { [ALL_COHORTS]: 12 } };
        const model = buildOverview({
            user: member,
            requirements: [
                ...requirements,
                shared,
                { ...shared, id: 'no-material', material: [] },
                polgarTask,
            ],
            courses,
            entries: memberEntries,
        });
        expect(model.cohortStudies.map((s) => s.task.id)).toEqual([
            'study-1500-1600',
            'shared',
            'polgar',
        ]);
        expect(model.cohortStudies[1]).toMatchObject({ total: 12, started: false });
        expect(model.cohortStudies[2]).toMatchObject({ total: 1244, started: false });
        expect(model.cohortStudies[2].courseParts.map((part) => part.id)).toEqual([
            'polgar-1',
            'polgar-2',
        ]);
    });

    it('recognizes time logged in the current cohort even without a Reader mark', () => {
        const entry = {
            ...memberEntries[0],
            studyInfo: undefined,
            minutesSpent: 12,
            cohort: member.dojoCohort,
        };
        const input = { user: user({}), requirements, courses };
        const own = buildOverview({ ...input, entries: [entry] });
        expect(own.cohortStudies[0]).toMatchObject({ done: 0, started: true });
        const other = buildOverview({ ...input, entries: [{ ...entry, cohort: '1800-1900' }] });
        expect(other.cohortStudies[0].started).toBe(false);
    });

    it('hides courses from free members', () => {
        const model = buildOverview({
            user: user({ subscriptionStatus: SubscriptionStatus.NotSubscribed }),
            requirements,
            courses,
            entries: [],
        });
        expect(model.courses).toEqual([]);
    });
});

describe('buildOverview: a workbook', () => {
    const input = {
        user: memberAt1000,
        requirements: [...requirements, polgarTask],
        courses,
        entries: [],
    };

    it('counts workbook progress from the starting offset and shows the next position', () => {
        const model = buildOverview({ ...input, books: new Map([['polgar', polgarPartBook]]) });
        const polgar = model.cohortStudies.find((s) => s.task.id === 'polgar');
        expect(polgar).toMatchObject({
            name: 'Solve Polgar M2s through Problem 650',
            done: 114,
            total: 344,
            unit: 'exercises',
            nextPosition: 421,
            started: true,
        });
        // The study page picks a workbook's item from the whole book and its mapping.
        expect(polgar?.next).toBeUndefined();
    });

    it('starts a workbook at its first position when the count is below the start', () => {
        const below = user({
            dojoCohort: '1000-1100',
            progress: {
                polgar: {
                    requirementId: 'polgar',
                    counts: { ALL_COHORTS: 2 },
                    minutesSpent: {},
                    updatedAt: '',
                },
            },
        });
        const model = buildOverview({ ...input, user: below });
        const polgar = model.cohortStudies.find((s) => s.task.id === 'polgar');
        expect(polgar).toMatchObject({ done: 0, nextPosition: 307 });
        expect(polgar?.courseName).toBeUndefined();
    });

    it('clamps done to the cohort target', () => {
        const ahead = user({
            dojoCohort: '1000-1100',
            progress: {
                polgar: {
                    requirementId: 'polgar',
                    counts: { ALL_COHORTS: 800 },
                    minutesSpent: {},
                    updatedAt: '',
                },
            },
        });
        const model = buildOverview({ ...input, user: ahead });
        const polgar = model.cohortStudies.find((s) => s.task.id === 'polgar');
        expect(polgar).toMatchObject({ done: 344, total: 344 });
        expect(polgar?.nextPosition).toBeUndefined();
    });

    it('has no next position once the target is reached', () => {
        const done = user({
            dojoCohort: '1000-1100',
            progress: {
                polgar: {
                    requirementId: 'polgar',
                    counts: { ALL_COHORTS: 650 },
                    minutesSpent: {},
                    updatedAt: '',
                },
            },
        });
        const model = buildOverview({ ...input, user: done });
        const polgar = model.cohortStudies.find((s) => s.task.id === 'polgar');
        expect(polgar).toMatchObject({ done: 344, total: 344 });
        expect(polgar?.nextPosition).toBeUndefined();
    });
});
