import { inSeason } from './recapYear';
import { WrappedStatus } from './useWrappedStatus';

/** The badge images already in the profile folder, starting at the first postmortem year. */
const BADGE_PNG_START = 2023;
const BADGE_PNG_COUNT = 3;

export function hasBadgePng(year: number): boolean {
    return year >= BADGE_PNG_START && year < BADGE_PNG_START + BADGE_PNG_COUNT;
}

/** Header and profile banner. They exist only in season, and only when a Wrapped is ready. */
export function showLoudEntry(status: WrappedStatus, now: Date): boolean {
    return status === 'ready' && inSeason(now);
}

/** The generated disc. It is shown all year when that year has a Wrapped and no badge image. */
export function showGeneratedBadge(status: WrappedStatus, year: number): boolean {
    return status === 'ready' && !hasBadgePng(year);
}
