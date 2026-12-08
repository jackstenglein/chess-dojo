'use client';

/**
 * Where "Watch a full review" goes, and who may watch. Every such button on the page calls
 * `watch(location)`: it scrolls to the sample review and asks for the video. A logged-in
 * member and a visitor who already left an email get the video at once; anyone else gets the
 * email gate first. The sample review section draws the gate and the player from this state.
 *
 * The gate is ported from v3 and posts the lead the way /class does: email only, no consent
 * box, and the video unlocks even when the request fails.
 */
import { metaLead } from '@/analytics/meta';
import { axiosService } from '@/api/axiosService';
import { AuthStatus, useAuth } from '@/auth/Auth';
import { LeadType, LiveClassLeadId } from '@jackstenglein/chess-dojo-common/src/lead/api';
import {
    createContext,
    ReactNode,
    useCallback,
    useContext,
    useMemo,
    useState,
    useSyncExternalStore,
} from 'react';
import {
    classLeadSchema,
    getAttribution,
    grantClassAccess,
    hasClassAccess,
} from '../../../class/classLead';
import { CtaLocation, trackCtaClick, trackGateSubmit, trackSamplePlay } from '../../analytics';
import { ANCHORS } from '../../content/shared';
import { REDUCED_MOTION } from '../../motion';

/** What the player frame shows: the still with a play button, the email gate, or the video. */
export type SamplePhase = 'poster' | 'gate' | 'playing';

export interface SampleGate {
    /** "Watch a full review" anywhere on the page: scrolls to the sample and asks for it. */
    watch: (location: CtaLocation) => void;
    /** The sample review's own play button and chapters. `at` is in seconds. */
    play: (at?: number) => void;
    phase: SamplePhase;
    /** Where the video starts, in seconds. */
    start: number;
    /** The lead request is in flight. */
    busy: boolean;
    /** The last email sent was not a valid address. */
    invalid: boolean;
    submitEmail: (email: string) => void;
}

interface Request {
    /** Seconds into the video. */
    at: number;
    /** The button that asked first; names the gate submit in analytics. */
    from: CtaLocation;
}

const SampleGateContext = createContext<SampleGate | null>(null);

const subscribeToNothing = () => () => undefined;

/** The same local key as /class, so one email unlocks the videos on both pages. */
function useStoredAccess(): boolean {
    return useSyncExternalStore(subscribeToNothing, hasClassAccess, () => false);
}

function scrollToSampleReview() {
    const target = document.getElementById(ANCHORS.sampleReview);
    if (!target || typeof target.scrollIntoView !== 'function') {
        return;
    }
    const reduced = window.matchMedia(REDUCED_MOTION).matches;
    target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
}

export function SampleGateProvider({ children }: { children: ReactNode }) {
    const { status } = useAuth();
    const storedAccess = useStoredAccess();
    const [unlocked, setUnlocked] = useState(false);
    const [request, setRequest] = useState<Request>();
    const [busy, setBusy] = useState(false);
    const [invalid, setInvalid] = useState(false);

    const canWatch = unlocked || storedAccess || status === AuthStatus.Authenticated;
    const phase: SamplePhase = !request ? 'poster' : canWatch ? 'playing' : 'gate';

    const ask = useCallback(
        (from: CtaLocation, at = 0) => {
            trackCtaClick('watch', from);
            if (!request && canWatch) {
                trackSamplePlay({ gated: false, fromChapter: at > 0 });
            }
            // A second press while the gate is open only moves where the video will start.
            setRequest((old) => ({ at, from: old?.from ?? from }));
        },
        [request, canWatch],
    );

    const watch = useCallback(
        (location: CtaLocation) => {
            scrollToSampleReview();
            if (phase !== 'playing') {
                ask(location, request?.at);
            } else {
                trackCtaClick('watch', location);
            }
        },
        [ask, phase, request],
    );

    const play = useCallback((at?: number) => ask('sample-review', at), [ask]);

    const submitEmail = useCallback(
        async (email: string) => {
            const lead = {
                email: email.trim(),
                type: LeadType.enum.LIVE_CLASS,
                classId: LiveClassLeadId.enum.GAME_REVIEW,
                attribution: getAttribution(),
            };
            if (!classLeadSchema.safeParse(lead).success) {
                setInvalid(true);
                return;
            }

            setInvalid(false);
            setBusy(true);
            trackGateSubmit(request?.from ?? 'sample-review');
            try {
                await axiosService.post('/public/lead', lead, { functionName: 'registerLead' });
            } catch {
                // A server error must not cost this visitor the review they asked for.
            }
            metaLead();
            grantClassAccess();
            trackSamplePlay({ gated: true, fromChapter: (request?.at ?? 0) > 0 });
            setBusy(false);
            setUnlocked(true);
        },
        [request],
    );

    const value = useMemo(
        () => ({
            watch,
            play,
            phase,
            start: request?.at ?? 0,
            busy,
            invalid,
            submitEmail: (email: string) => void submitEmail(email),
        }),
        [watch, play, phase, request, busy, invalid, submitEmail],
    );

    return <SampleGateContext.Provider value={value}>{children}</SampleGateContext.Provider>;
}

export function useSampleGate(): SampleGate {
    const gate = useContext(SampleGateContext);
    if (!gate) {
        throw new Error('useSampleGate needs a SampleGateProvider');
    }
    return gate;
}
