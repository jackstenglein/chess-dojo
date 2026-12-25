/**
 * Turns a year review into the words and figures on the postmortem card.
 * No React and no canvas: missing, zero, and non-finite figures are left out.
 */

export const POSTMORTEM_CARD_FOOTER = 'chessdojo.club';

const MAX_ROWS = 4;
const MAX_PERCENTILE = 99;

export interface YearReviewCardPoint {
    value?: number | null;
    percentile?: number | null;
}

export interface YearReviewBreakdown {
    total?: YearReviewCardPoint | null;
    byPeriod?: Record<string, number | null> | null;
    byCategory?: Record<string, number | null> | null;
    byTask?: Record<string, number | null> | null;
}

export interface YearReviewGameBreakdown {
    total?: YearReviewCardPoint | null;
    win?: YearReviewCardPoint | null;
    draw?: YearReviewCardPoint | null;
    loss?: YearReviewCardPoint | null;
    analysis?: YearReviewCardPoint | null;
    /** Results of unpublished games. `total` counts them, `win` to `analysis` do not. */
    winHidden?: number | null;
    drawHidden?: number | null;
    lossHidden?: number | null;
    analysisHidden?: number | null;
}

export interface YearReviewCardRating {
    isPreferred?: boolean | null;
    startRating?: number | null;
    currentRating?: { value?: number | null } | null;
    ratingChange?: number | null;
    /** Rating over the year, oldest first. Absent for a member with no games in the period. */
    history?: ({ date?: string | null; rating?: number | null } | null)[] | null;
}

/**
 * The fields the card reads. Every one may be missing: the public wire is
 * looser than `YearReview`, and a rating system the member does not have is absent.
 */
export interface YearReviewCardSource {
    period?: string | null;
    currentCohort?: string | null;
    displayName?: string | null;
    ratings?: Record<string, YearReviewCardRating | null> | null;
    graduations?: string[] | null;
    total?: {
        dojoPoints?: YearReviewBreakdown | null;
        minutesSpent?: YearReviewBreakdown | null;
        games?: YearReviewGameBreakdown | null;
    } | null;
}

export interface PostmortemCardLabels {
    eyebrow: (period: string) => string;
    cohort: (cohort: string) => string;
    heroRating: string;
    heroRatingSub: (values: { system: string; start: string; current: string }) => string;
    heroGraduations: (count: number) => string;
    heroHours: string;
    heroPoints: string;
    rowTime: string;
    rowPoints: string;
    rowGames: string;
    rowGraduations: string;
    rowRating: string;
    percentilePoints: (percent: number) => string;
    percentileTime: (percent: number) => string;
    /** The same names the rating cards show. */
    formatSystem: (system: string) => string;
    /** The page's own `formatTime`. */
    formatMinutes: (minutes: number) => string;
}

export type PostmortemCardRowId = 'time' | 'points' | 'games' | 'graduations' | 'rating';

export interface PostmortemCardRow {
    id: PostmortemCardRowId;
    label: string;
    value: string;
}

/** One training area's part of the year. */
export interface PostmortemCardShare {
    key: string;
    label: string;
    /** Whole percent of the year, floored. */
    percent: number;
    /** The same part as a fraction of the year, for drawing. */
    share: number;
    color: string;
}

export interface PostmortemCardContent {
    period: string;
    eyebrow: string;
    displayName: string;
    cohort: string | null;
    hero: {
        id: PostmortemCardRowId;
        value: string;
        label: string;
        detail: string | null;
    };
    rows: PostmortemCardRow[];
    percentile: string | null;
    footer: string;
    /** The year's training areas, largest first. Empty when the year has no area minutes. */
    split?: PostmortemCardShare[] | null;
    /**
     * Present when the year has a style title. `area` is the key of the area it comes from, when it
     * comes from one, and `color` is that area's color.
     */
    style?: { title: string; line: string; color?: string; area?: string | null } | null;
    /** How the member uses the clock in long games, when the record says. */
    clock?: { pace: 'fast' | 'slow'; value: string; label: string } | null;
}

interface PreferredRating {
    system: string;
    data: YearReviewCardRating;
}

export function positive(value: number | null | undefined): number | null {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
        return null;
    }
    return value;
}

