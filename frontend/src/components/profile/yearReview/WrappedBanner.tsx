'use client';

import { Link } from '@/components/navigation/Link';
import { ChessDojoIcon } from '@/style/ChessDojoIcon';
import { Close } from '@mui/icons-material';
import { Button, IconButton, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useState, useSyncExternalStore } from 'react';
import { showLoudEntry } from './entryVisibility';
import { recapYear } from './recapYear';
import { useWrappedStatus } from './useWrappedStatus';
import { DOJO } from './wrapped/tokens';

function useBannerClosed(year: number): boolean {
    return useSyncExternalStore(
        (onChange) => {
            window.addEventListener('storage', onChange);
            return () => window.removeEventListener('storage', onChange);
        },
        () => localStorage.getItem(storageKey(year)) === '1',
        () => true,
    );
}

function storageKey(year: number): string {
    return `dojo-wrapped-banner-closed:${year}`;
}

/** The signed-in member's own profile. Nothing is reserved while the status is loading. */
export function WrappedBanner({ username }: { username: string }) {
    const t = useTranslations('wrapped');
    const now = new Date();
    const year = recapYear(now);
    const status = useWrappedStatus(username, year);
    const storedClosed = useBannerClosed(year);
    const [closed, setClosed] = useState(false);
    if (!showLoudEntry(status, now) || storedClosed || closed) {
        return null;
    }
    const wrapped = t('name');
    return (
        <Stack
            data-testid='wrapped-banner'
            direction='row'
            sx={{
                alignItems: 'center',
                gap: 1.25,
                mb: 2,
                pl: 1.5,
                pr: 0.25,
                minHeight: 48,
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: 1,
            }}
        >
            <ChessDojoIcon
                aria-hidden
                sx={{ fontSize: '1.35rem', flexShrink: 0, color: DOJO.orange }}
            />
            <Typography
                sx={{
                    flex: 1,
                    minWidth: 0,
                    py: 1,
                    fontSize: '0.95rem',
                    lineHeight: 1.3,
                    textWrap: 'balance',
                }}
            >
                {t('bannerReady', { year, wrapped })}
            </Typography>
            <Button
                component={Link}
                href={`/profile/${encodeURIComponent(username)}/wrapped/${year}?source=profile_banner`}
                variant='outlined'
                color='inherit'
                sx={{ flexShrink: 0, minHeight: 44, my: 0.5, whiteSpace: 'nowrap' }}
            >
                {t('bannerWatch')}
            </Button>
            <IconButton
                aria-label={t('close')}
                onClick={() => {
                    localStorage.setItem(storageKey(year), '1');
                    setClosed(true);
                }}
                sx={{ flexShrink: 0, width: 44, height: 44, color: 'text.secondary' }}
            >
                <Close fontSize='small' />
            </IconButton>
        </Stack>
    );
}
