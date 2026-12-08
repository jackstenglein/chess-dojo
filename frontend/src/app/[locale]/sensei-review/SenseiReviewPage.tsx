'use client';

import { anton, barlow, barlowCondensed } from '@/components/landing/fonts';
import { Box } from '@mui/material';
import { ComponentType, CSSProperties, useEffect } from 'react';
import { HAIRLINE, MUTED, pageSx } from '../class/sections/shared';
import { trackPageView } from './analytics';
import { showTestimonials } from './content/testimonials';
import { JoinProvider } from './join';
import { motionVars } from './motion';
import s from './page.module.css';
import { GROUND, paletteVars } from './palette';
import { Calendar } from './sections/calendar/Calendar';
import { Comparison } from './sections/comparison/Comparison';
import { Faq } from './sections/faq/Faq';
import { FinalCta } from './sections/finalCta/FinalCta';
import { Hero } from './sections/hero/Hero';
import { HowItWorks } from './sections/howItWorks/HowItWorks';
import { Included } from './sections/included/Included';
import { Pricing } from './sections/pricing/Pricing';
import { SampleGateProvider } from './sections/sampleReview/sampleGate';
import { SampleReview } from './sections/sampleReview/SampleReview';
import { Senseis } from './sections/senseis/Senseis';
import { StickyBar } from './sections/stickyBar/StickyBar';
import { Teams } from './sections/teams/Teams';
import { Testimonials } from './sections/testimonials/Testimonials';
import { Ground, SectionProps } from './ui';

/**
 * The page's colours, faces and motion as CSS variables for the stylesheets. Faces, hairline
 * and muted text are /class's; the ground and the meaning colours are in palette.ts.
 */
const tokens = {
    ...paletteVars,
    '--hair': HAIRLINE,
    '--muted': MUTED,
    '--f-anton': anton.style.fontFamily,
    '--f-cond': barlowCondensed.style.fontFamily,
    '--f-body': barlow.style.fontFamily,
    ...motionVars,
} as CSSProperties;

/**
 * The sections after the opening, in spec order. A section that is not shown is left out here.
 */
const SECTIONS: ComponentType<SectionProps>[] = [
    Teams,
    Comparison,
    Senseis,
    SampleReview,
    Calendar,
    ...(showTestimonials() ? [Testimonials] : []),
    Included,
    Pricing,
    Faq,
    FinalCta,
];

/**
 * Every section sits on the one black ground. Sections are told apart by space, and by a
 * hairline where one needs an edge, never by a lighter band.
 */
const groundAt = (): Ground => 'ink';

/** The /class page styles, on this page's black. */
const rootSx = { ...pageSx, bgcolor: GROUND.ink, scrollbarColor: `var(--muted) ${GROUND.ink}` };

/**
 * The /sensei-review sales page. Each section reads its own content file and buys through the
 * one checkout bridge (JoinProvider).
 */
export function SenseiReviewPage() {
    useEffect(() => trackPageView(), []);

    return (
        <JoinProvider>
            <SampleGateProvider>
                <Box className={`dark ${s.root}`} sx={rootSx} style={tokens}>
                    <Hero ground='ink' />
                    <HowItWorks ground='ink' />
                    {SECTIONS.map((SectionComponent, index) => (
                        <SectionComponent key={index} ground={groundAt()} />
                    ))}
                    <StickyBar />
                </Box>
            </SampleGateProvider>
        </JoinProvider>
    );
}
