'use client';

import {
    Body,
    Condensed,
    EASE_OUT,
    HAIRLINE,
    INK,
    INK_RAISED,
    MUTED,
    ORANGE,
    riseIn,
} from '@/app/[locale]/class/sections/shared';
import { anton } from '@/components/landing/fonts';
import senseisImage from '@/components/landing/hero.webp';
import backgroundImage from '@/components/landing/main-background.webp';
import { fontFamily } from '@/style/font';
import { Box, Button, Container, Stack, Typography } from '@mui/material';
import { keyframes } from '@mui/material/styles';
import Image from 'next/image';
import { HERO_COPY, HeroVariant, TICKET } from './content';
import { JANUARY_PROMO } from './promo';

export const GOLD = '#E8C06A';
export const GREEN = '#7FD66B';
const ON_ORANGE = '#0b0b12';

const fall = keyframes`
    from { transform: translate3d(0, -24px, 0); }
    to { transform: translate3d(22px, 1100px, 0); }
`;

/** Spread by index rather than at random, so the server and the browser agree. */
const FLAKES = Array.from({ length: 30 }, (_, index) => ({
    left: (index * 37) % 100,
    size: 2 + (index % 3),
    duration: 16 + (index % 7) * 3,
    delay: -((index * 2.3) % 22),
    opacity: 0.16 + (index % 5) * 0.07,
}));

function Snowfall() {
    return (
        <Box
            aria-hidden
            sx={{
                position: 'absolute',
                inset: 0,
                zIndex: -1,
                overflow: 'hidden',
                pointerEvents: 'none',
                '@media (prefers-reduced-motion: reduce)': { display: 'none' },
            }}
        >
            {FLAKES.map((flake, index) => (
                <Box
                    key={index}
                    sx={{
                        position: 'absolute',
                        top: 0,
                        left: `${flake.left}%`,
                        width: flake.size,
                        height: flake.size,
                        borderRadius: '50%',
                        bgcolor: 'common.white',
                        opacity: flake.opacity,
                        animation: `${fall} ${flake.duration}s linear ${flake.delay}s infinite`,
                    }}
                />
            ))}
        </Box>
    );
}

function entranceSx(delayMs: number) {
    return { animation: `${riseIn} 900ms ${EASE_OUT} ${delayMs}ms both` };
}

/** The offer as a ticket: what to do, by when, and what it earns. */
function OfferTicket({ variant }: { variant: Exclude<HeroVariant, 'evergreen'> }) {
    const ticket = variant === 'member' ? TICKET.member : TICKET.cohort;
    const last = ticket.lines.length - 1;

    return (
        <Box
            data-testid='january-ticket'
            sx={{
                position: 'relative',
                width: 1,
                maxWidth: '26rem',
                mx: 'auto',
                bgcolor: INK_RAISED,
                borderRadius: 3,
                border: `1px solid ${HAIRLINE}`,
                boxShadow: '0 40px 90px -30px rgba(0, 0, 0, 0.9)',
                transform: { md: 'rotate(1.5deg)' },
            }}
        >
            <Box
                sx={{
                    px: 3,
                    py: 2.25,
                    borderRadius: '11px 11px 0 0',
                    bgcolor: variant === 'gift' ? ORANGE : 'transparent',
                    color: variant === 'gift' ? ON_ORANGE : 'common.white',
                    borderBottom: `2px dashed ${variant === 'gift' ? 'rgba(11, 11, 18, 0.35)' : HAIRLINE}`,
                }}
            >
                {variant === 'gift' && (
                    <Stack direction='row' sx={{ alignItems: 'center', gap: 2 }}>
                        <Box
                            aria-hidden
                            sx={{
                                flexShrink: 0,
                                width: 22,
                                height: 22,
                                borderRadius: '50%',
                                bgcolor: INK,
                                boxShadow: 'inset 0 0 0 3px rgba(11, 11, 18, 0.25)',
                            }}
                        />
                        <Box>
                            <Condensed sx={{ fontSize: '1.15rem' }}>To: a chess player</Condensed>
                            <Condensed sx={{ fontSize: '1.15rem' }}>From: you</Condensed>
                        </Box>
                    </Stack>
                )}
                {variant === 'resolution' && (
                    <Stack
                        direction='row'
                        sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 2 }}
                    >
                        <Condensed sx={{ fontSize: '1.15rem', color: MUTED }}>
                            {JANUARY_PROMO.name}
                        </Condensed>
                        <Typography
                            aria-hidden
                            sx={{
                                fontFamily: (theme) => fontFamily(theme, anton),
                                fontSize: '2.6rem',
                                lineHeight: 1,
                                color: 'transparent',
                                WebkitTextStroke: `1.5px ${GOLD}`,
                            }}
                        >
                            2027
                        </Typography>
                    </Stack>
                )}
                {variant === 'member' && (
                    <Condensed sx={{ fontSize: '1.15rem', color: MUTED }}>
                        January upgrade for current members
                    </Condensed>
                )}
            </Box>

            <Box sx={{ px: 3, pt: 1 }}>
                {ticket.lines.map((line, index) => (
                    <Stack
                        key={line.label}
                        direction='row'
                        sx={{
                            py: 1.75,
                            gap: 2,
                            alignItems: 'baseline',
                            justifyContent: 'space-between',
                            borderBottom: `1px solid ${HAIRLINE}`,
                        }}
                    >
                        <Stack direction='row' sx={{ gap: 1.5, alignItems: 'baseline' }}>
                            <Condensed sx={{ fontSize: '1.1rem', color: ORANGE }}>
                                {index + 1}
                            </Condensed>
                            <Condensed sx={{ fontSize: '1.35rem' }}>{line.label}</Condensed>
                        </Stack>
                        {index === last ? (
                            <Typography
                                sx={{
                                    fontFamily: (theme) => fontFamily(theme, anton),
                                    fontSize: '2.75rem',
                                    lineHeight: 1,
                                    whiteSpace: 'nowrap',
                                    color: GREEN,
                                }}
                            >
                                {line.value}
                            </Typography>
                        ) : (
                            <Condensed sx={{ fontSize: '1.35rem', whiteSpace: 'nowrap' }}>
                                {line.value}
                            </Condensed>
                        )}
                    </Stack>
                ))}
            </Box>
            <Body sx={{ px: 3, py: 2, fontSize: '0.98rem' }}>{ticket.footer}</Body>
        </Box>
    );
}

