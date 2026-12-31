import { axiosService } from './axiosService';

/** The reader's attempts at one position. */
export interface LessonTurnReport {
    /** Space-separated UCI moves leading to this position. Empty at the start. */
    path: string;
    /** Distinct wrong moves in the order played. */
    wrong: string[];
    /** The move that ended the turn. Absent if the reader started over before answering. */
    answer?: { move: string; kind: 'right' | 'accepted' };
    /** Whether the hint first appeared on request or through "Always show hints". */
    hint?: 'user' | 'auto';
    solutionShown?: true;
}

/** The body of `POST /courses/{type}/{id}/lesson-stats`. It must never identify the reader. */
export interface LessonReport {
    /** Reuse this UUID when retrying the same report. */
    id: string;
    /** Moving an item within the course preserves its ID. */
    item: string;
    turn?: LessonTurnReport;
    /** The reader played the lesson to its end. */
    completed?: true;
}

/** Enable only after deploying the lesson stats endpoint. */
export function lessonStatsEnabled(): boolean {
    return process.env.NEXT_PUBLIC_LESSON_STATS_ENABLED === 'true';
}

/** Adds a report to the lesson's anonymous counters. `axiosService` attaches the ID token. */
export async function postLessonReport(
    course: { type: string; id: string },
    report: LessonReport,
): Promise<void> {
    await axiosService.post(
        `/courses/${encodeURIComponent(course.type)}/${encodeURIComponent(course.id)}/lesson-stats`,
        report,
        {
            functionName: 'postLessonReport',
            omitPayloadFromLogs: true,
        },
    );
}
