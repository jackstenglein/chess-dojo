'use client';

import { listWhatsNewCards } from '@/api/whatsNewApi';
import { useAuth } from '@/auth/Auth';
import { WhatsNewCard } from '@jackstenglein/chess-dojo-common/src/whatsNew/api';
import { useCallback, useEffect, useState } from 'react';
import { useLocalStorage } from 'usehooks-ts';

/** Local storage key holding the createdAt of the newest card the member has seen. */
export const WHATS_NEW_LAST_SEEN_KEY = 'whatsNewLastSeen';

/** Cards older than this never count as unread, so new members don't get a big badge. */
const UNREAD_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/** The cards, shared by every component on the page so they are fetched once. */
let cache: WhatsNewCard[] | undefined;
let pending: Promise<WhatsNewCard[]> | undefined;
const listeners = new Set<(cards: WhatsNewCard[]) => void>();

function fetchCards(): Promise<WhatsNewCard[]> {
    pending ??= listWhatsNewCards()
        .then((res) => {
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

/** Drops the cached cards, so the next render fetches them again (e.g. after an admin edit). */
export function invalidateWhatsNew() {
    cache = undefined;
    pending = undefined;
    if (listeners.size > 0) {
        void fetchCards().catch(() => undefined);
    }
}

/** Returns whether the card counts as unread given the last seen timestamp. */
export function isWhatsNewUnread(card: WhatsNewCard, lastSeen: string, now = Date.now()) {
    return (
        card.createdAt > lastSeen && now - new Date(card.createdAt).getTime() < UNREAD_MAX_AGE_MS
    );
}

/**
 * Returns the active What's New cards for the signed-in member, which of them are
 * unread, and a function to mark them all seen.
 */
export function useWhatsNew() {
    const { user } = useAuth();
    const [cards, setCards] = useState<WhatsNewCard[] | undefined>(cache);
    const [error, setError] = useState(false);
    const [lastSeen, setLastSeen] = useLocalStorage(WHATS_NEW_LAST_SEEN_KEY, '');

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

    const unreadCount = (cards ?? []).filter((c) => isWhatsNewUnread(c, lastSeen)).length;

    const markAllSeen = useCallback(() => {
        const newest = cards?.[0]?.createdAt;
        if (newest && newest > lastSeen) {
            setLastSeen(newest);
        }
    }, [cards, lastSeen, setLastSeen]);

    /** Fetches the cards again after a failure. */
    const retry = useCallback(() => {
        setError(false);
        fetchCards().catch(() => setError(true));
    }, []);

    return { cards, loading: !cards && !error, error, lastSeen, unreadCount, markAllSeen, retry };
}
