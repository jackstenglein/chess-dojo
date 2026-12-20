import { Box, Button, Stack } from '@mui/material';
import Image from 'next/image';
import { ReactNode } from 'react';
import {
    Body,
    Condensed,
    HAIRLINE,
    Heading,
    INK_RAISED,
    MUTED,
    ORANGE,
    revealSx,
    Section,
} from '../../class/sections/shared';
import { primaryButtonSx } from '../../rush/sections/parts';
import {
    COMPARISON,
    EXTRAS,
    FEATURES,
    FEATURES_HEADING,
    FORGER_INTRO,
    HELPS,
    PHONE_IMAGE,
} from '../content';
import { LaptopFrame, PhoneFrame, TabletFrame } from './DeviceFrames';
import { FEATURES_ELEMENT_ID, FORGER_ELEMENT_ID } from './FloatingNav';

/** The desktop screenshots are 1600 × 1000. */
const SHOT_WIDTH = 1600;
const SHOT_HEIGHT = 1000;

const cardSx = {
    p: 3,
    borderRadius: 2,
    border: `1px solid ${HAIRLINE}`,
    bgcolor: INK_RAISED,
} as const;

/** What the Forger is, beside the promo video. */
export function ForgerIntro({ onStart }: { onStart: () => void }) {
    return (
        <Section id={FORGER_ELEMENT_ID} sx={{ py: { xs: '4rem', md: '6rem' } }}>
            <Box
                sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) minmax(0, 22rem)' },
                    columnGap: 10,
                    rowGap: 5,
                    alignItems: 'center',
                }}
            >
                <Box>
                    <Heading description={FORGER_INTRO.body} sx={{ mb: { xs: 4, md: 5 } }}>
                        {FORGER_INTRO.heading}
                    </Heading>
                    <Box
                        sx={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                            gap: 2,
                            maxWidth: '36rem',
                        }}
                    >
                        {FORGER_INTRO.facts.map((fact) => (
                            <Box key={fact.value} sx={{ ...cardSx, p: 2.5 }}>
                                <Condensed sx={{ color: ORANGE, fontSize: '2rem' }}>
                                    {fact.value}
                                </Condensed>
                                {fact.label && (
                                    <Body
                                        sx={{
                                            mt: 0.5,
                                            fontSize: '1.05rem',
                                            fontWeight: 600,
                                            color: 'common.white',
                                        }}
                                    >
                                        {fact.label}
                                    </Body>
                                )}
                                <Body sx={{ mt: 0.5, fontSize: '0.95rem', lineHeight: 1.45 }}>
                                    {fact.detail}
                                </Body>
                            </Box>
                        ))}
                    </Box>
                    <Button
                        variant='contained'
                        color='dojoOrange'
                        size='large'
                        onClick={onStart}
                        sx={{
                            ...primaryButtonSx,
                            mt: 4,
                            width: { xs: 1, sm: 'auto' },
                            minWidth: 260,
                        }}
                    >
                        Test your tactics free
                    </Button>
                </Box>

                <PhoneFrame sx={{ width: 1, maxWidth: '20rem', mx: 'auto' }}>
                    <Box
                        component='video'
                        controls
                        playsInline
                        preload='none'
                        poster={FORGER_INTRO.video.poster}
                        aria-label={FORGER_INTRO.video.label}
                        src={FORGER_INTRO.video.src}
                        sx={{ aspectRatio: '9 / 16', bgcolor: '#000' }}
                    />
                </PhoneFrame>
            </Box>
        </Section>
    );
}

/** The main features, each with a screenshot, then the smaller ones in a grid. */
export function ForgerFeatures() {
    return (
        <Box sx={{ borderTop: `1px solid ${HAIRLINE}` }}>
            <Section id={FEATURES_ELEMENT_ID} sx={{ py: { xs: '4rem', md: '6rem' } }}>
                <Heading description={FEATURES_HEADING.description}>
                    {FEATURES_HEADING.heading}
                </Heading>
                <Stack sx={{ gap: { xs: 7, md: 10 } }}>
                    {FEATURES.map((feature, index) => (
                        <Box
                            key={feature.title}
                            sx={{
                                ...revealSx,
                                display: 'grid',
                                gridTemplateColumns: {
                                    xs: '1fr',
                                    md:
                                        index % 2
                                            ? 'minmax(0, 1.5fr) minmax(0, 1fr)'
                                            : 'minmax(0, 1fr) minmax(0, 1.5fr)',
                                },
                                columnGap: 6,
                                rowGap: 2.5,
                                alignItems: 'center',
                            }}
                        >
                            <Box sx={{ order: { md: index % 2 ? 2 : 1 } }}>
                                <Condensed
                                    component='h3'
                                    sx={{
                                        fontWeight: 500,
                                        fontSize: { xs: '1.9rem', md: '2.4rem' },
                                        lineHeight: 1.1,
                                    }}
                                >
                                    {feature.title}
                                </Condensed>
                                <Body sx={{ mt: 1.5, fontSize: { md: '1.2rem' } }}>
                                    {feature.body}
                                </Body>
                            </Box>
                            <Box sx={{ order: { md: index % 2 ? 1 : 2 } }}>
                                <Box sx={{ display: { xs: 'none', md: 'block' } }}>
                                    <DesktopFrame index={index}>
                                        <Image
                                            src={feature.image}
                                            alt={feature.alt}
                                            width={SHOT_WIDTH}
                                            height={SHOT_HEIGHT}
                                            unoptimized
                                            loading='lazy'
                                            style={{ width: '100%', height: 'auto' }}
                                        />
                                    </DesktopFrame>
                                </Box>
                                <Box
                                    sx={{
                                        display: { xs: 'block', md: 'none' },
                                        maxWidth: '20rem',
                                        mx: 'auto',
                                    }}
                                >
                                    <TabletFrame>
                                        <Image
                                            src={feature.phoneImage}
                                            alt={feature.alt}
                                            width={600}
                                            height={800}
                                            unoptimized
                                            loading='lazy'
                                            style={{ width: '100%', height: 'auto' }}
                                        />
                                    </TabletFrame>
                                </Box>
                            </Box>
                        </Box>
                    ))}
                </Stack>

                <Box
                    sx={{
                        mt: { xs: 8, md: 12 },
                        display: 'grid',
                        gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) minmax(0, 17rem)' },
                        columnGap: 6,
                        rowGap: 4,
                        alignItems: 'center',
                    }}
                >
                    <Box
                        sx={{
                            display: 'grid',
                            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' },
                            gap: 2,
                        }}
                    >
                        {EXTRAS.map((extra) => (
                            <Box key={extra.title} sx={cardSx}>
                                <Condensed sx={{ fontSize: '1.4rem' }}>{extra.title}</Condensed>
                                <Body sx={{ mt: 0.75, fontSize: '1rem' }}>{extra.body}</Body>
                            </Box>
                        ))}
                    </Box>
                    <PhoneFrame sx={{ display: { xs: 'none', md: 'block' } }}>
                        <Image
                            src={PHONE_IMAGE.src}
                            alt={PHONE_IMAGE.alt}
                            width={780}
                            height={1688}
                            unoptimized
                            loading='lazy'
                            style={{ width: '100%', height: 'auto' }}
                        />
                    </PhoneFrame>
                </Box>
            </Section>
        </Box>
    );
}

