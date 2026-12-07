'use client';

// The email gate in front of the sample review (ticket 07). It owns the gate state and the one
// network call, so the section itself stays presentational.

import { EventType, trackEvent } from '@/analytics/events';
import { metaLead } from '@/analytics/meta';
import { axiosService } from '@/api/axiosService';
import { AuthStatus, useAuth } from '@/auth/Auth';
import { LeadType, LiveClassLeadId } from '@jackstenglein/chess-dojo-common/src/lead/api';
import { useEffect, useState, useSyncExternalStore } from 'react';
import {
    classLeadSchema,
    getAttribution,
    grantClassAccess,
    hasClassAccess,
    rememberAttribution,
} from '../class/classLead';
import { PAGE_PATH } from './content';
import { SampleReview } from './sections/SampleReview';

const subscribeToNothing = () => () => undefined;

/** Unlock state lives in the same local key as /class, so one email unlocks both pages. */
function useStoredAccess(): boolean {
    return useSyncExternalStore(subscribeToNothing, hasClassAccess, () => false);
}

/** "0:21" or "1:02:03" to seconds. */
export function toSeconds(at: string): number {
    return at.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}

export interface GateState {
    open: boolean;
    busy: boolean;
    error?: string;
}

export function SampleReviewGate() {
    const { status } = useAuth();
    const storedAccess = useStoredAccess();
    const [unlocked, setUnlocked] = useState(false);
    const [start, setStart] = useState(0);
    const [gate, setGate] = useState<GateState>({ open: false, busy: false });

    // Keeps the campaign that brought the visitor, so the lead carries its UTM tags.
    useEffect(() => {
        rememberAttribution(window.location.search);
        trackEvent(EventType.SenseiReviewView, getAttribution());
    }, []);

    const canWatch = unlocked || storedAccess || status === AuthStatus.Authenticated;

    const onPlay = (at = 0) => {
        trackEvent(EventType.SenseiReviewSample, { gated: !canWatch, from_chapter: at > 0 });
        setStart(at);
        if (canWatch) {
            setUnlocked(true);
        } else {
            setGate({ open: true, busy: false });
        }
    };

    const onSubmitEmail = async (email: string) => {
        const lead = {
            email: email.trim(),
            type: LeadType.enum.LIVE_CLASS,
            classId: LiveClassLeadId.enum.GAME_REVIEW,
            attribution: getAttribution(),
        };
        if (!classLeadSchema.safeParse(lead).success) {
            setGate({ open: true, busy: false, error: 'invalid' });
            return;
        }

        setGate({ open: true, busy: true });
        try {
            await axiosService.post('/public/lead', lead, { functionName: 'registerLead' });
        } catch {
            // A server error must not cost this visitor the review they asked for.
        }
        metaLead();
        trackEvent(EventType.ClassLead, { class_id: lead.classId, page: PAGE_PATH });
        grantClassAccess();
        setGate({ open: false, busy: false });
        setUnlocked(true);
    };

    return (
        <SampleReview
            playing={unlocked}
            start={start}
            gate={gate}
            onPlay={onPlay}
            onSubmitEmail={(email) => void onSubmitEmail(email)}
        />
    );
}
