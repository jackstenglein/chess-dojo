'use client';

import {
    Body,
    Condensed,
    EASE_OUT,
    HAIRLINE,
    Heading,
    INK_RAISED,
    MUTED,
    ORANGE,
    Section,
} from '@/app/[locale]/class/sections/shared';
import { anton } from '@/components/landing/fonts';
import { StarterStepId } from '@/components/profile/trainingPlan/starter/starterPlan';
import { fontFamily } from '@/style/font';
import { Check, Replay } from '@mui/icons-material';
import { Box, Button, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { JOURNEY_COPY } from './content';
import { GREEN } from './JanuaryHero';

export const JOURNEY_ELEMENT_ID = 'how-it-works';

/**
 * The Starter Plan's steps as a free account gets them, in the order the training plan
 * shows them. Free accounts have no master game step (starterPlan.ts), and January is free.
 */
const STEP_IDS = Object.values(StarterStepId).filter((id) => id !== StarterStepId.MasterGame);
const TOTAL = STEP_IDS.length;
const TICK_MS = 520;
const ON_ORANGE = '#0b0b12';

/**
 * Starts with every step ticked, which is what a browser without scripts or with motion
 * turned down keeps. When the section is still below the screen it clears the ticks,
 * then ticks them off one by one as the reader reaches it.
 */
function useTickOff() {
    const ref = useRef<HTMLDivElement>(null);
    const armed = useRef(false);
    const [done, setDone] = useState(TOTAL);
    const [playing, setPlaying] = useState(false);

    useEffect(() => {
        const element = ref.current;
        if (
            !element ||
            typeof IntersectionObserver === 'undefined' ||
            window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ) {
            return;
        }
        const observer = new IntersectionObserver(
            (entries) => {
                const entry = entries[entries.length - 1];
                if (!entry.isIntersecting) {
                    if (entry.boundingClientRect.top > 0 && !armed.current) {
                        armed.current = true;
                        setDone(0);
                    }
                    return;
                }
                if (armed.current && entry.intersectionRatio >= 0.25) {
                    observer.disconnect();
                    setPlaying(true);
                }
            },
            { threshold: [0, 0.25] },
        );
        observer.observe(element);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        if (!playing || done >= TOTAL) {
            return;
        }
        const id = window.setTimeout(() => setDone(done + 1), TICK_MS);
        return () => window.clearTimeout(id);
    }, [playing, done]);

    const replay = () => {
        setDone(0);
        setPlaying(true);
    };

    return { ref, done, replay };
}

function StepMarker({ index, ticked }: { index: number; ticked: boolean }) {
    return (
        <Box
            aria-hidden
            sx={{
                position: 'relative',
                flexShrink: 0,
                width: 40,
                height: 40,
                borderRadius: '50%',
                border: '1.5px solid rgba(255, 255, 255, 0.3)',
                display: 'grid',
                placeItems: 'center',
            }}
        >
            <Condensed sx={{ fontSize: '1.15rem', color: MUTED }}>{index + 1}</Condensed>
            <Box
                sx={{
                    position: 'absolute',
                    inset: '-1.5px',
                    borderRadius: '50%',
                    display: 'grid',
                    placeItems: 'center',
                    color: ON_ORANGE,
                    bgcolor: ORANGE,
                    opacity: ticked ? 1 : 0,
                    transform: ticked ? 'scale(1)' : 'scale(0.4)',
                    transition: `opacity 260ms ${EASE_OUT}, transform 420ms ${EASE_OUT}`,
                }}
            >
                <Check sx={{ fontSize: 22 }} />
            </Box>
        </Box>
    );
}

/** The Starter Plan steps, ticked off in turn, and what finishing them does to February. */
export function JanuaryJourney({ onCta }: { onCta: () => void }) {
    const { ref, done, replay } = useTickOff();
    const finished = done >= TOTAL;
    const { progress } = JOURNEY_COPY;
    const t = useTranslations('profile.trainingPlan.starter.steps');

    return (
        <Section
            id={JOURNEY_ELEMENT_ID}
            sx={{
                pb: { xs: '3.5rem', md: '5rem' },
                scrollMarginTop: 'var(--navbar-height, 0px)',
            }}
        >
            <Heading description={JOURNEY_COPY.description}>{JOURNEY_COPY.heading}</Heading>

            <Box
                ref={ref}
                data-testid='january-journey'
                sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', md: '1.4fr 1fr' },
                    gap: { xs: 4, md: 7 },
                    alignItems: 'start',
                }}
            >
                <Box component='ol' sx={{ m: 0, p: 0, listStyle: 'none' }}>
                    {STEP_IDS.map((id, index) => {
                        const ticked = index < done;
                        return (
                            <Stack
                                component='li'
                                key={id}
                                direction='row'
                                sx={{
                                    py: { xs: 2, md: 2.25 },
                                    gap: { xs: 2, md: 2.5 },
                                    alignItems: 'flex-start',
                                    borderTop: `1px solid ${HAIRLINE}`,
                                    '&:last-of-type': { borderBottom: `1px solid ${HAIRLINE}` },
                                }}
                            >
                                <StepMarker index={index} ticked={ticked} />
                                <Box
                                    sx={{
                                        flex: 1,
                                        opacity: ticked ? 1 : 0.55,
                                        transition: `opacity 400ms ${EASE_OUT}`,
                                    }}
                                >
                                    <Stack
                                        direction='row'
                                        sx={{
                                            gap: 2,
                                            alignItems: 'baseline',
                                            justifyContent: 'space-between',
                                        }}
                                    >
                                        <Condensed
                                            component='h3'
                                            sx={{ fontSize: { xs: '1.5rem', md: '1.7rem' } }}
                                        >
                                            {t(`${id}.title`)}
                                        </Condensed>
                                        <Condensed
                                            sx={{
                                                flexShrink: 0,
                                                fontSize: '1.1rem',
                                                fontWeight: 500,
                                                color: ORANGE,
                                            }}
                                        >
                                            {JOURNEY_COPY.trains[id]}
                                        </Condensed>
                                    </Stack>
                                    <Body sx={{ mt: 0.5, fontSize: '1.05rem' }}>
                                        {t(`${id}.description`)}
                                    </Body>
                                </Box>
                            </Stack>
                        );
                    })}
                </Box>

                <Box
                    sx={{
                        position: { md: 'sticky' },
                        top: { md: 'calc(var(--navbar-height, 0px) + 2rem)' },
                        p: { xs: 3, md: 4 },
                        borderRadius: 3,
                        bgcolor: INK_RAISED,
                        border: `1px solid ${HAIRLINE}`,
                        boxShadow: '0 40px 90px -30px rgba(0, 0, 0, 0.9)',
                    }}
                >
                    <Condensed sx={{ fontSize: '1.25rem', fontWeight: 500, color: MUTED }}>
                        {progress.label}
                    </Condensed>
                    <Typography
                        aria-hidden
                        sx={{
                            mt: 0.5,
                            fontFamily: (theme) => fontFamily(theme, anton),
                            fontSize: { xs: '4.5rem', md: '5.5rem' },
                            lineHeight: 1,
                            color: ORANGE,
                        }}
                    >
                        {done}
                        <Box
                            component='span'
                            sx={{ ml: 1.5, fontSize: '0.4em', color: 'common.white' }}
                        >
                            {progress.of} {TOTAL}
                        </Box>
                    </Typography>

                    <Stack aria-hidden direction='row' sx={{ mt: 2, gap: 0.75 }}>
                        {STEP_IDS.map((id, index) => (
                            <Box
                                key={id}
                                sx={{
                                    flex: 1,
                                    height: 8,
                                    borderRadius: 4,
                                    overflow: 'hidden',
                                    bgcolor: 'rgba(255, 255, 255, 0.12)',
                                }}
                            >
                                <Box
                                    sx={{
                                        height: 1,
                                        bgcolor: ORANGE,
                                        transformOrigin: 'left',
                                        transform: index < done ? 'scaleX(1)' : 'scaleX(0)',
                                        transition: `transform 420ms ${EASE_OUT}`,
                                    }}
                                />
                            </Box>
                        ))}
                    </Stack>

                    <Stack
                        direction='row'
                        sx={{
                            mt: 3,
                            pt: 2.5,
                            gap: 2,
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            borderTop: `1px dashed ${HAIRLINE}`,
                        }}
                    >
                        <Condensed sx={{ fontSize: '1.6rem' }}>{progress.february}</Condensed>
                        <Box sx={{ display: 'grid', justifyItems: 'end', alignItems: 'center' }}>
                            <Condensed
                                aria-hidden
                                sx={{
                                    gridArea: '1 / 1',
                                    fontSize: '1.25rem',
                                    fontWeight: 500,
                                    color: MUTED,
                                    opacity: finished ? 0 : 1,
                                    transition: `opacity 200ms ${EASE_OUT}`,
                                }}
                            >
                                {progress.before}
                            </Condensed>
                            <Typography
                                sx={{
                                    gridArea: '1 / 1',
                                    fontFamily: (theme) => fontFamily(theme, anton),
                                    fontSize: '3.75rem',
                                    lineHeight: 1,
                                    color: GREEN,
                                    opacity: finished ? 1 : 0,
                                    transform: finished ? 'scale(1)' : 'scale(1.3)',
                                    transition: `opacity 300ms ${EASE_OUT} 200ms, transform 500ms ${EASE_OUT} 200ms`,
                                }}
                            >
                                {progress.after}
                            </Typography>
                        </Box>
                    </Stack>
                    <Body sx={{ mt: 1, fontSize: '1rem' }}>{progress.caption}</Body>

                    <Button
                        fullWidth
                        variant='contained'
                        color='dojoOrange'
                        size='large'
                        onClick={onCta}
                        sx={{ mt: 2.5, minHeight: 52, fontWeight: 600, fontSize: '1.1rem' }}
                    >
                        {JOURNEY_COPY.cta}
                    </Button>
                    <Button
                        fullWidth
                        color='inherit'
                        startIcon={<Replay />}
                        onClick={replay}
                        sx={{
                            mt: 1,
                            minHeight: 44,
                            color: MUTED,
                            '@media (prefers-reduced-motion: reduce)': { display: 'none' },
                        }}
                    >
                        {JOURNEY_COPY.replay}
                    </Button>
                </Box>
            </Box>
        </Section>
    );
}
