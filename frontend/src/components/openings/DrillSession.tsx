'use client';

import { EventType, trackEvent } from '@/analytics/events';
import { useApi } from '@/api/Api';
import type { OpeningSrsDueResponse } from '@/api/openingsApi';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { useAuth } from '@/auth/Auth';
import { Link } from '@/components/navigation/Link';
import {
    OpeningColor,
    OpeningRepertoire,
    OpeningSrsReviewItem,
} from '@/database/openings';
import LoadingPage from '@/loading/LoadingPage';
import { collectOurNodes } from '@jackstenglein/chess-dojo-common/src/openings/coverage';
import { bookSansAtFen } from '@jackstenglein/chess-dojo-common/src/openings/pgnStats';
import {
    Alert,
    Button,
    Container,
    Stack,
    Typography,
} from '@mui/material';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import DrillCardBoard, { type DrillGrade } from './DrillCardBoard';

type DueCard = OpeningSrsDueResponse['cards'][number];

type DrillItem = {
    repertoireOwner: string;
    repertoireId: string;
    repertoireName: string;
    color: OpeningColor;
    fen: string;
    bookSans: string[];
};

type GradedItem = OpeningSrsReviewItem & {
    revealed: boolean;
    attempts: number;
    san?: string;
};

const MAX_SESSION_CARDS = 20;

/**
 * Interactive SRS drill: board + move grading + review API + session summary.
 * Deep-link: /openings/drill?requirementId=...&owner=...&id=...
 */
