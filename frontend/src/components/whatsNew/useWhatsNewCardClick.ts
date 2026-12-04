'use client';

import { useApi } from '@/api/Api';
import { useRequest } from '@/api/Request';
import { useAuth } from '@/auth/Auth';
import { isStarterPlanActive } from '@/components/profile/trainingPlan/starter/starterPlan';
import { withStarterPlanStarted } from '@/components/profile/trainingPlan/starter/starterProgress';
import { useRouter } from '@/hooks/useRouter';
import {
    STARTER_PLAN_LINK,
    WhatsNewActions,
    WhatsNewCard,
} from '@jackstenglein/chess-dojo-common/src/whatsNew/api';

/** Returns whether the link leaves the site. */
export function isExternalLink(link: string) {
    return /^https?:\/\//.test(link);
}

/**
 * Returns a handler for clicking a What's New card, and the request it makes.
 *
 * A LINK card opens its link. A START_STARTER_PLAN card switches the member to the
 * Starter Plan, then opens their training plan. Starting it only adds the
 * StarterPlanStarted flag to user.tutorials: their real task progress is not touched,
 * and any Starter Plan progress from before is kept.
 */
export function useWhatsNewCardClick(onDone?: () => void) {
    const { user, updateUser } = useAuth();
    const api = useApi();
    const router = useRouter();
    const request = useRequest();

    const onClick = async (card: WhatsNewCard) => {
        if (card.action === WhatsNewActions.START_STARTER_PLAN) {
            if (user && !isStarterPlanActive(user)) {
                const tutorials = withStarterPlanStarted(user.tutorials);
                request.onStart();
                try {
                    await api.updateUser({ tutorials });
                    updateUser({ tutorials });
                    request.onSuccess();
                } catch (err) {
                    request.onFailure(err);
                    return;
                }
            }
            onDone?.();
            router.push(STARTER_PLAN_LINK);
            return;
        }

        onDone?.();
        if (isExternalLink(card.link)) {
            window.open(card.link, '_blank', 'noopener,noreferrer');
        } else {
            router.push(card.link);
        }
    };

    return { onClick, request };
}

/** Returns whether the member is already on the Starter Plan, for the card's label. */
export function useIsOnStarterPlan() {
    const { user } = useAuth();
    return !!user && isStarterPlanActive(user);
}
