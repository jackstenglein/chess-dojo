import type { DrillGrade } from './DrillCardBoard';

/**
 * Openings-drill XP (forger-inspired, without puzzle ratings).
 * - First-try correct (not revealed): +10 — mirrors forger “at your level”
 * - Correct after a miss (not revealed): +3
 * - Revealed: +0
 */
export function drillXpForGrade(grade: Pick<DrillGrade, 'revealed' | 'attempts'>): number {
    if (grade.revealed) {
        return 0;
    }
    if (grade.attempts <= 1) {
        return 10;
    }
    return 3;
}

/** True when the card counts as a successful recall for accuracy. */
export function drillGradeIsCorrect(grade: Pick<DrillGrade, 'revealed' | 'rating'>): boolean {
    return !grade.revealed && grade.rating >= 3;
}

/** Format ms as m:ss for the session/run clock. */
export function formatRunClock(ms: number): string {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
}

/** Format ms as N.Ns for the per-position clock. */
export function formatPositionClock(ms: number): string {
    const sec = Math.max(0, ms / 1000);
    return `${sec.toFixed(1)}s`;
}

/** Compact session duration for the This Session card (whole minutes). */
export function formatSessionMinutes(ms: number): string {
    const minutes = Math.max(0, Math.floor(ms / 60000));
    return `${minutes} min`;
}
