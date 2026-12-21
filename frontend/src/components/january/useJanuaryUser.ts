'use client';

import { AuthStatus, useAuth } from '@/auth/Auth';
import {
    SubscriptionStatus,
    SubscriptionTier,
    User,
} from '@jackstenglein/chess-dojo-common/src/database/user';
import { useSyncExternalStore } from 'react';

const IS_DEV = process.env.NODE_ENV !== 'production';

/** On a dev server, ?as=member shows the January offer as a Core member from before it. */
function readPreviewAs(): string | undefined {
    if (!IS_DEV) {
        return undefined;
    }
    try {
        return new URLSearchParams(window.location.search).get('as') ?? undefined;
    } catch {
        return undefined;
    }
}

const noSubscribe = () => () => undefined;

/** The signed-in user, as the January promotion sees them. Production ignores ?as=. */
export function useJanuaryUser(): User | undefined {
    const { user } = useAuth();
    const as = useSyncExternalStore(noSubscribe, readPreviewAs, () => undefined);
    if (as === 'member') {
        return {
            ...user,
            subscriptionStatus: SubscriptionStatus.Subscribed,
            subscriptionTier: SubscriptionTier.Basic,
            createdAt: '2025-06-01T00:00:00.000Z',
        } as User;
    }
    return user;
}

/**
 * True while a visitor the server saw signed in is still loading in the browser, so a
 * page can wait instead of flashing the signed-out version at a member.
 */
export function useUserPending(hasSession: boolean | undefined): boolean {
    const { status } = useAuth();
    return Boolean(hasSession) && status === AuthStatus.Loading;
}