/** How the Forger helps a player improve. */
export function ForgerHelps() {
    return (
        <Box sx={{ borderTop: `1px solid ${HAIRLINE}`, bgcolor: INK_RAISED }}>
            <Section sx={{ py: { xs: '4rem', md: '6rem' } }}>
                <Heading description={HELPS.description}>{HELPS.heading}</Heading>
                <Box
                    sx={{
                        display: 'grid',
                        gridTemplateColumns: {
                            xs: '1fr',
                            sm: 'repeat(2, minmax(0, 1fr))',
                            md: 'repeat(3, minmax(0, 1fr))',
                        },
                        gap: { xs: 2, md: 3 },
                    }}
                >
                    {HELPS.items.map((item, index) => (
                        <Box key={item.title} sx={{ ...cardSx, bgcolor: '#08080F' }}>
                            <Condensed sx={{ color: ORANGE, fontSize: '1.1rem' }}>
                                {index + 1}
                            </Condensed>
                            <Condensed sx={{ mt: 0.5, fontSize: '1.6rem' }}>{item.title}</Condensed>
                            <Body sx={{ mt: 1 }}>{item.body}</Body>
                        </Box>
                    ))}
                </Box>
            </Section>
        </Box>
    );
}

/** The Forger next to a one-size-fits-all tactics course. */
export function ForgerComparison() {
    const cell = { py: { xs: 1.5, md: 2 }, px: { xs: 1.5, md: 2.5 } };
    return (
        <Section maxWidth='md' sx={{ py: { xs: '4rem', md: '6rem' } }}>
            <Heading description={COMPARISON.description}>{COMPARISON.heading}</Heading>
            <Box
                role='table'
                aria-label={COMPARISON.heading}
                sx={{
                    borderRadius: 2,
                    border: `1px solid ${HAIRLINE}`,
                    overflow: 'hidden',
                    '& [role=row]': {
                        display: 'grid',
                        gridTemplateColumns: {
                            xs: '1fr 1fr',
                            sm: 'minmax(0, 8rem) minmax(0, 1fr) minmax(0, 1fr)',
                        },
                        borderTop: `1px solid ${HAIRLINE}`,
                    },
                    '& [role=row]:first-of-type': { borderTop: 0 },
                }}
            >
                <Box role='row' sx={{ bgcolor: INK_RAISED }}>
                    <Box
                        role='columnheader'
                        sx={{ ...cell, display: { xs: 'none', sm: 'block' } }}
                    />
                    <Box role='columnheader' sx={cell}>
                        <Condensed sx={{ color: MUTED, fontSize: '1.2rem' }}>
                            {COMPARISON.generic}
                        </Condensed>
                    </Box>
                    <Box role='columnheader' sx={cell}>
                        <Condensed sx={{ color: ORANGE, fontSize: '1.2rem' }}>
                            {COMPARISON.forger}
                        </Condensed>
                    </Box>
                </Box>
                {COMPARISON.rows.map((row) => (
                    <Box key={row.topic} role='row'>
                        <Box
                            role='rowheader'
                            sx={{
                                ...cell,
                                gridColumn: { xs: '1 / -1', sm: 'auto' },
                                pb: { xs: 0, sm: 2 },
                                color: 'common.white',
                                fontWeight: 600,
                            }}
                        >
                            {row.topic}
                        </Box>
                        <Box role='cell' sx={{ ...cell, color: MUTED }}>
                            {row.generic}
                        </Box>
                        <Box
                            role='cell'
                            sx={{
                                ...cell,
                                color: 'common.white',
                                bgcolor: 'rgba(247, 148, 31, 0.08)',
                            }}
                        >
                            {row.forger}
                        </Box>
                    </Box>
                ))}
            </Box>
        </Section>
    );
}

/** Wide screenshots alternate between a laptop and a tablet. */
function DesktopFrame({ index, children }: { index: number; children: ReactNode }) {
    return index % 2 ? (
        <TabletFrame>{children}</TabletFrame>
    ) : (
        <LaptopFrame>{children}</LaptopFrame>
    );
}
