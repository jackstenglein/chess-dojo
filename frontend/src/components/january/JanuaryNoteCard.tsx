'use client';

import { Link } from '@/components/navigation/Link';
import { isStarterPlanFinished } from '@/components/profile/trainingPlan/starter/starterProgress';
import { User } from '@jackstenglein/chess-dojo-common/src/database/user';
import { ArrowForward } from '@mui/icons-material';
import { Button, Card, CardContent, Stack, Typography } from '@mui/material';
import { useEffect } from 'react';
import { NOTE_COPY } from './content';
import { getJanuaryAudience, getJanuaryNote, JANUARY_PROMO } from './promo';
import { trackJanuary } from './track';
import { useJanuaryNow } from './useJanuaryNow';

/**
 * On a member's own training plan: where they stand with the January offer. Cohort
 * members see the Starter Plan deadline, members from before see how to earn the
 * upgrade, and everyone else sees nothing.
 */
export function JanuaryNoteCard({ user }: { user: User }) {
    const now = useJanuaryNow();
    const note = now ? getJanuaryNote(user, now, isStarterPlanFinished(user.tutorials)) : undefined;
    const kind = note?.kind;
    const audience = getJanuaryAudience(user);

    useEffect(() => {
        if (kind) {
            trackJanuary('view', { placement: 'training_plan', audience });
        }
    }, [kind, audience]);

    if (!note) {
        return null;
    }

    const copy =
        note.kind === 'cohortProgress'
            ? NOTE_COPY.cohortProgress
            : note.kind === 'cohortDone'
              ? note.canClaimUpgrade
                  ? NOTE_COPY.cohortClaim
                  : NOTE_COPY.cohortDone
              : note.canClaimUpgrade
                ? NOTE_COPY.memberClaim
                : NOTE_COPY.memberUpgrade;

    return (
        <Card
            variant='outlined'
            data-testid={`january-note-${note.kind}`}
            sx={{
                width: 1,
                borderRadius: 3,
                borderLeft: '4px solid var(--mui-palette-dojoOrange-main)',
            }}
        >
            <CardContent sx={{ p: 2.5, '&:last-child': { pb: 2.5 } }}>
                <Stack
                    direction={{ xs: 'column', md: 'row' }}
                    sx={{
                        gap: 2,
                        alignItems: { xs: 'flex-start', md: 'center' },
                        justifyContent: 'space-between',
                    }}
                >
                    <Stack spacing={0.5}>
                        <Typography sx={{ fontWeight: 700, fontSize: '1.05rem' }}>
                            {copy.title}
                        </Typography>
                        <Typography variant='body2' color='text.secondary'>
                            {copy.body}
                        </Typography>
                    </Stack>
                    <Button
                        component={Link}
                        href={JANUARY_PROMO.path}
                        onClick={() =>
                            trackJanuary('cta', {
                                placement: 'training_plan',
                                audience,
                                action: 'see_offer',
                            })
                        }
                        variant='outlined'
                        color='dojoOrange'
                        endIcon={<ArrowForward />}
                        sx={{ textTransform: 'none', flexShrink: 0 }}
                    >
                        {NOTE_COPY.cta}
                    </Button>
                </Stack>
            </CardContent>
        </Card>
    );
}
