'use client';

import {
    Body,
    Condensed,
    HAIRLINE,
    INK,
    MUTED,
    ORANGE,
    revealSx,
    Section,
} from '@/app/[locale]/class/sections/shared';
import { anton } from '@/components/landing/fonts';
import { ChessDojoIcon } from '@/style/ChessDojoIcon';
import { fontFamily } from '@/style/font';
import { Check, ContentCopy, IosShare } from '@mui/icons-material';
import { Box, Button, Stack, Typography } from '@mui/material';
import { useState, useSyncExternalStore } from 'react';
import { INVITE_COPY } from './content';

export const INVITE_ELEMENT_ID = 'invite';

function subscribeToNothing() {
    return () => undefined;
}

const INVITE_QUERY =
    'utm_source=invite&utm_medium=referral&utm_campaign=january-2027&utm_content=friend';

function inviteLink(): string {
    return `${window.location.origin}/january?${INVITE_QUERY}`;
}

/** The card a player sends a friend. */
function InviteCard() {
    return (
        <Box
            aria-hidden
            sx={{
                position: 'relative',
                aspectRatio: '1.6',
                width: 1,
                maxWidth: '30rem',
                mx: 'auto',
                p: { xs: 2.5, md: 3.5 },
                borderRadius: 3,
                overflow: 'hidden',
                color: '#0b0b12',
                background: `linear-gradient(135deg, ${ORANGE} 0%, #F9B257 100%)`,
                boxShadow: '0 40px 90px -30px rgba(0, 0, 0, 0.9)',
                transform: { md: 'rotate(-2deg)' },
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
            }}
        >
            <Box
                sx={{
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    right: '22%',
                    width: 26,
                    bgcolor: INK,
                    opacity: 0.9,
                }}
            />
            <Stack direction='row' sx={{ alignItems: 'center', gap: 1 }}>
                <ChessDojoIcon sx={{ fontSize: '2.25rem' }} />
                <Condensed sx={{ fontSize: '1.4rem' }}>ChessDojo</Condensed>
            </Stack>
            <Box sx={{ position: 'relative', maxWidth: '70%' }}>
                <Typography
                    sx={{
                        fontFamily: (theme) => fontFamily(theme, anton),
                        fontSize: { xs: '1.9rem', md: '2.5rem' },
                        lineHeight: 1.05,
                    }}
                >
                    {INVITE_COPY.card.title}
                </Typography>
                <Condensed sx={{ mt: 0.75, fontSize: '1.1rem', fontWeight: 500 }}>
                    {INVITE_COPY.card.line}
                </Condensed>
            </Box>
            <Condensed sx={{ position: 'relative', fontSize: '1.15rem', fontWeight: 600 }}>
                {INVITE_COPY.card.link}
            </Condensed>
        </Box>
    );
}

export function InviteFriend({ onInvite }: { onInvite: (how: 'copy' | 'share') => void }) {
    const [copied, setCopied] = useState(false);
    // Read after hydration, so the server's HTML and the first browser render match.
    const canShare = useSyncExternalStore(
        subscribeToNothing,
        () => typeof navigator.share === 'function',
        () => false,
    );

    const onCopy = async () => {
        onInvite('copy');
        await navigator.clipboard.writeText(inviteLink());
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2500);
    };

    const onShare = async () => {
        onInvite('share');
        await navigator
            .share({ text: INVITE_COPY.shareText, url: inviteLink() })
            .catch(() => undefined);
    };

    const buttonSx = {
        mt: 3,
        minHeight: 52,
        px: 4,
        fontWeight: 600,
        fontSize: '1.05rem',
        '&:focus-visible': { outline: `2px solid ${ORANGE}`, outlineOffset: '3px' },
        '&:active': { transform: 'translateY(1px)' },
    };

    return (
        <Box
            id={INVITE_ELEMENT_ID}
            data-testid='january-invite'
            sx={{
                bgcolor: '#0D0D18',
                borderBlock: `1px solid ${HAIRLINE}`,
                scrollMarginTop: 'var(--navbar-height, 0px)',
            }}
        >
            <Section>
                <Box
                    sx={{
                        display: 'grid',
                        gridTemplateColumns: { xs: '1fr', md: '1.1fr 1fr' },
                        gap: { xs: 5, md: 8 },
                        alignItems: 'center',
                    }}
                >
                    <Box sx={revealSx}>
                        <Condensed
                            component='h2'
                            sx={{
                                fontWeight: 500,
                                fontSize: { xs: '2.5rem', md: '3.5rem' },
                                lineHeight: 1.05,
                            }}
                        >
                            {INVITE_COPY.heading}
                        </Condensed>
                        <Body sx={{ mt: 2, fontSize: { xs: '1.15rem', md: '1.25rem' } }}>
                            {INVITE_COPY.body}
                        </Body>
                        <Box component='ol' sx={{ m: 0, mt: 3, p: 0, listStyle: 'none' }}>
                            {INVITE_COPY.steps.map((step, index) => (
                                <Stack
                                    component='li'
                                    key={step}
                                    direction='row'
                                    sx={{
                                        py: 1.5,
                                        gap: 2,
                                        alignItems: 'baseline',
                                        borderTop: `1px solid ${HAIRLINE}`,
                                    }}
                                >
                                    <Condensed sx={{ color: ORANGE, fontSize: '1.3rem' }}>
                                        {index + 1}
                                    </Condensed>
                                    <Body sx={{ color: 'common.white' }}>{step}</Body>
                                </Stack>
                            ))}
                        </Box>
                        <Stack direction='row' sx={{ gap: 1.5, flexWrap: 'wrap' }}>
                            <Button
                                onClick={() => void onCopy()}
                                variant='contained'
                                color='dojoOrange'
                                size='large'
                                startIcon={copied ? <Check /> : <ContentCopy />}
                                sx={buttonSx}
                            >
                                {copied ? INVITE_COPY.copied : INVITE_COPY.cta}
                            </Button>
                            {canShare && (
                                <Button
                                    onClick={() => void onShare()}
                                    variant='outlined'
                                    color='dojoOrange'
                                    size='large'
                                    startIcon={<IosShare />}
                                    sx={buttonSx}
                                >
                                    {INVITE_COPY.share}
                                </Button>
                            )}
                        </Stack>
                        <Typography
                            role='status'
                            variant='body2'
                            sx={{ mt: 1.5, minHeight: '1.5em', color: MUTED }}
                        >
                            {copied ? INVITE_COPY.copied : ''}
                        </Typography>
                    </Box>
                    <Box sx={revealSx}>
                        <InviteCard />
                    </Box>
                </Box>
            </Section>
        </Box>
    );
}
