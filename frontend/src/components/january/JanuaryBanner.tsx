'use client';

import { OFFER_ELEMENT_ID } from '@/app/[locale]/class/sections/shared';
import { AuthStatus, useAuth } from '@/auth/Auth';
import { BANNER_PALETTE } from '@/components/banner/BannerStrip';
import { Link } from '@/components/navigation/Link';
import { usePathname } from '@/i18n/navigation';
import { Close } from '@mui/icons-material';
import { Box, Button, IconButton } from '@mui/material';
import { useEffect, useSyncExternalStore } from 'react';
import { BANNER_COPY } from './content';
import { getJanuaryAudience, getJanuaryPhase, JANUARY_PROMO } from './promo';
import { trackJanuary } from './track';
import { useJanuaryNow } from './useJanuaryNow';
import { useJanuaryUser } from './useJanuaryUser';

const CLOSED_KEY = 'january.bannerClosed';
const listeners = new Set<() => void>();
let closedInMemory: string | null = null;

function subscribe(onChange: () => void) {
    listeners.add(onChange);
    return () => {
        listeners.delete(onChange);
    };
}

/** The day the banner was last closed, as 2026-12-27. */
function readClosedDay(): string | null {
    if (closedInMemory) {
        return closedInMemory;
    }
    try {
        return window.localStorage.getItem(CLOSED_KEY);
    } catch {
        return null;
    }
}

function closeFor(day: string) {
    closedInMemory = day;
    try {
        window.localStorage.setItem(CLOSED_KEY, day);
    } catch {
        // Private browsing: the banner stays closed until the tab reloads.
    }
    listeners.forEach((listener) => listener());
}

/**
 * The January offer in one line, across the top of every page. Visitors and free
 * accounts see the cohort offer while signups are open. Members from before see the
 * upgrade until the end of January. Closing it hides it until the next day.
 */
export function JanuaryBanner() {
    const { status } = useAuth();
    const user = useJanuaryUser();
    const pathname = usePathname();
    const now = useJanuaryNow();
    const closedDay = useSyncExternalStore(subscribe, readClosedDay, () => null);

    const phase = now ? getJanuaryPhase(now) : 'before';
    const audience = getJanuaryAudience(user);
    // The viewer's own calendar day, so a closed banner stays closed until their midnight.
    const today = now?.toLocaleDateString('en-CA');

    let copy: { lead: string; line: string; short: string; cta: string } | undefined;
    if (status !== AuthStatus.Loading && closedDay !== today) {
        if (audience === 'newcomer' && phase === 'signup') {
            copy = BANNER_COPY.newcomer;
        } else if (audience === 'member' && (phase === 'signup' || phase === 'training')) {
            copy = BANNER_COPY.member;
        }
    }

    useEffect(() => {
        if (copy) {
            trackJanuary('view', { placement: 'site_banner', audience });
        }
    }, [copy, audience]);

    if (!copy || !today) {
        return null;
    }

    const onHub = pathname === JANUARY_PROMO.path;
    const palette = BANNER_PALETTE.blue;

    return (
        <Box
            role='region'
            aria-label={copy.lead}
            data-testid='january-banner'
            sx={{ width: 1, px: 2, py: 0.75, bgcolor: palette.bg, color: palette.text }}
        >
            <Box sx={{ display: 'flex', alignItems: 'center', columnGap: 2, minHeight: 28 }}>
                <Box sx={{ flex: '1 1 0', display: { xs: 'none', md: 'block' } }} />
                <Box
                    sx={{
                        flex: { xs: '1 1 auto', md: '0 1 auto' },
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: { xs: 'flex-start', md: 'center' },
                        columnGap: 2,
                        rowGap: 0.75,
                        fontSize: '0.95rem',
                        fontWeight: 500,
                        letterSpacing: '0.01em',
                        lineHeight: 1.43,
                    }}
                >
                    <span>
                        <Box
                            component='strong'
                            sx={{ fontWeight: 800, display: { xs: 'none', md: 'inline' } }}
                        >
                            {copy.lead}{' '}
                        </Box>
                        <Box component='span' sx={{ display: { xs: 'none', md: 'inline' } }}>
                            {copy.line}
                        </Box>
                        <Box component='span' sx={{ display: { md: 'none' } }}>
                            {copy.short}
                        </Box>
                    </span>
                    <Button
                        component={Link}
                        href={
                            onHub ? `${JANUARY_PROMO.path}#${OFFER_ELEMENT_ID}` : JANUARY_PROMO.path
                        }
                        onClick={() =>
                            trackJanuary('cta', {
                                placement: 'site_banner',
                                audience,
                                action: 'see_offer',
                            })
                        }
                        variant='contained'
                        size='small'
                        disableElevation
                        sx={{
                            whiteSpace: 'nowrap',
                            bgcolor: 'grey.900',
                            color: 'common.white',
                            fontWeight: 700,
                            letterSpacing: '0.04em',
                            px: 1.5,
                            py: 0.25,
                            '&:hover': { bgcolor: 'common.black' },
                        }}
                    >
                        {copy.cta}
                    </Button>
                </Box>
                <Box
                    sx={{
                        flex: { md: '1 1 0' },
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'flex-end',
                        mr: -0.5,
                    }}
                >
                    <IconButton
                        aria-label={BANNER_COPY.close}
                        color='inherit'
                        size='small'
                        onClick={() => closeFor(today)}
                    >
                        <Close fontSize='small' />
                    </IconButton>
                </Box>
            </Box>
        </Box>
    );
}
