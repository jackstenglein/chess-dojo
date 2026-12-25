/**
 * The character moments of the story.
 * Each one is read straight from the member's record and appears only when its rule passes.
 * No React here.
 */

import { MIN_GAMES_FOR_ELO } from '@jackstenglein/chess-dojo-common/src/ratings/timeManagement';
import { positive, YearReviewCardSource } from './cardModel';

/** The part of the public user record the moments read. Every field may be missing. */
export interface MomentUserSource {
    timeManagementRating?: {
        currentRating?: number | null;
        numGames?: number | null;
        area?: number | null;
    } | null;
}

export type ClockPace = 'fast' | 'slow';

/**
 * How the member uses the clock in long games.
 * The rating is the member's current aggregate, not a figure for one year.
 */
export interface ClockMoment {
    /** Fast is ahead of the ideal clock curve (the rabbit), slow is behind it (the turtle). */
    pace: ClockPace;
    rating: number;
    games: number;
}

function wholePositive(value: number | null | undefined): number | null {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 1) {
        return null;
    }
    return Math.floor(value);
}

/**
 * The clock moment, or null when the member sits on the ideal curve or has too few games for the
 * site to show the rating without a question mark.
 */
export function clockMoment(user: MomentUserSource | null | undefined): ClockMoment | null {
    const source = user?.timeManagementRating;
    const rating = wholePositive(source?.currentRating);
    const games = wholePositive(source?.numGames);
    const area = source?.area;
    if (rating === null || games === null || games < MIN_GAMES_FOR_ELO) {
        return null;
    }
    if (typeof area !== 'number' || !Number.isFinite(area) || area === 0) {
        return null;
    }
    return {
        pace: area > 0 ? 'fast' : 'slow',
        rating,
        games,
    };
}

const MONTH_KEYS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];

/** A run counts a month once the member logged an hour in it. */
const RUN_MIN_MINUTES = 60;
/** Shorter runs are not a moment. */
const RUN_MIN_MONTHS = 3;

/** The longest unbroken run of months with training. `from` and `to` are month keys, 01 to 12. */
export interface RunMoment {
    months: number;
    from: string;
    to: string;
}

function monthMinutes(review: YearReviewCardSource, month: string): number {
    return positive(review.total?.minutesSpent?.byPeriod?.[month]) ?? 0;
}

/** The longest run of consecutive months with at least an hour logged, or null under three months. */
export function runMoment(review: YearReviewCardSource): RunMoment | null {
    let best: RunMoment | null = null;
    let start = -1;
    for (let index = 0; index <= MONTH_KEYS.length; index++) {
        const active =
            index < MONTH_KEYS.length && monthMinutes(review, MONTH_KEYS[index]) >= RUN_MIN_MINUTES;
        if (active) {
            if (start < 0) {
                start = index;
            }
            continue;
        }
        if (start >= 0) {
            const months = index - start;
            if (months >= RUN_MIN_MONTHS && (best === null || months > best.months)) {
                best = { months, from: MONTH_KEYS[start], to: MONTH_KEYS[index - 1] };
            }
            start = -1;
        }
    }
    return best;
}
