import { isAxiosError } from 'axios';

/**
 * The year a member's recap is about.
 * December is the current calendar year. January through November are the year before.
 */
export function recapYear(now: Date): number {
    return now.getMonth() === 11 ? now.getFullYear() : now.getFullYear() - 1;
}

/** True from December 1 through January 31, the window for the loud entry points. */
export function inSeason(now: Date): boolean {
    const month = now.getMonth();
    return month === 11 || month === 0;
}

/**
 * A 404 for the recap year or a later year. Earlier years keep the ordinary not-found page.
 */
export function isPostmortemNotReady(year: string, error: unknown, now: Date): boolean {
    if (!/^\d{4}$/.test(year) || Number(year) < recapYear(now)) {
        return false;
    }
    return isAxiosError(error) && error.response?.status === 404;
}

/**
 * Where `/postmortem` sends a member.
 * The recap year when that request answers, otherwise the year before it.
 */
export function postmortemRedirectYear(now: Date, recapYearAnswers: boolean): number {
    const year = recapYear(now);
    return recapYearAnswers ? year : year - 1;
}

/** Earlier years to check for a link. A count, not a calendar year someone has to bump. */
export const EARLIER_YEAR_LOOKBACK = 8;

export function earlierYears(beforeYear: number, lookback = EARLIER_YEAR_LOOKBACK): number[] {
    if (!Number.isInteger(beforeYear)) {
        return [];
    }
    const years: number[] = [];
    for (let offset = 1; offset <= lookback; offset += 1) {
        years.push(beforeYear - offset);
    }
    return years;
}

/** The newest year before `beforeYear` for which `exists` resolves true. */
export async function latestExistingYear(
    beforeYear: number,
    exists: (year: number) => Promise<boolean>,
    isCancelled: () => boolean = () => false,
): Promise<number | null> {
    for (const year of earlierYears(beforeYear)) {
        if (isCancelled()) {
            return null;
        }
        if (await exists(year)) {
            return year;
        }
    }
    return null;
}