export default function DrillSession() {
    const api = useApi();
    const { user, updateUser } = useAuth();
    const searchParams = useSearchParams();
    const requirementId = searchParams.get('requirementId') ?? undefined;
    const filterOwner = searchParams.get('owner') ?? undefined;
    const filterId = searchParams.get('id') ?? undefined;

    const setupRequest = useRequest<DrillItem[]>();
    const reviewRequest = useRequest();
    const completeRequest = useRequest();

    const [index, setIndex] = useState(0);
    const [graded, setGraded] = useState<GradedItem[]>([]);
    const [phase, setPhase] = useState<'drill' | 'summary'>('drill');
    const startedAt = useRef(Date.now());
    const pgnCache = useRef(new Map<string, OpeningRepertoire>());

    useEffect(() => {
        if (!user || setupRequest.isSent()) {
            return;
        }
        setupRequest.onStart();
        startedAt.current = Date.now();

        void (async () => {
            try {
                const dueResp = await api.listSrsDue();
                let dueCards: DueCard[] = dueResp.data.cards ?? [];
                if (filterOwner && filterId) {
                    dueCards = dueCards.filter(
                        (c) => c.repertoireOwner === filterOwner && c.repertoireId === filterId,
                    );
                }

                const loadRep = async (owner: string, id: string) => {
                    const key = `${owner}/${id}`;
                    const cached = pgnCache.current.get(key);
                    if (cached) {
                        return cached;
                    }
                    const resp = await api.getOpening(owner, id);
                    pgnCache.current.set(key, resp.data.repertoire);
                    return resp.data.repertoire;
                };

                const items: DrillItem[] = [];

                for (const card of dueCards) {
                    const rep = await loadRep(card.repertoireOwner, card.repertoireId);
                    const bookSans = bookSansAtFen(rep.pgn, card.fen);
                    if (bookSans.length === 0) {
                        continue;
                    }
                    items.push({
                        repertoireOwner: card.repertoireOwner,
                        repertoireId: card.repertoireId,
                        repertoireName: card.repertoireName ?? rep.name,
                        color: (card.color ?? rep.color) as OpeningColor,
                        fen: card.fen,
                        bookSans,
                    });
                    if (items.length >= MAX_SESSION_CARDS) {
                        break;
                    }
                }

                // Seed from repertoire tree when SRS has no due cards yet.
                if (items.length === 0) {
                    const list = await api.listOpenings();
                    let reps = (list.data.repertoires ?? []).filter((r) => r.active);
                    if (filterOwner && filterId) {
                        reps = reps.filter((r) => r.owner === filterOwner && r.id === filterId);
                    }
                    for (const summary of reps) {
                        const rep = await loadRep(summary.owner, summary.id);
                        const nodes = collectOurNodes({
                            pgn: rep.pgn,
                            color: rep.color,
                            maxPly: 40,
                        });
                        for (const node of nodes) {
                            if (node.bookSans.length === 0) {
                                continue;
                            }
                            items.push({
                                repertoireOwner: rep.owner,
                                repertoireId: rep.id,
                                repertoireName: rep.name,
                                color: rep.color,
                                fen: node.fen,
                                bookSans: node.bookSans,
                            });
                            if (items.length >= MAX_SESSION_CARDS) {
                                break;
                            }
                        }
                        if (items.length >= MAX_SESSION_CARDS) {
                            break;
                        }
                    }
                }

                setupRequest.onSuccess(items);
            } catch (err) {
                setupRequest.onFailure(err);
            }
        })();
    }, [api, user, setupRequest, filterOwner, filterId]);

    const cards = setupRequest.data ?? [];
    const current = cards[index];

    const finishSession = useCallback(
        (items: GradedItem[]) => {
            if (!user) {
                return;
            }
            const minutesSpent = Math.max(
                1,
                Math.round((Date.now() - startedAt.current) / 60000) || 1,
            );
            // Prefer at least 1 minute for short sessions so progress still records.
            const minutes = Math.max(1, minutesSpent);
            completeRequest.onStart();
            api.completeOpeningSession({
                kind: 'drill',
                requirementId,
                cohort: user.dojoCohort,
                minutesSpent: minutes,
                countIncrement: Math.max(1, items.length),
                // SRS already applied via review API — do not double-schedule.
            })
                .then((resp) => {
                    trackEvent(EventType.OpeningDrillComplete, {
                        requirementId,
                        cards: items.length,
                        minutesSpent: minutes,
                    });
                    updateUser(resp.data.user);
                    completeRequest.onSuccess();
                    setPhase('summary');
                })
                .catch((err) => completeRequest.onFailure(err));
        },
        [api, user, requirementId, completeRequest, updateUser],
    );

    const onGraded = useCallback(
        (grade: DrillGrade) => {
            if (!current) {
                return;
            }
            const item: GradedItem = {
                repertoireOwner: current.repertoireOwner,
                repertoireId: current.repertoireId,
                fen: current.fen,
                rating: grade.rating,
                revealed: grade.revealed,
                attempts: grade.attempts,
                san: grade.san,
            };
            const nextGraded = [...graded, item];
            setGraded(nextGraded);

            reviewRequest.onStart();
            api.reviewSrs({ items: [item] })
                .then(() => {
                    reviewRequest.onSuccess();
                    if (index + 1 < cards.length) {
                        setIndex((i) => i + 1);
                    } else {
                        finishSession(nextGraded);
                    }
                })
                .catch((err) => {
                    reviewRequest.onFailure(err);
                    // Still advance so a transient review error does not brick the session.
                    if (index + 1 < cards.length) {
                        setIndex((i) => i + 1);
                    } else {
                        finishSession(nextGraded);
                    }
                });
        },
        [api, current, graded, index, cards.length, reviewRequest, finishSession],
    );

    const summary = useMemo(() => {
        const correct = graded.filter((g) => !g.revealed && g.rating >= 3).length;
        const revealed = graded.filter((g) => g.revealed).length;
        return { correct, revealed, total: graded.length };
    }, [graded]);

    if (!user) {
        return (
            <Container maxWidth='sm' sx={{ py: 4 }}>
                <Alert severity='info'>Sign in to drill openings.</Alert>
            </Container>
        );
    }

    if (setupRequest.isLoading() && !setupRequest.data) {
        return <LoadingPage />;
    }

    return (
        <Container maxWidth='md' sx={{ py: 4 }}>
            <RequestSnackbar request={setupRequest} />
            <RequestSnackbar request={reviewRequest} />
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

                {phase === 'summary' ||
                (completeRequest.isSent() && !completeRequest.isFailure()) ? (
                    <Stack spacing={2}>
                        <Alert severity='success'>
                            Session complete — progress and minutes credited
                            {requirementId ? ' to your training plan' : ''}.
                        </Alert>
                        <Typography variant='h6'>Summary</Typography>
                        <Typography>
                            {summary.total} cards · {summary.correct} recalled ·{' '}
                            {summary.revealed} revealed
                        </Typography>
                        <Stack spacing={0.5}>
                            {graded.map((g, i) => (
                                <Typography key={`${g.fen}-${i}`} variant='body2'>
                                    {i + 1}. {g.san ?? '(no move)'} — rating {g.rating}
                                    {g.revealed ? ' (revealed)' : ''} · {g.attempts} attempt
                                    {g.attempts === 1 ? '' : 's'}
                                </Typography>
                            ))}
                        </Stack>
                        <Button component={Link} href='/openings/drill' variant='contained'>
                            Drill again
                        </Button>
                    </Stack>
                ) : cards.length === 0 ? (
                    <Alert severity='info'>
                        No drill positions yet. Add and save lines in an active repertoire, then
                        drill again.
                    </Alert>
                ) : current ? (
                    <>
                        <Typography>
                            Card {index + 1} / {cards.length}
                        </Typography>
                        <Typography variant='body2' color='text.secondary'>
                            {current.repertoireName} · {current.color}
                        </Typography>
                        <DrillCardBoard
                            key={`${current.repertoireId}-${current.fen}-${index}`}
                            fen={current.fen}
                            orientation={current.color === 'black' ? 'black' : 'white'}
                            bookSans={current.bookSans}
                            onGraded={onGraded}
                        />
                    </>
                ) : null}
            </Stack>
        </Container>
    );
}