function text(value: string | null | undefined): string | null {
    if (typeof value !== 'string') {
        return null;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
}

/** Floored, never rounded up, so the card and the story show the same figure. */
function formatCount(locale: string, value: number, fractionDigits: number): string {
    const scale = 10 ** fractionDigits;
    return new Intl.NumberFormat(locale, {
        maximumFractionDigits: fractionDigits,
        minimumFractionDigits: 0,
    }).format(Math.floor(value * scale + 1e-9) / scale);
}

function preferredRating(review: YearReviewCardSource): PreferredRating | null {
    const ratings = review.ratings;
    if (!ratings || typeof ratings !== 'object') {
        return null;
    }
    for (const [system, data] of Object.entries(ratings)) {
        if (data?.isPreferred === true && text(system)) {
            return { system, data };
        }
    }
    return null;
}

function graduationCount(review: YearReviewCardSource): number {
    return Array.isArray(review.graduations) ? review.graduations.length : 0;
}

function pointValue(
    section: { total?: YearReviewCardPoint | null } | null | undefined,
): number | null {
    return positive(section?.total?.value);
}

/**
 * A percentile counts only when its own total is above 0, and only at 50 or more.
 * The figure is floored, and stops at 99: the top member's percentile is 100, and nobody
 * trains more than everyone. Returns null when the line should be omitted.
 */
export function eligiblePercentile(
    section: { total?: YearReviewCardPoint | null } | null | undefined,
): number | null {
    if (pointValue(section) === null) {
        return null;
    }
    const percentile = section?.total?.percentile;
    if (typeof percentile !== 'number' || !Number.isFinite(percentile)) {
        return null;
    }
    const floored = Math.min(MAX_PERCENTILE, Math.floor(percentile));
    return floored >= 50 ? floored : null;
}

/**
 * Builds the card, or returns null when there is no hero or no row besides it.
 */
export function buildPostmortemCard(
    review: YearReviewCardSource,
    labels: PostmortemCardLabels,
    locale: string,
): PostmortemCardContent | null {
    const period = text(review.period) ?? '';
    const minutes = pointValue(review.total?.minutesSpent);
    const points = pointValue(review.total?.dojoPoints);
    const games = positive(review.total?.games?.total?.value);
    const graduations = graduationCount(review);
    const preferred = preferredRating(review);
    const ratingChange = positive(preferred?.data.ratingChange);
    const startRating = positive(preferred?.data.startRating);
    const currentRating = positive(preferred?.data.currentRating?.value);
    const systemLabel = preferred ? labels.formatSystem(preferred.system) : '';

    // A start of 0 means the member has no history, and the change is the whole rating.
    const ratingHero =
        preferred !== null && startRating !== null && ratingChange !== null
            ? {
                  id: 'rating' as const,
                  value: `+${formatCount(locale, ratingChange, 1)}`,
                  label: labels.heroRating,
                  detail:
                      currentRating !== null && text(systemLabel)
                          ? labels.heroRatingSub({
                                system: systemLabel,
                                start: formatCount(locale, startRating, 1),
                                current: formatCount(locale, currentRating, 1),
                            })
                          : null,
              }
            : null;

    const hours = minutes !== null ? Math.floor(minutes / 60) : 0;
    const hero =
        ratingHero ??
        (graduations >= 1
            ? {
                  id: 'graduations' as const,
                  value: formatCount(locale, graduations, 0),
                  label: labels.heroGraduations(graduations),
                  detail: null,
              }
            : hours >= 1
              ? {
                    id: 'time' as const,
                    value: formatCount(locale, hours, 0),
                    label: labels.heroHours,
                    detail: null,
                }
              : points !== null
                ? {
                      id: 'points' as const,
                      value: formatCount(locale, points, 1),
                      label: labels.heroPoints,
                      detail: null,
                  }
                : null);

    if (!hero) {
        return null;
    }

    const rows: PostmortemCardRow[] = [];
    if (hero.id !== 'time' && minutes !== null) {
        rows.push({
            id: 'time',
            label: labels.rowTime,
            value: labels.formatMinutes(minutes),
        });
    }
    if (hero.id !== 'points' && points !== null) {
        rows.push({
            id: 'points',
            label: labels.rowPoints,
            value: formatCount(locale, points, 1),
        });
    }
    if (games !== null) {
        rows.push({
            id: 'games',
            label: labels.rowGames,
            value: formatCount(locale, games, 0),
        });
    }
    if (hero.id !== 'graduations' && graduations >= 1) {
        rows.push({
            id: 'graduations',
            label: labels.rowGraduations,
            value: formatCount(locale, graduations, 0),
        });
    }
    if (hero.id !== 'rating' && currentRating !== null && text(systemLabel)) {
        rows.push({
            id: 'rating',
            label: labels.rowRating,
            value: `${formatCount(locale, currentRating, 1)} ${systemLabel}`,
        });
    }

    const shown = rows.slice(0, MAX_ROWS);
    if (shown.length === 0) {
        return null;
    }

    const pointsPercent = eligiblePercentile(review.total?.dojoPoints);
    const timePercent = eligiblePercentile(review.total?.minutesSpent);
    let percentile: string | null = null;
    if (pointsPercent !== null && (timePercent === null || pointsPercent >= timePercent)) {
        percentile = labels.percentilePoints(pointsPercent);
    } else if (timePercent !== null) {
        percentile = labels.percentileTime(timePercent);
    }

    const cohort = text(review.currentCohort);

    return {
        period,
        eyebrow: labels.eyebrow(period),
        displayName: text(review.displayName) ?? '',
        cohort: cohort ? labels.cohort(cohort) : null,
        hero,
        rows: shown,
        percentile,
        footer: POSTMORTEM_CARD_FOOTER,
        style: null,
    };
}
