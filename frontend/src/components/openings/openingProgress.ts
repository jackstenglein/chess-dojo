import type { RequirementProgress } from '@/database/requirement';
import { ScoreboardDisplay, getCurrentCount, type Requirement } from '@/database/requirement';

/** The request body of POST /user/progress/v3, without the date. */
export interface OpeningProgressUpdate {
    cohort: string;
    requirementId: string;
    previousCount: number;
    newCount: number;
    incrementalMinutesSpent: number;
    date: null;
    notes: string;
}

/**
 * Builds the progress update for time spent on an Openings activity, the same way the
 * training plan's "Add time" dialog does: minutes tasks count their total time, other tasks
 * move up by `countIncrement`.
 */
export function buildOpeningProgressUpdate({
    cohort,
    requirement,
    progress,
    minutes,
    countIncrement = 0,
    notes,
}: {
    cohort: string;
    requirement: Requirement;
    progress?: RequirementProgress;
    minutes: number;
    countIncrement?: number;
    notes: string;
}): OpeningProgressUpdate {
    const previousCount = getCurrentCount({ cohort, requirement, progress });
    const previousTime = progress?.minutesSpent?.[cohort] ?? 0;
    const isMinutes = requirement.scoreboardDisplay === ScoreboardDisplay.Minutes;

    return {
        cohort,
        requirementId: requirement.id,
        previousCount,
        newCount: isMinutes ? previousTime + minutes : previousCount + countIncrement,
        incrementalMinutesSpent: minutes,
        date: null,
        notes,
    };
}