export function JanuaryHero({
    variant,
    onPrimary,
    onSecondary,
}: {
    variant: HeroVariant;
    onPrimary: () => void;
    onSecondary: () => void;
}) {
    const copy = HERO_COPY[variant];
    const winter = variant !== 'evergreen';

    return (
        <Box
            data-testid={`january-hero-${variant}`}
            sx={{ position: 'relative', overflow: 'hidden', isolation: 'isolate' }}
        >
            <Box aria-hidden sx={{ position: 'absolute', inset: 0, zIndex: -3 }}>
                <Image
                    src={backgroundImage}
                    alt=''
                    fill
                    priority
                    sizes='100vw'
                    style={{ objectFit: 'cover', objectPosition: 'center 30%' }}
                />
            </Box>
            <Box
                aria-hidden
                sx={{
                    position: 'absolute',
                    inset: 0,
                    zIndex: -2,
                    background: `linear-gradient(180deg, rgba(7, 7, 18, 0.88) 0%, rgba(7, 7, 18, 0.94) 55%, ${INK} 100%)`,
                }}
            />
            {winter && <Snowfall />}

            <Container
                maxWidth='lg'
                sx={{
                    py: { xs: 6, md: 10 },
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', md: '1.25fr 1fr' },
                    gap: { xs: 5, md: 7 },
                    alignItems: 'center',
                }}
            >
                <Box>
                    <Typography
                        component='h1'
                        sx={{
                            ...entranceSx(0),
                            fontFamily: (theme) => fontFamily(theme, anton),
                            fontSize: { xs: '2.5rem', sm: '3.25rem', md: '4.1rem' },
                            lineHeight: 1.1,
                            letterSpacing: '0.005em',
                        }}
                    >
                        <Box
                            component='span'
                            sx={{
                                display: 'block',
                                mb: '0.3em',
                                fontSize: '0.56em',
                                lineHeight: 1.15,
                            }}
                        >
                            {copy.lead}
                        </Box>
                        {copy.answer}
                        <Box component='span' sx={{ color: ORANGE, whiteSpace: 'nowrap' }}>
                            {copy.mark}
                        </Box>
                    </Typography>
                    <Body
                        sx={{
                            ...entranceSx(120),
                            mt: { xs: 2.5, md: 3 },
                            maxWidth: '34rem',
                            color: 'common.white',
                            fontSize: { xs: '1.15rem', md: '1.3rem' },
                        }}
                    >
                        {copy.body}
                    </Body>
                    <Stack
                        direction='row'
                        sx={{ ...entranceSx(200), mt: 3.5, gap: 1.5, flexWrap: 'wrap' }}
                    >
                        <Button
                            variant='contained'
                            color='dojoOrange'
                            size='large'
                            onClick={onPrimary}
                            sx={{ minHeight: 52, px: 4, fontWeight: 600, fontSize: '1.05rem' }}
                        >
                            {copy.primaryCta}
                        </Button>
                        <Button
                            variant='outlined'
                            color='inherit'
                            size='large'
                            onClick={onSecondary}
                            sx={{
                                minHeight: 52,
                                fontWeight: 600,
                                borderColor: 'rgba(255, 255, 255, 0.6)',
                            }}
                        >
                            {copy.secondaryCta}
                        </Button>
                    </Stack>
                </Box>

                <Box sx={entranceSx(260)}>
                    {variant === 'evergreen' ? (
                        <Image
                            src={senseisImage}
                            alt='IM David Pruess, GM Jesse Kraai and IM Kostya Kavutskiy'
                            sizes='(max-width: 900px) 100vw, 520px'
                            style={{
                                width: '100%',
                                height: 'auto',
                                display: 'block',
                                borderRadius: 8,
                            }}
                        />
                    ) : (
                        <OfferTicket variant={variant} />
                    )}
                </Box>
            </Container>
        </Box>
    );
}
