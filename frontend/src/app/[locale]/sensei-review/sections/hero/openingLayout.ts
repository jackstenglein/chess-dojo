'use client';

import { useMedia, useReducedMotion } from '../../motion';

/**
 * How the hero and How it works are laid out:
 * - pending: before hydration, when the screen is not known yet;
 * - pinned: from 1000 x 640 up with motion allowed. One sticky stage carries the display from
 *   the hero into How it works, so the display belongs to the How it works section;
 * - stacked: narrower or shorter screens, and reduced motion. Nothing is pinned;
 * - phone: stacked, with the call cropped to the board and Jesse.
 */
export type OpeningLayout = 'pending' | 'pinned' | 'stacked' | 'phone';

export const PINNED_QUERY = '(min-width: 1000px) and (min-height: 640px)';
export const PHONE_QUERY = '(max-width: 699px)';

export function useOpeningLayout(): { layout: OpeningLayout; reduced: boolean } {
    const reduced = useReducedMotion();
    const wide = useMedia(PINNED_QUERY);
    const phone = useMedia(PHONE_QUERY);

    if (reduced === undefined || wide === undefined || phone === undefined) {
        return { layout: 'pending', reduced: false };
    }
    if (wide && !reduced) {
        return { layout: 'pinned', reduced };
    }
    return { layout: phone ? 'phone' : 'stacked', reduced };
}
