// Every analytics event /sensei-review fires, in one place, so each section reports the same
// way as /class. UTM attribution is kept by class/classLead and travels with the lead.

import { EventType, trackEvent } from '@/analytics/events';
import { getAttribution, rememberAttribution } from '../class/classLead';
import { Interval, PageOffer } from './content/shared';

/** Where on the page a button sits. Add a location when a section adds a button. */
export type CtaLocation =
    'hero' | 'how-it-works' | 'sample-review' | 'pricing' | 'sticky-bar' | 'final-cta';

/** Once per visit: remembers the campaign that brought the visitor and counts the view. */
export function trackPageView() {
    rememberAttribution(window.location.search);
    trackEvent(EventType.SenseiReviewView, getAttribution());
}

/** A press on "Join Sensei Review" or "Join Workshops" (`join`), or "Watch a full review". */
export function trackCtaClick(cta: 'join' | 'watch', location: CtaLocation, offer?: PageOffer) {
    trackEvent(EventType.SenseiReviewCtaClick, { cta, location, tier: offer?.tier });
}

/** Checkout (or an upgrade) actually starts. Signup and "manage" detours do not count. */
export function trackCheckoutStart(offer: PageOffer, interval: Interval, location: string) {
    trackEvent(EventType.SenseiReviewCheckoutStart, {
        tier: offer.tier,
        interval,
        value: offer.price[interval],
        location,
    });
}

/** The email gate was submitted with a valid address. Fired by the sample review section. */
export function trackGateSubmit(location: CtaLocation) {
    trackEvent(EventType.SenseiReviewGateSubmit, { location, ...getAttribution() });
}

/** The sample review starts playing. `gated` is true when the visitor had to pass the gate. */
export function trackSamplePlay(details: { gated: boolean; fromChapter: boolean }) {
    trackEvent(EventType.SenseiReviewSamplePlay, {
        gated: details.gated,
        from_chapter: details.fromChapter,
    });
}
