import { lessonStatsEnabled, postLessonReport } from '@/api/lessonStatsApi';
import { RefObject, useCallback, useEffect, useRef } from 'react';
import type { LessonEvent, LessonResult, LessonState } from './courseEditor';
import { createLessonStats, LessonStatsSource, LessonStatsState } from './lessonStats';
import { useAlwaysShowHints } from './ReaderTextSettings';

/**
 * Call the returned function after each `reduceLesson` with the previous state, event and result.
 * It updates `stats`, which the lesson saves with the attempt. Omit the source to skip reports.
 */
export function useLessonStats(
    source: LessonStatsSource | undefined,
    stats: RefObject<LessonStatsState>,
    post: typeof postLessonReport = postLessonReport,
) {
    const [alwaysShowHints] = useAlwaysShowHints();
    const hints = useRef(alwaysShowHints);
    useEffect(() => {
        hints.current = alwaysShowHints;
    }, [alwaysShowHints]);

    return useCallback(
        (previous: LessonState, event: LessonEvent, result: LessonResult) => {
            if (!source || !lessonStatsEnabled()) return;
            try {
                const observe = createLessonStats(source.item, stats.current, (report) => {
                    post(source.course, report).catch(() => undefined);
                });
                observe(previous, event, result, hints.current);
            } catch {
                // A failed report must never interrupt the lesson or prevent a progress mark.
            }
        },
        [source, stats, post],
    );
}
