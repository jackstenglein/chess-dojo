'use client';

import { useSyncExternalStore } from 'react';
import { JoinProvider } from './join';
import { SampleReviewGate } from './sampleGate';
import { Comparison } from './sections/Comparison';
import { Faq } from './sections/Faq';
import { fightCardCss, StillContext } from './sections/fightCard';
import { FinalCta } from './sections/FinalCta';
import { Hero } from './sections/Hero';
import { HowItWorks } from './sections/HowItWorks';
import { Pricing } from './sections/Pricing';
import { Schedule } from './sections/Schedule';
import { Senseis } from './sections/Senseis';
import { StickyOfferBar } from './sections/StickyOfferBar';
import { Teams } from './sections/Teams';
import { Testimonials } from './sections/Testimonials';

const STILL_QUERY = '(prefers-reduced-motion: reduce)';
const subscribeStill = (onChange: () => void) => {
    const query = window.matchMedia(STILL_QUERY);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
};
const readStill = () => window.matchMedia(STILL_QUERY).matches;

/**
 * The /sensei-review sales page. Sections follow the spec's order; each one reads the content
 * module and buys through the one checkout bridge (JoinProvider).
 */
export function SenseiReviewPage() {
    // Reduced motion is read after hydration so the server and the first client render match.
    // Then the page mounts once more with every entrance skipped, so nothing moves.
    const still = useSyncExternalStore(subscribeStill, readStill, () => false);

    return (
        <JoinProvider>
            <StillContext.Provider value={still}>
                <div className='fc' key={still ? 'still' : 'moving'}>
                    <style>{fightCardCss}</style>
                    <Hero />
                    <HowItWorks />
                    <Comparison />
                    <Teams />
                    <Schedule />
                    <Senseis />
                    <SampleReviewGate />
                    <Testimonials />
                    <Pricing />
                    <Faq />
                    <FinalCta />
                    <StickyOfferBar />
                </div>
            </StillContext.Provider>
        </JoinProvider>
    );
}
