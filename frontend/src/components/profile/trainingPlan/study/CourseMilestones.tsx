import { useEffect, useState } from 'react';
import { CourseRef, courseStore } from './courseEditor';
import { MilestoneStrip } from './milestones';

/** Use the count from the list until the Reader loads a newer version of the course. */
export function CourseMilestones({ type, id, count }: CourseRef & { count: number }) {
    const [latestCount, setLatestCount] = useState<number>();
    useEffect(
        () =>
            courseStore.subscribe(
                { type, id },
                (course) => setLatestCount(course?.milestoneCount ?? 0),
                { refreshOnVisible: false, includeCurrent: true },
            ),
        [type, id],
    );
    const total = latestCount ?? count;
    return total > 0 ? <MilestoneStrip count={total} /> : null;
}
