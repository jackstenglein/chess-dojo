'use client';

import { useRouter } from '@/hooks/useRouter';
import { WhatsNewCard } from '@jackstenglein/chess-dojo-common/src/whatsNew/api';
import { trackWhatsNewCards } from './useWhatsNew';

/** Returns whether the link leaves the site. */
export function isExternalLink(link: string) {
    return /^https?:\/\//.test(link);
}

/**
 * Returns a handler for clicking a What's New card: records the click, then site links
 * open in the app and full URLs in a new tab.
 */
export function useWhatsNewCardClick(onDone?: () => void) {
    const router = useRouter();

    return (card: Pick<WhatsNewCard, 'link'> & Partial<Pick<WhatsNewCard, 'id'>>) => {
        if (card.id) {
            trackWhatsNewCards('click', [card.id]);
        }
        onDone?.();
        if (isExternalLink(card.link)) {
            window.open(card.link, '_blank', 'noopener,noreferrer');
        } else {
            router.push(card.link);
        }
    };
}
