import { EventType, trackEvent } from '@/analytics/events';
import { getAttribution, rememberAttribution } from '@/app/[locale]/class/classLead';
import { JanuaryAngle, JanuaryAudience } from './promo';

/** Where on the site a January view or click happened. */
export type JanuaryPlacement =
    | 'hub'
    | 'hub_hero'
    | 'hub_journey'
    | 'hub_offer'
    | 'hub_sticky'
    | 'hub_invite'
    | 'hub_seminar'
    | 'site_banner'
    | 'prices'
    | 'prices_journey'
    | 'prices_offer'
    | 'training_plan'
    | 'signup_pricing';

export interface JanuaryEventParams {
    placement: JanuaryPlacement;
    angle?: JanuaryAngle;
    audience?: JanuaryAudience;
    /** What was clicked, e.g. join, invite_copy, free_class, calendar_google. */
    action?: string;
    /** The plan picked, for clicks on the offer. */
    tier?: string;
}

/**
 * Keeps the campaign that first brought the visitor (the UTM tags of the link they
 * came in on), then records the January event with it, so views, clicks and checkouts
 * can be split by channel and by angle.
 */
export function trackJanuary(type: 'view' | 'cta', params: JanuaryEventParams) {
    if (typeof window !== 'undefined') {
        rememberAttribution(window.location.search);
    }
    trackEvent(type === 'view' ? EventType.JanuaryView : EventType.JanuaryCta, {
        ...getAttribution(),
        ...params,
    });
}
