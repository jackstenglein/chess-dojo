'use client';

import {
    Body,
    Condensed,
    HAIRLINE,
    Heading,
    MUTED,
    ORANGE,
    revealSx,
    Section,
} from '@/app/[locale]/class/sections/shared';
import { Box, Typography } from '@mui/material';
import { MEMBER_VOICES, MemberVoice } from './content';

function Byline({ voice }: { voice: MemberVoice }) {
    return (
        <Box component='figcaption' sx={{ mt: 1.5 }}>
            <Condensed component='span' sx={{ fontSize: '1.25rem', color: ORANGE }}>
                {voice.name}
            </Condensed>
            <Typography component='span' variant='body2' sx={{ ml: 1.25, color: MUTED }}>
                {voice.about}
            </Typography>
        </Box>
    );
}

/** What members wrote about the live classes in the Dojo Discord, in their own words. */
export function MemberVoices() {
    const { lead, others } = MEMBER_VOICES;

    return (
        <Section sx={{ py: { xs: '4rem', md: '6rem' } }}>
            <Heading sx={{ mb: { xs: 4, md: 6 } }}>{MEMBER_VOICES.heading}</Heading>

            <Box
                data-testid='member-voices'
                sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', md: '1.15fr 1fr' },
                    gap: { xs: 4, md: 8 },
                    alignItems: 'start',
                }}
            >
                <Box component='figure' sx={{ ...revealSx, m: 0 }}>
                    <Condensed
                        component='blockquote'
                        sx={{
                            m: 0,
                            fontWeight: 500,
                            fontSize: { xs: '1.9rem', md: '2.6rem' },
                            lineHeight: 1.18,
                            textWrap: 'pretty',
                        }}
                    >
                        “{lead.quote}”
                    </Condensed>
                    <Byline voice={lead} />
                </Box>

                <Box>
                    {others.map((voice) => (
                        <Box
                            component='figure'
                            key={voice.quote}
                            sx={{
                                ...revealSx,
                                m: 0,
                                py: 2.5,
                                borderTop: `1px solid ${HAIRLINE}`,
                                '&:last-of-type': { borderBottom: `1px solid ${HAIRLINE}` },
                            }}
                        >
                            <Body
                                sx={{
                                    color: 'common.white',
                                    fontSize: { xs: '1.08rem', md: '1.15rem' },
                                }}
                            >
                                “{voice.quote}”
                            </Body>
                            <Byline voice={voice} />
                        </Box>
                    ))}
                </Box>
            </Box>

            <Typography variant='body2' sx={{ mt: 3, color: MUTED }}>
                {MEMBER_VOICES.source}
            </Typography>
        </Section>
    );
}
