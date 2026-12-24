import { CourseType } from '@/database/course';
import { compareRequirements, Requirement, RequirementStatus } from '@/database/requirement';
import { ALL_COHORTS, dojoCohorts } from '@/database/user';
import { cohortRangeFromCohorts } from '../courseEditor';

interface TaskAssignment {
    task: Requirement;
    cohorts: string[];
    order: number;
}

export type CourseAssignments = Map<string, TaskAssignment[]>;

export function indexCourseAssignments(requirements: Requirement[]): CourseAssignments {
    const courses: CourseAssignments = new Map();
    let order = 0;
    for (const task of [...requirements].sort(compareRequirements)) {
        if (task.status === RequirementStatus.Archived || !task.material?.length) continue;
        const cohorts = dojoCohorts.filter(
            (cohort) => task.counts[cohort] !== undefined || task.counts[ALL_COHORTS] !== undefined,
        );
        const seen = new Set<string>();
        for (const ref of task.material) {
            if (
                ref.kind !== 'COURSE' ||
                ref.courseType !== CourseType.Study ||
                seen.has(ref.courseId)
            )
                continue;
            seen.add(ref.courseId);
            const assignments = courses.get(ref.courseId) ?? [];
            assignments.push({ task, cohorts, order: order++ });
            courses.set(ref.courseId, assignments);
        }
    }
    return courses;
}

export function cohortRanges(cohorts: string[]) {
    const runs: string[][] = [];
    let run: string[] = [];
    for (const cohort of dojoCohorts) {
        if (cohorts.includes(cohort)) {
            if (!run.length) runs.push(run);
            run.push(cohort);
        } else {
            run = [];
        }
    }
    return runs.map(cohortRangeFromCohorts).join(', ');
}

export function assignmentTitle(task: Requirement, cohort: string) {
    if (!task.name.includes('{{count}}')) return task.name;
    const target = task.counts[cohort] ?? task.counts[ALL_COHORTS];
    const targets = Object.values(task.counts);
    const min = Math.min(...targets);
    const max = Math.max(...targets);
    const range = min === max ? String(min) : `${min}–${max}`;
    return task.name.replaceAll('{{count}}', String(target ?? (targets.length ? range : '–')));
}
