import { axiosService } from './axiosService';

/** The reader's attempts at one position. */
export interface LessonTurnReport {
    /** The moves before the question in UCI, separated by spaces. Empty at the start position. */
    path: string;
    /** Distinct wrong moves in the order played. The first try is `wrong[0]`, or else the answer. */
    wrong: string[];
    /** The move that ended the question. Missing if the reader left it open. */
    answer?: { move: string; kind: 'right' | 'accepted' };
    /** Whether the hint first appeared on request or through "Always show hints". */
    hint?: 'user' | 'auto';
    solutionShown?: true;
}

/** The body of `POST /courses/{type}/{id}/lesson-stats`. It must never identify the reader. */
export interface LessonReport {
    /** Reuse this UUID when retrying the same report. */
    id: string;
    /** The course item's ID, which survives moves within the course. */
    item: string;
    turn?: LessonTurnReport;
    /** The reader played the lesson to its end. */
    completed?: true;
}

/** Off until the route is deployed. */
export function lessonStatsEnabled(): boolean {
    return process.env.NEXT_PUBLIC_LESSON_STATS_ENABLED === 'true';
}

/**
 * Adds a report to the lesson's anonymous counters. `axiosService` attaches the ID token.
 * @param options Set `keepalive` to let the request continue after the page unloads.
 */
export async function postLessonReport(
    course: { type: string; id: string },
    report: LessonReport,
    options?: { keepalive?: boolean },
): Promise<void> {
    await axiosService.post(
        `/courses/${encodeURIComponent(course.type)}/${encodeURIComponent(course.id)}/lesson-stats`,
        report,
        {
            functionName: 'postLessonReport',
            omitPayloadFromLogs: true,
            // Only the fetch adapter supports keepalive.
            ...(options?.keepalive ? { adapter: 'fetch', fetchOptions: { keepalive: true } } : {}),
        },
    );
}
