/** Keep each lesson attempt in this tab across modes, chapters and reloads. */
import type { Chess } from '@jackstenglein/chess';
import type { LessonEvent, Side } from './courseEditor';
import { fnv1a } from './fnv1a';
import type { LessonStatsState } from './lessonStats';

const PREFIX = 'study.lessonProgress:';

export interface LessonProgress {
    /** Another version of the chapter starts over. */
    revision: string;
    /** The events since the attempt began. The player replays them to restore it. */
    events: LessonEvent[];
    /** The ply under review, 0 for the first position. Absent outside a review. */
    page?: number;
    /** The student chose Play again, so a saved completion must not replace this attempt. */
    replaying: boolean;
    stats: LessonStatsState;
}

/** The student can also change the main line of a personal copy in Read before it is saved. */
export function lessonRevision(pgn: string, side: Side, chess: Chess): string {
    const line = chess.history().map(({ from, to, promotion }) => `${from}${to}${promotion ?? ''}`);
    return fnv1a([side, line.join(' '), pgn].join('\n'));
}

export function saveLessonProgress(key: string, progress: LessonProgress) {
    try {
        sessionStorage.setItem(PREFIX + key, JSON.stringify(progress));
    } catch {
        // Storage can be full or disabled. The lesson still works until the board closes.
    }
}

export function loadLessonProgress(key: string, revision: string): LessonProgress | undefined {
    try {
        const saved = JSON.parse(
            sessionStorage.getItem(PREFIX + key) ?? 'null',
        ) as LessonProgress | null;
        return saved?.revision === revision ? saved : undefined;
    } catch {
        return undefined;
    }
}
