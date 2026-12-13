'use client';

import { EventType, trackEvent } from '@/analytics/events';
import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { useAuth } from '@/auth/Auth';
import { Link } from '@/components/navigation/Link';
import LoadingPage from '@/loading/LoadingPage';
import { OpeningSrsReviewItem } from '@/database/openings';
import {
    Alert,
    Button,
    Container,
    Stack,
    Typography,
} from '@mui/material';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { OpeningSrsDueResponse } from '@/api/openingsApi';

/**
 * SRS drill session chrome. Deep-link: /openings/drill?requirementId=...
 */
export default function DrillSession() {
    const api = useApi();
    const { user, updateUser } = useAuth();
    const searchParams = useSearchParams();
    const requirementId = searchParams.get('requirementId') ?? undefined;
    const dueRequest = useRequest<OpeningSrsDueResponse['cards']>();
    const completeRequest = useRequest();
    const [index, setIndex] = useState(0);
    const [reviews, setReviews] = useState<OpeningSrsReviewItem[]>([]);
    const startedAt = useRef(Date.now());

    useEffect(() => {
        if (!user || dueRequest.isSent()) {
            return;
        }
        dueRequest.onStart();
        api.listSrsDue()
            .then((resp) => dueRequest.onSuccess(resp.data.cards))
            .catch((err) => dueRequest.onFailure(err));
    }, [api, user, dueRequest]);

    if (!user) {
        return (
            <Container maxWidth='sm' sx={{ py: 4 }}>
                <Alert severity='info'>Sign in to drill openings.</Alert>
            </Container>
        );
    }

    if (dueRequest.isLoading() && !dueRequest.data) {
        return <LoadingPage />;
    }

    const cards = dueRequest.data ?? [];
    const current = cards[index];

    const rate = (rating: 0 | 1 | 2 | 3 | 4 | 5) => {
        if (!current) {
            return;
        }
        const item: OpeningSrsReviewItem = {
            repertoireOwner: current.repertoireOwner,
            repertoireId: current.repertoireId,
            fen: current.fen,
            rating,
        };
        const nextReviews = [...reviews, item];
        setReviews(nextReviews);
        if (index + 1 < cards.length) {
            setIndex(index + 1);
            return;
        }
        finish(nextReviews);
    };

    const finish = (items: OpeningSrsReviewItem[]) => {
        const minutesSpent = Math.max(
            1,
            Math.round((Date.now() - startedAt.current) / 60000),
        );
        completeRequest.onStart();
        api.completeOpeningSession({
            kind: 'drill',
            requirementId,
            cohort: user.dojoCohort,
            minutesSpent,
            countIncrement: items.length || 1,
            srsReviews: items.length ? items : undefined,
        })
            .then((resp) => {
                trackEvent(EventType.OpeningDrillComplete, {
                    requirementId,
                    cards: items.length,
                    minutesSpent,
                });
                updateUser(resp.data.user);
                completeRequest.onSuccess();
            })
            .catch((err) => completeRequest.onFailure(err));
    };

    return (
        <Container maxWidth='sm' sx={{ py: 4 }}>
            <RequestSnackbar request={dueRequest} />
            <RequestSnackbar request={completeRequest} showSuccess />
            <Stack spacing={2}>
                <Typography variant='h4'>Openings drill</Typography>
                {requirementId && (
                    <Typography variant='body2' color='text.secondary'>
                        Linked requirement: {requirementId}
                    </Typography>
                )}
                <Button component={Link} href='/openings' size='small'>
                    ← Openings home
                </Button>

                {completeRequest.isSent() && !completeRequest.isFailure() ? (
                    <Alert severity='success'>
                        Session complete — progress and minutes credited
                        {requirementId ? ' to your training plan' : ''}.
                    </Alert>
                ) : cards.length === 0 ? (
                    <Alert severity='info'>
                        No due cards yet. Add and save lines in a repertoire, then drill again.
                    </Alert>
                ) : current ? (
                    <>
                        <Typography>
                            Card {index + 1} / {cards.length}
                        </Typography>
                        <Typography variant='body2' color='text.secondary'>
                            {current.repertoireName} · {current.color}
                        </Typography>
                        <Typography
                            component='pre'
                            sx={{
                                p: 2,
                                bgcolor: 'action.hover',
                                borderRadius: 1,
                                overflow: 'auto',
                                fontSize: 12,
                            }}
                        >
                            {current.fen}
                        </Typography>
                        <Stack direction='row' flexWrap='wrap' gap={1}>
                            {([0, 1, 2, 3, 4, 5] as const).map((r) => (
                                <Button
                                    key={r}
                                    variant={r >= 3 ? 'contained' : 'outlined'}
                                    onClick={() => rate(r)}
                                    disabled={completeRequest.isLoading()}
                                >
                                    {r}
                                </Button>
                            ))}
                        </Stack>
                        <Typography variant='caption' color='text.secondary'>
                            Rate 0–5 (SM-2). 3+ = good recall.
                        </Typography>
                    </>
                ) : null}
            </Stack>
        </Container>
    );
}
