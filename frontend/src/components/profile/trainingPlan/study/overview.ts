import { canOpenCourse, Course, CourseType } from '@/database/course';
import {
    CustomTask,
    getCurrentCount,
    hasMaterial,
    Requirement,
    TaskMaterial,
} from '@/database/requirement';
import { TimelineEntry } from '@/database/timeline';
import { ALL_COHORTS, User } from '@/database/user';
import { itemsOf, sliceBook, StudyBook, StudyItem } from './book';
import type { CourseSummary } from './courseEditor';
import { MilestoneModel, taskMilestonePath } from './milestoneModel';
import {
    bookMapping,
    cohortSlice,
    doneKeys,
    isWorkbook,
    pointerDone,
    studyEntry,
    StudyEntry,
    taskTitle,
} from './selectors';

/** The Reader can show the next item before it loads the entire book. */
export type OverviewBook = StudyBook & {
    partial?: boolean;
    /** A saved course can be newer than the summary index, even before it has any chapters. */
    firstCourse?: Pick<Course, 'type' | 'id' | 'owner' | 'name' | 'kind' | 'coverUrl'>;
};

export interface OverviewInput {
    user: User;
    requirements: Requirement[];
    courses: Course[];
    ownCourses?: CourseSummary[];
    /** Timeline entries in any order. The newest entries determine the last activity. */
    entries: TimelineEntry[];
    /** Maps task IDs to loaded books so the Reader can find the next item's name. */
    books?: Map<string, OverviewBook>;
    historyComplete?: boolean;
}

/** A training plan task with material for the member's cohort. */
export interface CohortStudy {
    task: Requirement;
    courseParts: ({ type: string; id: string; owner: string } & Pick<
        Course,
        'coverUrl' | 'kind'
    >)[];
    milestones?: MilestoneModel & { needsHistory?: boolean };
    /** Workbook progress and totals use the task's unit and exclude its starting offset. */
    done: number;
    total: number;
    started: boolean;
    courseName?: string;
    lastEntry?: StudyEntry;
    /** The task title includes the cohort's target. */
    name: string;
    /**
     * For sets, show the item after the last mark or fall back to the first item. Workbooks use
     * `nextPosition`.
     */
    next?: StudyItem;
    /** True for a workbook, which the member reads in order with one count across cohorts. */
    workbook: boolean;
    /** The task's lowercase suffix identifies the unit. An empty suffix means games. */
    unit: string;
    /** Workbook tiles show the next position even before the book loads. */
    nextPosition?: number;
}

/** A custom task with material. */
export interface StudyRow {
    task: CustomTask;
    milestones?: MilestoneModel & { needsHistory?: boolean };
    done: number;
    total: number;
    source: TaskMaterial;
    course?: Pick<Course, 'name' | 'coverUrl' | 'kind'>;
    lastEntry?: TimelineEntry;
}

export interface CourseRow {
    course: Course;
    /** Whether the course includes the member's cohort. Other courses require Show more. */
    inCohort: boolean;
}

export interface OverviewModel {
    cohortStudies: CohortStudy[];
    studies: StudyRow[];
    courses: CourseRow[];
}

