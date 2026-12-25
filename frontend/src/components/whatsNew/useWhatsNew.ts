'use client';

import { listWhatsNewCards, trackWhatsNew } from '@/api/whatsNewApi';
import { useAuth } from '@/auth/Auth';
import {
    WHATS_NEW_TRACK_MAX,
    WhatsNewCard,
    whatsNewCardDate,
    WhatsNewEvent,
} from '@jackstenglein/chess-dojo-common/src/whatsNew/api';
import { useCallback, useEffect, useState } from 'react';
import { useLocalStorage } from 'usehooks-ts';

/** Local storage key holding when the newest card the member has seen went live. */
export const WHATS_NEW_LAST_SEEN_KEY = 'whatsNewLastSeen';

/** Local storage key holding the ids of the cards the member marked read one by one. */
export const WHATS_NEW_READ_IDS_KEY = 'whatsNewReadIds';

/** Cards older than this never count as unread, so new members don't get a big badge. */
const UNREAD_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/** The cards, shared by every component on the page so they are fetched once. */
let cache: WhatsNewCard[] | undefined;
let pending: Promise<WhatsNewCard[]> | undefined;
const listeners = new Set<(cards: WhatsNewCard[]) => void>();

function fetchCards(): Promise<WhatsNewCard[]> {
    pending ??= listWhatsNewCards()
        .then((res) => {
            res.data.viewedIds?.forEach((id) => tracked.view.add(id));
            cache = res.data.cards;
            listeners.forEach((l) => l(res.data.cards));
            return res.data.cards;
        })
        .catch((err: unknown) => {
            pending = undefined;
            throw err;
        });
    return pending;
}

/** The cards already recorded as viewed or clicked, so each is sent at most once. */
const tracked: Record<WhatsNewEvent, Set<string>> = { view: new Set(), click: new Set() };

/**
 * Records that the member viewed or clicked the cards, skipping ones already recorded.
 * Failures are ignored: the counts are for admins and never block the member.
 */
export function trackWhatsNewCards(event: WhatsNewEvent, cardIds: string[]) {
    const ids = cardIds.filter((id) => !tracked[event].has(id)).slice(0, WHATS_NEW_TRACK_MAX);
    if (ids.length === 0) {
        return;
    }
    ids.forEach((id) => tracked[event].add(id));
    trackWhatsNew({ event, cardIds: ids }).catch(() => {
        ids.forEach((id) => tracked[event].delete(id));
    });
}

/** Drops the cached cards, so the next render fetches them again (e.g. after an admin edit). */
export function invalidateWhatsNew() {
    cache = undefined;
    pending = undefined;
    if (listeners.size > 0) {
        void fetchCards().catch(() => undefined);
    }
}

/** Returns whether the card counts as unread given the last seen timestamp. */
export function isWhatsNewUnread(
    card: Pick<WhatsNewCard, 'publishAt' | 'createdAt'>,
    lastSeen: string,
    now = Date.now(),
) {
    const date = whatsNewCardDate(card);
    return date > lastSeen && now - new Date(date).getTime() < UNREAD_MAX_AGE_MS;
}

/**
 * Returns the active What's New cards for the signed-in member, which of them are
 * unread, and functions to mark one or all of them read.
 */
export function useWhatsNew() {
    const { user } = useAuth();
    const [cards, setCards] = useState<WhatsNewCard[] | undefined>(cache);
    const [error, setError] = useState(false);
    const [lastSeen, setLastSeen] = useLocalStorage(WHATS_NEW_LAST_SEEN_KEY, '');
    const [readIds, setReadIds] = useLocalStorage<string[]>(WHATS_NEW_READ_IDS_KEY, []);

    useEffect(() => {
        if (!user) {
            return;
        }
        const listener = (c: WhatsNewCard[]) => {
            setCards(c);
            setError(false);
        };
        listeners.add(listener);
        if (cache) {
            listener(cache);
        } else {
            fetchCards().catch(() => setError(true));
        }
        return () => {
            listeners.delete(listener);
        };
    }, [user]);

    const isUnread = useCallback(
        (card: WhatsNewCard) => !readIds.includes(card.id) && isWhatsNewUnread(card, lastSeen),
        [lastSeen, readIds],
    );
    const unreadCount = (cards ?? []).filter(isUnread).length;

    const markSeen = useCallback(
        (id: string) => setReadIds((ids) => (ids.includes(id) ? ids : [...ids, id])),
        [setReadIds],
    );

    const markAllSeen = useCallback(() => {
        // Pinned cards come first, so the newest card is not always the first one.
        const newest = (cards ?? []).map(whatsNewCardDate).sort().at(-1);
        if (newest && newest > lastSeen) {
            setLastSeen(newest);
            // Every card is now covered by lastSeen, so the list doesn't grow forever.
            setReadIds([]);
        }
    }, [cards, lastSeen, setLastSeen, setReadIds]);

    /** Fetches the cards again after a failure. */
    const retry = useCallback(() => {
        setError(false);
        fetchCards().catch(() => setError(true));
    }, []);

    return {
        cards,
        loading: !cards && !error,
        error,
        isUnread,
        unreadCount,
        markSeen,
        markAllSeen,
        retry,
    };
}
