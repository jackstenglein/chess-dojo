import { trackBanners, trackPublicBanners } from '@/api/bannerApi';
import { BANNER_TRACK_MAX, BannerEvent } from '@jackstenglein/chess-dojo-common/src/banner/api';

/** The localStorage key of the random id that counts a signed-out visitor once. */
const VISITOR_ID_KEY = 'banner-visitor-id';

/** The banners already recorded in this page load, by event. */
const tracked: Record<BannerEvent, Set<string>> = {
    view: new Set(),
    click: new Set(),
    close: new Set(),
};

/** Returns this browser's visitor id, making one the first time. */
function visitorId(): string | undefined {
    try {
        let id = localStorage.getItem(VISITOR_ID_KEY);
        if (!id) {
            id = crypto.randomUUID();
            localStorage.setItem(VISITOR_ID_KEY, id);
        }
        return id;
    } catch {
        return undefined;
    }
}

/**
 * Records that the member, or the visitor who is not signed in, saw, clicked or closed
 * banners, skipping ones already recorded in this page load. Failures are ignored: the
 * counts are for admins and never get in the way.
 * @returns A promise that settles, never rejecting, once the counts are sent.
 */
export function trackBannerEvent(
    event: BannerEvent,
    bannerIds: string[],
    visitor: boolean,
): Promise<void> {
    const ids = bannerIds.filter((id) => !tracked[event].has(id)).slice(0, BANNER_TRACK_MAX);
    if (ids.length === 0) {
        return Promise.resolve();
    }
    let request: Promise<unknown>;
    if (visitor) {
        const id = visitorId();
        if (!id) {
            return Promise.resolve();
        }
        request = trackPublicBanners({ event, bannerIds: ids, visitorId: id });
    } else {
        request = trackBanners({ event, bannerIds: ids });
    }
    ids.forEach((id) => tracked[event].add(id));
    return request.then(
        () => undefined,
        () => ids.forEach((id) => tracked[event].delete(id)),
    );
}

/** Forgets what was recorded. For tests. */
export function resetBannerTracking() {
    Object.values(tracked).forEach((set) => set.clear());
}
