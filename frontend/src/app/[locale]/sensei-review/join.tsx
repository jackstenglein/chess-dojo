'use client';

/**
 * The checkout bridge: one place that decides what "Join" does for this visitor, so every
 * button on the page behaves the same. It reuses the /class path (useOnSubscribe and the
 * pending checkout saved before signup); nothing in class/ is edited.
 */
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
import { CtaLocation, trackCheckoutStart, trackCtaClick } from './analytics';
import {
    Interval,
    MANAGE_SUBSCRIPTION_HREF,
    MEMBER,
    PAGE_PATH,
    PageOffer,
    SENSEI_REVIEW,
    WORKSHOPS,
} from './content/shared';

const SIGNUP_HREF = `/signup?redirectUri=${encodeURIComponent(PAGE_PATH)}`;

/**
 * What "Join" does for this visitor:
 * - loading: nothing yet, the buttons wait;
 * - signup: logged out. The plan is saved and checkout resumes once after sign up;
 * - subscribe: useOnSubscribe, which opens Stripe checkout for a free account and the Stripe
 *   portal upgrade for a paying Core or Workshops member, never a second subscription;
 * - manage: a paying member billed outside Stripe goes to their subscription settings;
 * - current: already on Sensei Review, nothing to buy. The member is sent on to their review
 *   team (JoinProvider), and the page shows a link there while that loads.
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

export interface Join {
    mode: JoinMode;
    /** The visitor's current tier, once known. Pricing uses it for "Included in your plan". */
    tier: SubscriptionTier | undefined;
    /** The billing interval every button buys. Monthly until the visitor picks yearly. */
    interval: Interval;
    setInterval: (interval: Interval) => void;
    /**
     * Starts the right purchase for this visitor, at the picked interval unless one is given.
     * `location` names the button, for analytics.
     */
    join: (location: CtaLocation, offer?: PageOffer, interval?: Interval) => void;
    /** A checkout request is in flight. */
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

/** Wraps the page once. Sections read it with `useJoin()` or use `<JoinButton>` from ui.tsx. */
export function JoinProvider({ children }: { children: ReactNode }) {
    const { status, user } = useAuth();
    const router = useRouter();
    const [interval, setInterval] = useState<Interval>('month');
    const [busy, setBusy] = useState(false);
    const [bridgeReady, setBridgeReady] = useState(false);
    const subscribeRef = useRef<Subscribe>(null);
    const resumed = useRef(false);
    const sentToTeam = useRef(false);
    const mode = joinMode(status, user);
    const tier =
        status === AuthStatus.Authenticated && user ? getSubscriptionTier(user) : undefined;

    const start = useCallback(
        (offer: PageOffer, chosen: Interval, location: string) => {
            switch (mode) {
                case 'signup':
                    savePendingCheckout(offer.tier, chosen);
                    router.push(SIGNUP_HREF);
                    return;
                case 'manage':
                    router.push(MANAGE_SUBSCRIPTION_HREF);
                    return;
                case 'subscribe':
                    trackCheckoutStart(offer, chosen, location);
                    subscribeRef.current?.(offer, chosen);
                    return;
                default:
                    return;
            }
        },
        [mode, router],
    );

    const join = useCallback<Join['join']>(
        (location, offer = SENSEI_REVIEW, chosen = interval) => {
            trackCtaClick('join', location, offer);
            start(offer, chosen, location);
        },
        [start, interval],
    );

    // A member already on Sensei Review has nothing to buy here, so they go to their review team,
    // once (useRouter returns a new object on every render). replace leaves no step back to this
    // page. /profile is a static video page like this one, so a client-side move keeps the
    // document's headers right.
    useEffect(() => {
        if (mode === 'current' && !sentToTeam.current) {
            sentToTeam.current = true;
            router.replace(MEMBER.href);
        }
    }, [mode, router]);

    // Picks checkout back up once after a logged-out buyer signs up.
    useEffect(() => {
        if (status !== AuthStatus.Authenticated || !bridgeReady || resumed.current) {
            return;
        }
        resumed.current = true;
        const pending = takePendingCheckout();
        const offer = pending && offerForTier(pending.tier);
        if (pending && offer) {
            start(offer, pending.interval, 'after-signup');
        }
    }, [status, bridgeReady, start]);

    const onBusyChange = useCallback((value: boolean) => {
        setBusy(value);
        setBridgeReady(true);
    }, []);

    const value = useMemo(
        () => ({ mode, tier, interval, setInterval, join, busy }),
        [mode, tier, interval, join, busy],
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
