/** An end date on the review, once the API sends one. Missing until then. */
export function readReviewEndDate(review: object): string | null {
    if (!('endDate' in review)) {
        return null;
    }
    const value = (review as { endDate?: unknown }).endDate;
    if (typeof value !== 'string') {
        return null;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
}

/**
 * Heatmap end. A stored end date wins. A year that is not in the map ends on December 31.
 */
export function heatmapMaxDate(
    period: string,
    known: Readonly<Record<string, string>>,
    review: object,
): string {
    return readReviewEndDate(review) ?? known[period] ?? `${period}-12-31`;
}

/**
 * The date label on a rating card.
 * A stored end date is preferred. An ISO day is formatted. Anything else is shown as stored.
 * A year missing from the map uses the translated "End of {period}" label.
 */
export function ratingEndLabel(
    period: string,
    known: Readonly<Record<string, string>>,
    endDate: string | null,
    endOfPeriod: string,
    locale: string,
): string {
    if (endDate) {
        return formatStoredEndDate(endDate, locale);
    }
    return known[period] ?? endOfPeriod;
}

function formatStoredEndDate(value: string, locale: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) {
        return value;
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(year, month - 1, day);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
        return value;
    }
    return new Intl.DateTimeFormat(locale, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    }).format(date);
}
