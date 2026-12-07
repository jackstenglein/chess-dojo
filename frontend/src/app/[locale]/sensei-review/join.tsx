'use client';

import { EventType, trackEvent } from '@/analytics/events';
import { RequestSnackbar } from '@/api/Request';
import { AuthStatus, useAuth } from '@/auth/Auth';
import { useRouter } from '@/hooks/useRouter';
import {
    getSubscriptionTier,
    SubscriptionTier,
    User,
} from '@jackstenglein/chess-dojo-common/src/database/user';
import {
    createContext,
    ReactNode,
    RefObject,
    Suspense,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { useOnSubscribe } from '../(scoreboard)/prices/useOnSubscribe';
import { savePendingCheckout, takePendingCheckout } from '../class/classLead';
import {
    Interval,
    MANAGE_SUBSCRIPTION_HREF,
    PAGE_PATH,
    PageOffer,
    SENSEI_REVIEW,
    WORKSHOPS,
} from './content';

const SIGNUP_HREF = `/signup?redirectUri=${encodeURIComponent(PAGE_PATH)}`;

/**
 * What "Join" does for this visitor:
 * - loading: nothing yet, the buttons wait;
 * - signup: logged out, the plan is saved and checkout resumes once after sign up;
 * - subscribe: useOnSubscribe, which opens Stripe checkout for a free account and the Stripe
 *   portal upgrade for a paying Core or Workshops member, never a second subscription;
 * - manage: a paying member billed outside Stripe goes to their subscription settings;
 * - current: already on Sensei Review, nothing to buy.
 */
export type JoinMode = 'loading' | 'signup' | 'subscribe' | 'manage' | 'current';

/** Mirrors isValidStripe in the prices page's useOnSubscribe. */
function isStripeCustomer(user: User): boolean {
    const customerId = user.paymentInfo?.customerId ?? '';
    return customerId !== '' && customerId !== 'WIX' && customerId !== 'OVERRIDE';
}

export function joinMode(status: AuthStatus, user: User | undefined): JoinMode {
    if (status === AuthStatus.Loading) {
        return 'loading';
    }
    if (status !== AuthStatus.Authenticated || !user) {
        return 'signup';
    }
    const tier = getSubscriptionTier(user);
    if (tier === SubscriptionTier.GameReview) {
        return 'current';
    }
    if (tier === SubscriptionTier.Free || isStripeCustomer(user)) {
        return 'subscribe';
    }
    return 'manage';
}

type Subscribe = (offer: PageOffer, interval: Interval) => void;

interface Join {
    mode: JoinMode;
    /** The billing interval every button buys. Monthly until the visitor picks yearly. */
    interval: Interval;
    setInterval: (interval: Interval) => void;
    /** Starts the right purchase for this visitor. `from` names the button, for analytics. */
    join: (offer: PageOffer, interval: Interval, from: string) => void;
    busy: boolean;
}

const JoinContext = createContext<Join | null>(null);

function offerForTier(tier: SubscriptionTier): PageOffer | undefined {
    return [SENSEI_REVIEW, WORKSHOPS].find((offer) => offer.tier === tier);
}

/**
 * useOnSubscribe reads the search params, which would make the whole page client-only. Keeping
 * it under Suspense leaves the sales copy in the HTML (the same trick as /class).
 */
function SubscribeBridge({
    subscribeRef,
    onBusyChange,
}: {
    subscribeRef: RefObject<Subscribe | null>;
    onBusyChange: (busy: boolean) => void;
}) {
    const { request, onSubscribe } = useOnSubscribe();
    const busy = request.isLoading();

    useEffect(() => {
        subscribeRef.current = (offer, interval) =>
            onSubscribe(offer.tier, interval, { currency: 'USD', value: offer.price[interval] });
    }, [subscribeRef, onSubscribe]);

    useEffect(() => onBusyChange(busy), [busy, onBusyChange]);

    return <RequestSnackbar request={request} />;
}

/** One checkout bridge for the whole page, so every "Join" button behaves the same. */
export function JoinProvider({ children }: { children: ReactNode }) {
    const { status, user } = useAuth();
    const router = useRouter();
    const [interval, setInterval] = useState<Interval>('month');
    const [busy, setBusy] = useState(false);
    const [bridgeReady, setBridgeReady] = useState(false);
    const subscribeRef = useRef<Subscribe>(null);
    const resumed = useRef(false);
    const mode = joinMode(status, user);

    const start = useCallback(
        (offer: PageOffer, chosen: Interval) => {
            switch (mode) {
                case 'signup':
                    savePendingCheckout(offer.tier, chosen);
                    router.push(SIGNUP_HREF);
                    return;
                case 'manage':
                    router.push(MANAGE_SUBSCRIPTION_HREF);
                    return;
                case 'subscribe':
                    subscribeRef.current?.(offer, chosen);
                    return;
                default:
                    return;
            }
        },
        [mode, router],
    );

    const join = useCallback(
        (offer: PageOffer, chosen: Interval, from: string) => {
            trackEvent(EventType.SenseiReviewJoin, { tier: offer.tier, interval: chosen, from });
            start(offer, chosen);
        },
        [start],
    );

    // Picks checkout back up once after a logged-out buyer signs up.
    useEffect(() => {
        if (status !== AuthStatus.Authenticated || !bridgeReady || resumed.current) {
            return;
        }
        resumed.current = true;
        const pending = takePendingCheckout();
        const offer = pending && offerForTier(pending.tier);
        if (pending && offer) {
            start(offer, pending.interval);
        }
    }, [status, bridgeReady, start]);

    const onBusyChange = useCallback((value: boolean) => {
        setBusy(value);
        setBridgeReady(true);
    }, []);

    const value = useMemo(
        () => ({ mode, interval, setInterval, join, busy }),
        [mode, interval, join, busy],
    );

    return (
        <JoinContext.Provider value={value}>
            {children}
            <Suspense fallback={null}>
                <SubscribeBridge subscribeRef={subscribeRef} onBusyChange={onBusyChange} />
            </Suspense>
        </JoinContext.Provider>
    );
}

export function useJoin(): Join {
    const join = useContext(JoinContext);
    if (!join) {
        throw new Error('useJoin needs a JoinProvider');
    }
    return join;
}
