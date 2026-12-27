export const GA_MEASUREMENT_ID = 'G-9VPNTDELD2';

const DEBUG_KEY = 'ga.debug';
const CLIENT_ID = /^[0-9]{1,20}\.[0-9]{1,20}$/;
const SESSION_ID = /^[0-9]{1,20}$/;

export interface GaCheckoutIds {
    gaClientId?: string;
    gaSessionId?: string;
    gaDebug: boolean;
}

type GtagGet = (
    command: 'get',
    measurementId: string,
    field: 'client_id' | 'session_id',
    callback: (value: string | number) => void,
) => void;

/** True for the QA links in the tracking brief, and for an explicit debug_mode flag. */
export function queryIndicatesGaDebug(search: string): boolean {
    const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
    const debug = (params.get('debug_mode') ?? '').toLowerCase();
    if (debug === '1' || debug === 'true') {
        return true;
    }
    return (params.get('utm_medium') ?? '').toLowerCase() === 'qa';
}

/**
 * Remembers a debug visit for this tab. Checkout often happens after the
 * landing query string is gone, and the purchase itself is sent from the server.
 */
export function rememberGaDebug(search?: string) {
    if (typeof window === 'undefined') {
        return;
    }
    const query = search ?? window.location.search;
    if (!queryIndicatesGaDebug(query)) {
        return;
    }
    try {
        sessionStorage.setItem(DEBUG_KEY, '1');
    } catch {
        // Private windows can block storage. This visit can still read the URL.
    }
}

function isGaDebug(): boolean {
    if (typeof window === 'undefined') {
        return false;
    }
    try {
        if (sessionStorage.getItem(DEBUG_KEY) === '1') {
            return true;
        }
    } catch {
        // Fall through to the current URL.
    }
    return queryIndicatesGaDebug(window.location.search);
}

function readGtag(): GtagGet | undefined {
    const gtag = (window as { gtag?: GtagGet }).gtag;
    return typeof gtag === 'function' ? gtag : undefined;
}

/**
 * Reads the GA client and session ids gtag assigned to this browser.
 * Checkout continues without them when the tag is blocked; the server then
 * skips the purchase event instead of filing it under a shared client id.
 */
export function getGaCheckoutIds(timeoutMs = 1000): Promise<GaCheckoutIds> {
    rememberGaDebug();
    const ids: GaCheckoutIds = { gaDebug: isGaDebug() };

    return new Promise((resolve) => {
        let settled = false;
        const finish = () => {
            if (settled) {
                return;
            }
            settled = true;
            clearTimeout(timer);
            resolve(ids);
        };
        const timer = setTimeout(finish, timeoutMs);

        const gtag = readGtag();
        if (!gtag) {
            finish();
            return;
        }

        let pending = 2;
        const done = () => {
            pending -= 1;
            if (pending <= 0) {
                finish();
            }
        };
        try {
            gtag('get', GA_MEASUREMENT_ID, 'client_id', (value) => {
                const id = typeof value === 'string' ? value : '';
                if (CLIENT_ID.test(id)) {
                    ids.gaClientId = id;
                }
                done();
            });
            gtag('get', GA_MEASUREMENT_ID, 'session_id', (value) => {
                const id = value === undefined || value === null ? '' : String(value);
                if (SESSION_ID.test(id)) {
                    ids.gaSessionId = id;
                }
                done();
            });
        } catch {
            finish();
        }
    });
}
