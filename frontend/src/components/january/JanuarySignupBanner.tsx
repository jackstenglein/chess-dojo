'use client';

import { Card, CardContent, Typography } from '@mui/material';
import { useEffect } from 'react';
import { BANNER_COPY } from './content';
import { getJanuaryAudience, getJanuaryPhase } from './promo';
import { trackJanuary } from './track';
import { useJanuaryNow } from './useJanuaryNow';
import { useJanuaryUser } from './useJanuaryUser';

/**
 * The January offer, above the plans a new account picks while finishing sign-up.
 * Those plans are the usual price list, so this is where the cohort offer is named.
 */
export function JanuarySignupBanner() {
    const user = useJanuaryUser();
    const now = useJanuaryNow();
    const phase = now ? getJanuaryPhase(now) : 'before';
    const audience = getJanuaryAudience(user);
    const show = phase === 'signup' && audience === 'newcomer';

    useEffect(() => {
        if (show) {
            trackJanuary('view', { placement: 'signup_pricing', audience });
        }
    }, [show, audience]);

    if (!show) {
        return null;
    }

    return (
        <Card
            variant='outlined'
            data-testid='january-signup-banner'
            sx={{
                width: 1,
                mb: 3,
                borderRadius: 3,
                borderLeft: '4px solid var(--mui-palette-dojoOrange-main)',
            }}
        >
            <CardContent sx={{ p: 2.5, '&:last-child': { pb: 2.5 } }}>
                <Typography sx={{ fontWeight: 700, fontSize: '1.05rem' }}>
                    {BANNER_COPY.newcomer.lead}
                </Typography>
                <Typography variant='body2' color='text.secondary' sx={{ mt: 0.5 }}>
                    {BANNER_COPY.newcomer.line}
                </Typography>
            </CardContent>
        </Card>
    );
}
