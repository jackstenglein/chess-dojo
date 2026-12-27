/** Value a GA4 internal-traffic data filter matches. */
export const INTERNAL_TRAFFIC_TYPE = 'internal';

const COOKIE_NAME = 'ga_traffic';
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

export function hasInternalTrafficCookie(cookieHeader?: string): boolean {
    const cookie = cookieHeader ?? (typeof document === 'undefined' ? '' : document.cookie);
    return cookie
        .split(';')
        .some((part) => part.trim() === `${COOKIE_NAME}=${INTERNAL_TRAFFIC_TYPE}`);
}

/** Config field for the Google tag. Absent unless this browser was marked as staff. */
export function internalTrafficParam(): { traffic_type: typeof INTERNAL_TRAFFIC_TYPE } | undefined {
    return hasInternalTrafficCookie() ? { traffic_type: INTERNAL_TRAFFIC_TYPE } : undefined;
}

/**
 * Staff are known only after auth, which is after the first page view.
 * The cookie lets the next full load mark that page view. Clearing it
 * stops a shared browser from staying flagged after a non-staff sign-in.
 */
export function rememberInternalTraffic(isStaff: boolean) {
    if (typeof document === 'undefined') return;
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    const value = isStaff ? INTERNAL_TRAFFIC_TYPE : '';
    const maxAge = isStaff ? ONE_YEAR_SECONDS : 0;
    document.cookie = `${COOKIE_NAME}=${value}; path=/; max-age=${maxAge}; SameSite=Lax${secure}`;
}
