'use client';

import { AuthStatus, useAuth } from '@/auth/Auth';
import kostyaImage from '@/components/landing/kostya.webp';
import { Link } from '@/components/navigation/Link';
import { ChessDojoIcon } from '@/style/ChessDojoIcon';
import { PlayArrowRounded } from '@mui/icons-material';
import { Box, Button } from '@mui/material';
import { useTranslations } from 'next-intl';
import Image from 'next/image';
import { isPostmortemOwner } from './share/audience';
import { YearReviewCardSource } from './share/cardModel';
import { useWrappedStatus } from './useWrappedStatus';
import { DOJO } from './wrapped/tokens';
import { displaySx, mainButtonSx } from './wrapped/type';

interface WrappedEntryProps {
    username: string;
    review: YearReviewCardSource;
}

/** The address and the label of the story of this review, or null when it has too little to tell. */
export function useWrappedEntry({ username, review }: WrappedEntryProps) {
    const t = useTranslations('wrapped');
    const { user, status } = useAuth();
    const year = Number(review.period);
    const wrappedStatus = useWrappedStatus(username, Number.isInteger(year) ? year : undefined);
    if (wrappedStatus !== 'ready' || !Number.isInteger(year)) {
        return null;
    }
    const owner =
        status === AuthStatus.Authenticated && isPostmortemOwner(user?.username, username);
    const wrapped = t('name');
    return {
        href: `/profile/${encodeURIComponent(username)}/wrapped/${year}?source=postmortem`,
        label: owner
            ? t('heroOwner', { wrapped })
            : t('heroVisitor', { name: review.displayName ?? '', wrapped }),
        name: wrapped,
        year,
    };
}

type WrappedEntry = NonNullable<ReturnType<typeof useWrappedEntry>>;

export function WrappedButton({ entry }: { entry: WrappedEntry }) {
    return (
        <Button
            component={Link}
            href={entry.href}
            data-testid='wrapped-hero'
            sx={{ ...mainButtonSx, alignSelf: 'flex-start' }}
        >
            {entry.label}
        </Button>
    );
}

/** The story's cover as a video poster. The button beside it has the same link for the keyboard. */
export function WrappedPoster({ entry }: { entry: WrappedEntry }) {
    return (
        <Box
            component={Link}
            href={entry.href}
            aria-hidden
            tabIndex={-1}
            sx={{
                containerType: 'inline-size',
                position: 'relative',
                display: 'block',
                width: '100%',
                aspectRatio: '16 / 9',
                overflow: 'hidden',
                bgcolor: DOJO.ink,
                border: `1px solid ${DOJO.hairline}`,
                borderRadius: '12px',
                color: DOJO.white,
                textDecoration: 'none',
                transition: 'border-color 200ms ease-out',
                '&:hover': { borderColor: DOJO.outline },
                '&:hover .wrapped-play': { bgcolor: DOJO.orangeHover },
            }}
        >
            <Box sx={{ position: 'absolute', right: '-1.5cqw', bottom: '-2.3cqw', width: '50cqw' }}>
                <Image
                    src={kostyaImage}
                    alt=''
                    priority
                    sizes='(min-width: 900px) 300px, 50vw'
                    style={{ display: 'block', width: '100%', height: 'auto' }}
                />
            </Box>
            <ChessDojoIcon
                sx={{ position: 'absolute', left: '6cqw', top: '4.5cqw', fontSize: '8cqw' }}
            />
            <Box
                component='span'
                sx={{
                    ...displaySx,
                    position: 'absolute',
                    left: '6cqw',
                    top: '14cqw',
                    width: '44cqw',
                    fontSize: '7.4cqw',
                    lineHeight: 1.12,
                    textTransform: 'uppercase',
                }}
            >
                {entry.name}{' '}
                <Box component='span' sx={{ color: DOJO.orange }}>
                    {entry.year}
                </Box>
            </Box>
            <Box
                className='wrapped-play'
                sx={{
                    position: 'absolute',
                    left: '6cqw',
                    bottom: '4.5cqw',
                    display: 'grid',
                    placeItems: 'center',
                    width: '10cqw',
                    aspectRatio: '1',
                    borderRadius: '50%',
                    bgcolor: DOJO.orange,
                    color: DOJO.onOrange,
                    transition: 'background-color 200ms ease-out',
                }}
            >
                <PlayArrowRounded sx={{ fontSize: '6.6cqw' }} />
            </Box>
        </Box>
    );
}
