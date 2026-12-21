'use client';

import { anton } from '@/components/landing/fonts';
import { ChessDojoIcon } from '@/style/ChessDojoIcon';
import { fontFamily } from '@/style/font';
import { Box, Container, Stack, Typography } from '@mui/material';
import { STATS } from '../content';
import { BLUE_BAND, useCountUp } from './shared';

function Stat({ target, label }: { target: number; label: string }) {
    const { ref, value } = useCountUp<HTMLDivElement>(target);

    return (
        <Box ref={ref} sx={{ textAlign: 'center' }}>
            <Typography
                sx={{
                    fontFamily: (theme) => fontFamily(theme, anton),
                    fontSize: { xs: '2.5rem', md: '3.5rem' },
                    lineHeight: 1.15,
                    minWidth: '6ch',
                }}
            >
                {value.toLocaleString('en-US')}+
            </Typography>
            <Typography
                variant='body2'
                sx={{ textTransform: 'uppercase', letterSpacing: '0.03em', fontSize: '0.95rem' }}
            >
                {label}
            </Typography>
        </Box>
    );
}

/**
 * The Dojo stats band. With `source`, a ChessDojo logo and the given label sit
 * above the numbers, so it is clear where they come from.
 */
export function ProofBand({
    source,
    stats = STATS,
}: {
    source?: string;
    stats?: { target: number; label: string }[];
}) {
    return (
        <Box sx={{ background: BLUE_BAND }}>
            {source && (
                <Stack
                    direction='row'
                    sx={{
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 1.5,
                        pt: { xs: 3, md: 3.5 },
                        px: 2,
                    }}
                >
                    <ChessDojoIcon
                        aria-label='ChessDojo'
                        sx={{ color: 'white', fontSize: { xs: '44px', md: '52px' } }}
                    />
                    <Typography
                        sx={{
                            textTransform: 'uppercase',
                            letterSpacing: '0.06em',
                            fontWeight: 600,
                            fontSize: { xs: '0.9rem', md: '1rem' },
                        }}
                    >
                        {source}
                    </Typography>
                </Stack>
            )}
            <Container
                maxWidth='lg'
                sx={{
                    pt: source ? { xs: 2, md: 2.5 } : { xs: 3.5, md: 4 },
                    pb: { xs: 3.5, md: 4 },
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' },
                    gap: { xs: 3, sm: 2 },
                }}
            >
                {stats.map((stat) => (
                    <Stat key={stat.label} {...stat} />
                ))}
            </Container>
        </Box>
    );
}