function newestFirst(entries: TimelineEntry[]): TimelineEntry[] {
    return [...entries].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function total(task: Requirement | CustomTask, cohort: string): number {
    return task.counts[cohort] ?? task.counts[ALL_COHORTS] ?? 0;
}

function courseOf(input: OverviewInput, material: TaskMaterial | undefined, taskId: string) {
    if (material?.kind !== 'COURSE') return undefined;
    const first = input.books?.get(taskId)?.firstCourse;
    if (first?.type === material.courseType && first.id === material.courseId) return first;
    const course = input.courses.find(
        (c) => c.type === material.courseType && c.id === material.courseId,
    );
    if (course) return course;
    const own = input.ownCourses?.find(
        (c) => c.ref.type === material.courseType && c.ref.id === material.courseId,
    );
    return own && { ...own, owner: input.user.username };
}

function nextItem(book: OverviewBook | undefined, lastEntry: StudyEntry | undefined) {
    if (!book) {
        return undefined;
    }
    const items = itemsOf(book);
    const lastKey = lastEntry?.studyInfo.items.at(-1)?.key;
    const index = lastKey ? items.findIndex((item) => item.key === lastKey) : -1;
    if (book.partial && lastKey && (index === -1 || index === items.length - 1)) return undefined;
    return items[index + 1] ?? items[0];
}

function taskMilestones(
    input: OverviewInput,
    task: Requirement | CustomTask,
    cohort: string,
    pointer: number,
) {
    const book = input.books?.get(task.id);
    if (!book?.chapters.some((chapter) => chapter.milestones) || book.partial) return undefined;
    const all = itemsOf(book);
    const mapping = bookMapping(task, all.length);
    const items = cohortSlice(all, task, cohort, mapping);
    const visible = sliceBook(book, items);
    const marks = doneKeys(input.entries, task.id);
    for (const key of pointerDone(items, pointer, mapping, marks)) marks.add(key);
    return taskMilestonePath(
        visible,
        { task, mapping, currentCount: pointer },
        marks,
        input.historyComplete === true,
    );
}

/** Build the Reader overview from loaded data without making requests. */
export function buildOverview(input: OverviewInput): OverviewModel {
    const { user, requirements, courses } = input;
    const entries = newestFirst(input.entries);
    const studied = entries.map(studyEntry).filter((entry) => entry !== undefined);
    const cohort = user.dojoCohort;

    const cohortStudies: CohortStudy[] = requirements
        .filter(hasMaterial)
        .filter(
            (task) => task.counts[cohort] !== undefined || task.counts[ALL_COHORTS] !== undefined,
        )
        .map((task) => {
            const progress = user.progress[task.id];
            const lastEntry = studied.find((entry) => entry.requirementId === task.id);
            const workbook = isWorkbook(task);
            const start = workbook ? task.startCount : 0;
            const pointer = getCurrentCount({
                cohort,
                requirement: task,
                progress,
                timeline: entries,
            });
            const target = total(task, cohort);
            const totalUnits = Math.max(0, target - start);
            return {
                task,
                courseParts: (task.material ?? []).flatMap((material) => {
                    if (material.kind !== 'COURSE') return [];
                    const loaded =
                        input.books
                            ?.get(task.id)
                            ?.chapters.find(
                                (chapter) =>
                                    chapter.course?.type === material.courseType &&
                                    chapter.course.id === material.courseId,
                            )?.course ?? courseOf(input, material, task.id);
                    return [
                        {
                            type: material.courseType,
                            id: material.courseId,
                            owner: loaded?.owner ?? '',
                            coverUrl: loaded?.coverUrl,
                            kind: loaded?.kind,
                        },
                    ];
                }),
                milestones: taskMilestones(input, task, cohort, pointer),
                name: taskTitle(task, cohort),
                done: Math.min(totalUnits, Math.max(0, pointer - start)),
                total: totalUnits,
                started: Boolean(
                    pointer > start ||
                    lastEntry ||
                    progress?.minutesSpent?.[cohort] ||
                    entries.some(
                        (entry) =>
                            entry.requirementId === task.id &&
                            entry.cohort === cohort &&
                            (entry.minutesSpent > 0 || entry.newCount > entry.previousCount),
                    ),
                ),
                // A single course name would mislabel a book with several parts.
                courseName:
                    task.material?.length === 1
                        ? courseOf(input, task.material[0], task.id)?.name
                        : undefined,
                lastEntry,
                // The study page maps a workbook position to an item once it has the full book.
                next: workbook ? undefined : nextItem(input.books?.get(task.id), lastEntry),
                workbook,
                unit: task.progressBarSuffix.trim().toLowerCase(),
                // If the count is below the starting offset, show the first position.
                nextPosition:
                    workbook && pointer < target ? Math.max(pointer, start) + 1 : undefined,
            };
        });

    // Like the training plan, show only custom tasks with a count for the member's cohort.
    const customTasks = (user.customTasks ?? []).filter(
        (task) => hasMaterial(task) && task.counts[cohort] !== undefined,
    );
    const studies: StudyRow[] = customTasks
        .flatMap((task): StudyRow[] => {
            const source = task.material?.[0];
            if (!source) return [];
            const progress = user.progress[task.id];
            const done = getCurrentCount({
                cohort,
                requirement: task,
                progress,
                timeline: entries,
            });
            return [
                {
                    task,
                    done,
                    milestones: taskMilestones(input, task, cohort, done),
                    total: total(task, cohort),
                    source,
                    course: courseOf(
                        input,
                        task.material?.find((part) => part.kind === 'COURSE'),
                        task.id,
                    ),
                    lastEntry: entries.find((e) => e.requirementId === task.id),
                },
            ];
        })
        .sort((a, b) => {
            if (a.lastEntry && b.lastEntry) {
                return b.lastEntry.createdAt.localeCompare(a.lastEntry.createdAt);
            }
            return a.lastEntry ? -1 : b.lastEntry ? 1 : 0;
        });

    const studiedCourses = new Set(
        customTasks.flatMap((task) =>
            (task.material ?? []).flatMap((m) => (m.kind === 'COURSE' ? [m.courseId] : [])),
        ),
    );
    const courseRows: CourseRow[] = courses
        .filter(
            (course) =>
                course.type !== CourseType.Study &&
                !studiedCourses.has(course.id) &&
                canOpenCourse(user, course),
        )
        .map((course) => ({ course, inCohort: course.cohorts.includes(cohort) }));

    return { cohortStudies, studies, courses: courseRows };
}
