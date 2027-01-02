'use client';

import { EventType, trackEvent } from '@/analytics/events';
import { useApi } from '@/api/Api';
import { useRequirements } from '@/api/cache/requirements';
import type { OpeningSrsDueResponse } from '@/api/openingsApi';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { useAuth } from '@/auth/Auth';
import { Status } from '@/board/puzzle/PuzzleBoard';
import { Link } from '@/components/navigation/Link';
import { OpeningColor, OpeningRepertoire, OpeningSrsReviewItem } from '@/database/openings';
import LoadingPage from '@/loading/LoadingPage';
import { Chess } from '@jackstenglein/chess';
import { collectOurNodes } from '@jackstenglein/chess-dojo-common/src/openings/coverage';
import {
    bookSansOnTree,
    parseOpeningTree,
} from '@jackstenglein/chess-dojo-common/src/openings/pgnStats';
import { Alert, Box, Button, Stack, Typography, useMediaQuery, useTheme } from '@mui/material';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import DrillCardBoard, { type DrillBoardStatusInfo, type DrillGrade } from './DrillCardBoard';
import { planDrillCredits } from './drillCredit';
import DrillSettings, { useDrillPauseMode } from './DrillSettings';
import {
    drillGradeIsCorrect,
    drillXpForGrade,
    formatPositionClock,
    formatRunClock,
    formatSessionMinutes,
} from './drillXp';
import { buildOpeningProgressUpdate } from './openingProgress';
import { DRILL_MIN_LEFT_PX, DRILL_MIN_RIGHT_PX, useDrillBoardSize } from './useDrillBoardSize';

type DueCard = OpeningSrsDueResponse['cards'][number];

interface DrillItem {
    repertoireOwner: string;
    repertoireId: string;
    repertoireName: string;
    color: OpeningColor;
    fen: string;
    bookSans: string[];
    /** Parsed repertoire tree for comment lookup / pause-if-comments. */
    chess: Chess;
}

type GradedItem = OpeningSrsReviewItem & {
    revealed: boolean;
    attempts: number;
    san?: string;
    xp: number;
};

const MAX_SESSION_CARDS = 20;

type PipResult = 'ok' | 'bad' | null;

function sideToPlayLabel(fen: string): string {
    const turn = fen.split(' ')[1];
    return turn === 'b' ? 'Black to play' : 'White to play';
}

/**
 * Interactive SRS drill: board + move grading + review API + session summary.
 * Layout mirrors Tactics Forger (board left, session panel right).
 * Deep-link: /openings/drill?requirementId=...&owner=...&id=...
 */
export default function DrillSession() {
    const api = useApi();
    const { user } = useAuth();
    const { requirements } = useRequirements(user?.dojoCohort ?? '', false);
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
    const [boardStatus, setBoardStatus] = useState<DrillBoardStatusInfo>({
        status: Status.WaitingForMove,
        revealed: false,
        effectivePause: true,
        comment: null,
    });
    const [pauseMode, setPauseMode] = useDrillPauseMode();
    const theme = useTheme();
    const isMdUp = useMediaQuery(theme.breakpoints.up('md'));
    const isLgUp = useMediaQuery(theme.breakpoints.up('lg'));
    const [layoutEl, setLayoutEl] = useState<HTMLElement | null>(null);
    /** Tighter gap between board and side panels (theme spacing unit → px). */
    const layoutGapPx = isMdUp ? parseFloat(theme.spacing(1)) || 8 : 16;
    const boardSize = useDrillBoardSize(layoutEl, {
        hasLeftColumn: isLgUp,
        hasRightColumn: isMdUp,
        gapPx: layoutGapPx,
    });

    const startedAt = useRef(Date.now());
    const positionStartedAt = useRef(Date.now());
    /** Wall-clock when the position timer was frozen (effective pause + solved). */
    const positionFrozenAt = useRef<number | null>(null);
    const pgnCache = useRef(new Map<string, OpeningRepertoire>());
    const treeCache = useRef(new Map<string, Chess>());
    const [nowMs, setNowMs] = useState(() => Date.now());

    useEffect(() => {
        if (phase !== 'drill') {
            return;
        }
        const id = window.setInterval(() => setNowMs(Date.now()), 200);
        return () => window.clearInterval(id);
    }, [phase]);

    useEffect(() => {
        positionStartedAt.current = Date.now();
        positionFrozenAt.current = null;
        setBoardStatus({
            status: Status.WaitingForMove,
            revealed: false,
            effectivePause: true,
            comment: null,
        });
    }, [index]);

    // Freeze the position clock once solved when effective pause is on.
    useEffect(() => {
        const solved =
            boardStatus.status === Status.CorrectMove || boardStatus.status === Status.Complete;
        if (boardStatus.effectivePause && solved && positionFrozenAt.current === null) {
            positionFrozenAt.current = Date.now();
        }
        if (!boardStatus.effectivePause) {
            positionFrozenAt.current = null;
        }
    }, [boardStatus.status, boardStatus.effectivePause]);

    useEffect(() => {
        if (!user || setupRequest.isSent()) {
            return;
        }
        setupRequest.onStart();
        startedAt.current = Date.now();
        positionStartedAt.current = Date.now();
        positionFrozenAt.current = null;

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
                    const cachedTree = treeCache.current.get(key);
                    if (cached && cachedTree) {
                        return { repertoire: cached, chess: cachedTree };
                    }
                    const resp = await api.getOpening(owner, id);
                    const chess = parseOpeningTree(resp.data.repertoire.pgn);
                    pgnCache.current.set(key, resp.data.repertoire);
                    treeCache.current.set(key, chess);
                    return { repertoire: resp.data.repertoire, chess };
                };

                const items: DrillItem[] = [];

                for (const card of dueCards) {
                    const { repertoire: rep, chess } = await loadRep(
                        card.repertoireOwner,
                        card.repertoireId,
                    );
                    const bookSans = bookSansOnTree(chess, card.fen);
                    if (bookSans.length === 0) {
                        continue;
                    }
                    items.push({
                        repertoireOwner: card.repertoireOwner,
                        repertoireId: card.repertoireId,
                        repertoireName: card.repertoireName ?? rep.name,
                        color: card.color ?? rep.color,
                        fen: card.fen,
                        bookSans,
                        chess,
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
                        const { repertoire: rep, chess } = await loadRep(summary.owner, summary.id);
                        const nodes = collectOurNodes({
                            chess,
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
                                chess,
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
            const minutes = Math.max(1, minutesSpent);
            completeRequest.onStart();
            const logTime = async () => {
                if (requirementId) {
                    const requirement =
                        requirements.find((r) => r.id === requirementId) ??
                        (await api.getRequirement(requirementId)).data;
                    await api.updateUserProgress(
                        buildOpeningProgressUpdate({
                            cohort: user.dojoCohort,
                            requirement,
                            progress: user.progress?.[requirementId],
                            minutes,
                            countIncrement: Math.max(1, items.length),
                            notes: 'Openings drill',
                        }),
                    );
                    return;
                }

                const cardsByRepertoire = new Map<string, number>();
                for (const item of items) {
                    const key = `${item.repertoireOwner}/${item.repertoireId}`;
                    cardsByRepertoire.set(key, (cardsByRepertoire.get(key) ?? 0) + 1);
                }
                const credits = planDrillCredits({
                    username: user.username,
                    cohort: user.dojoCohort,
                    minutes,
                    cardsByRepertoire,
                    repertoires: pgnCache.current,
                    requirements,
                });
                for (const credit of credits) {
                    await api.updateUserProgress(
                        buildOpeningProgressUpdate({
                            cohort: user.dojoCohort,
                            requirement: credit.requirement,
                            progress: user.progress?.[credit.requirement.id],
                            minutes: credit.minutes,
                            countIncrement: credit.cards,
                            notes: `Openings drill: ${credit.repertoireName}`,
                        }),
                    );
                }
            };
            logTime()
                .then(() => {
                    trackEvent(EventType.OpeningDrillComplete, {
                        requirementId,
                        cards: items.length,
                        minutesSpent: minutes,
                    });
                    completeRequest.onSuccess();
                    setPhase('summary');
                })
                .catch((err) => completeRequest.onFailure(err));
        },
        [api, user, requirementId, requirements, completeRequest],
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
                xp: drillXpForGrade(grade),
            };
            const nextGraded = [...graded, item];
            setGraded(nextGraded);

            // Advance immediately so same-line reply handoffs can reuse the board
            // and start the position timer without waiting on the SRS write.
            if (index + 1 < cards.length) {
                setIndex((i) => i + 1);
            } else {
                finishSession(nextGraded);
            }

            reviewRequest.onStart();
            api.reviewSrs({ items: [item] })
                .then(() => reviewRequest.onSuccess())
                .catch((err) => reviewRequest.onFailure(err));
        },
        [api, current, graded, index, cards.length, reviewRequest, finishSession],
    );

    const onStatusChange = useCallback((info: DrillBoardStatusInfo) => {
        setBoardStatus(info);
    }, []);

    const pipResults: PipResult[] = useMemo(() => {
        return cards.map((_, i) => {
            const g = graded[i];
            if (!g) {
                return null;
            }
            return drillGradeIsCorrect(g) ? 'ok' : 'bad';
        });
    }, [cards, graded]);

    const sessionStats = useMemo(() => {
        const correct = graded.filter(drillGradeIsCorrect).length;
        const xp = graded.reduce((sum, g) => sum + g.xp, 0);
        const accuracy = graded.length === 0 ? null : Math.round((100 * correct) / graded.length);
        return { correct, xp, accuracy, total: graded.length };
    }, [graded]);

    const runMs = nowMs - startedAt.current;
    const positionMs = (positionFrozenAt.current ?? nowMs) - positionStartedAt.current;

    const statusCard = useMemo(() => {
        if (!current) {
            return { tone: 'neutral' as const, text: 'Loading…' };
        }
        if (boardStatus.status === Status.CorrectMove) {
            return {
                tone: 'good' as const,
                text: boardStatus.revealed
                    ? `Revealed: ${boardStatus.san ?? '—'}`
                    : `Correct: ${boardStatus.san ?? '—'}`,
            };
        }
        if (boardStatus.status === Status.IncorrectMove) {
            return { tone: 'bad' as const, text: 'Incorrect — try again or reveal' };
        }
        if (boardStatus.status === Status.Complete) {
            return { tone: 'good' as const, text: 'Position complete' };
        }
        return { tone: 'neutral' as const, text: sideToPlayLabel(current.fen) };
    }, [current, boardStatus]);

    if (!user) {
        return (
            <Box sx={{ p: 4, maxWidth: 480, mx: 'auto' }}>
                <Alert severity='info'>Sign in to drill openings.</Alert>
            </Box>
        );
    }

    if (setupRequest.isLoading() && !setupRequest.data) {
        return <LoadingPage />;
    }

    const showSummary =
        phase === 'summary' || (completeRequest.isSent() && !completeRequest.isFailure());

    return (
        <Box
            sx={{
                px: { xs: 1.5, md: 3 },
                py: { xs: 2, md: 3 },
                maxWidth: showSummary || cards.length === 0 ? 1200 : '100%',
                mx: 'auto',
                boxSizing: 'border-box',
            }}
        >
            <RequestSnackbar request={setupRequest} />
            <RequestSnackbar request={reviewRequest} />
            <RequestSnackbar request={completeRequest} showSuccess />

            {showSummary ? (
                <Stack spacing={2} sx={{ maxWidth: 560 }}>
                    <Alert severity='success'>
                        Session complete — progress and minutes credited
                        {requirementId ? ' to your training plan' : ''}.
                    </Alert>
                    <Typography variant='h5' sx={{ fontWeight: 700 }}>
                        Session summary
                    </Typography>
                    <Typography>
                        {sessionStats.total} positions · {sessionStats.correct} recalled ·{' '}
                        {sessionStats.xp} XP · {formatSessionMinutes(runMs)}
                    </Typography>
                    <Stack spacing={0.5}>
                        {graded.map((g, i) => (
                            <Typography key={`${g.fen}-${i}`} variant='body2'>
                                {i + 1}. {g.san ?? '(no move)'} — rating {g.rating}
                                {g.revealed ? ' (revealed)' : ''} · {g.attempts} attempt
                                {g.attempts === 1 ? '' : 's'} · +{g.xp} XP
                            </Typography>
                        ))}
                    </Stack>
                    <Button component={Link} href='/openings/drill' variant='contained'>
                        Drill again
                    </Button>
                </Stack>
            ) : cards.length === 0 ? (
                <Stack spacing={2} sx={{ maxWidth: 560 }}>
                    <Button
                        component={Link}
                        href='/openings'
                        size='small'
                        sx={{ alignSelf: 'start' }}
                    >
                        ← Openings
                    </Button>
                    <Alert severity='info'>
                        No drill positions yet. Add and save lines in an active repertoire, then
                        drill again.
                    </Alert>
                </Stack>
            ) : (
                <Box
                    ref={setLayoutEl}
                    sx={{
                        display: 'grid',
                        gap: { xs: 2, md: 1 },
                        gridTemplateColumns: {
                            xs: '1fr',
                            // Board column is fixed to the square size; leftover width
                            // goes to the right panel (and left comment at lg+).
                            md: `${boardSize}px minmax(${DRILL_MIN_RIGHT_PX}px, 1fr)`,
                            lg: `minmax(${DRILL_MIN_LEFT_PX}px, 1fr) ${boardSize}px minmax(${DRILL_MIN_RIGHT_PX}px, 1fr)`,
                        },
                        alignItems: 'start',
                    }}
                >
                    <Box
                        sx={{
                            display: { xs: 'none', lg: 'block' },
                            minWidth: 0,
                            pt: 0.5,
                        }}
                    >
                        {boardStatus.effectivePause &&
                            boardStatus.comment &&
                            (boardStatus.status === Status.CorrectMove ||
                                boardStatus.status === Status.Complete) && (
                                <Box
                                    sx={{
                                        px: 1.5,
                                        py: 1.25,
                                        borderRadius: 2,
                                        bgcolor: 'action.hover',
                                        whiteSpace: 'pre-wrap',
                                    }}
                                >
                                    <Typography
                                        variant='caption'
                                        color='text.secondary'
                                        sx={{ fontWeight: 600 }}
                                    >
                                        Comment
                                    </Typography>
                                    <Typography variant='body2'>{boardStatus.comment}</Typography>
                                </Box>
                            )}
                    </Box>

                    <Box sx={{ minWidth: 0, width: boardSize, maxWidth: 1 }}>
                        {current && (
                            <DrillCardBoard
                                // Stable key: same-line opponent replies reuse this instance
                                // (no remount flash). Unrelated jumps re-set fen in-place.
                                fen={current.fen}
                                orientation={current.color === 'black' ? 'black' : 'white'}
                                bookSans={current.bookSans}
                                onGraded={onGraded}
                                pauseMode={pauseMode}
                                repertoireChess={current.chess}
                                nextFen={cards[index + 1]?.fen}
                                boardSize={boardSize}
                                onStatusChange={onStatusChange}
                            />
                        )}
                    </Box>

                    <Stack spacing={1.5} sx={{ minWidth: 0, width: 1, maxWidth: 1 }}>
                        <Typography
                            component={Link}
                            href='/openings'
                            variant='body2'
                            color='primary'
                            sx={{ textDecoration: 'none', fontWeight: 500, width: 'fit-content' }}
                        >
                            ← Openings
                        </Typography>

                        <Box>
                            <Typography variant='h5' sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                                Openings drill
                            </Typography>
                            <Typography variant='body2' color='text.secondary' sx={{ mt: 0.5 }}>
                                Positions {Math.min(index + 1, cards.length)}–{cards.length}
                                {current ? ` · ${current.repertoireName}` : ''}
                                {requirementId ? ' · linked to training plan' : ''}
                            </Typography>
                        </Box>

                        <Box
                            sx={{
                                display: 'grid',
                                gridTemplateColumns: `repeat(${Math.min(10, Math.max(cards.length, 1))}, 1fr)`,
                                gap: 0.75,
                            }}
                        >
                            {cards.map((_, i) => {
                                const result = pipResults[i];
                                const isCurrent = i === index;
                                return (
                                    <Box
                                        key={i}
                                        sx={{
                                            height: 30,
                                            borderRadius: 1,
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            fontSize: 12,
                                            fontWeight: 600,
                                            bgcolor:
                                                result === 'ok'
                                                    ? 'success.main'
                                                    : result === 'bad'
                                                      ? 'error.main'
                                                      : 'action.hover',
                                            color:
                                                result === 'ok' || result === 'bad'
                                                    ? 'common.white'
                                                    : 'text.secondary',
                                            boxShadow: isCurrent
                                                ? (theme) =>
                                                      `inset 0 0 0 2px ${theme.palette.primary.main}`
                                                : undefined,
                                        }}
                                    >
                                        {i + 1}
                                    </Box>
                                );
                            })}
                        </Box>

                        <Typography
                            variant='body2'
                            color='text.secondary'
                            sx={{ textAlign: 'right' }}
                        >
                            Accuracy{' '}
                            {sessionStats.accuracy === null ? '–' : `${sessionStats.accuracy}%`}
                        </Typography>

                        <Box
                            sx={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                px: 1.5,
                                py: 1.25,
                                borderRadius: 2,
                                bgcolor: 'action.hover',
                                fontVariantNumeric: 'tabular-nums',
                            }}
                        >
                            <Typography variant='body2' color='text.secondary'>
                                Run{' '}
                                <Box
                                    component='span'
                                    sx={{ color: 'text.primary', fontWeight: 700 }}
                                >
                                    {formatRunClock(runMs)}
                                </Box>
                            </Typography>
                            <Typography variant='body2' color='text.secondary'>
                                Position{' '}
                                <Box
                                    component='span'
                                    sx={{ color: 'text.primary', fontWeight: 700 }}
                                >
                                    {formatPositionClock(positionMs)}
                                </Box>
                            </Typography>
                        </Box>

                        <Box
                            sx={{
                                px: 2,
                                py: 1.75,
                                borderRadius: 2,
                                bgcolor: (theme) =>
                                    statusCard.tone === 'good'
                                        ? theme.palette.mode === 'dark'
                                            ? 'rgba(46, 125, 50, 0.25)'
                                            : 'rgba(46, 125, 50, 0.12)'
                                        : statusCard.tone === 'bad'
                                          ? theme.palette.mode === 'dark'
                                              ? 'rgba(211, 47, 47, 0.25)'
                                              : 'rgba(211, 47, 47, 0.12)'
                                          : theme.palette.background.paper,
                                border: 1,
                                borderColor:
                                    statusCard.tone === 'good'
                                        ? 'success.main'
                                        : statusCard.tone === 'bad'
                                          ? 'error.main'
                                          : 'divider',
                                color:
                                    statusCard.tone === 'good'
                                        ? 'success.light'
                                        : statusCard.tone === 'bad'
                                          ? 'error.light'
                                          : 'text.primary',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'stretch',
                                gap: 1,
                                minHeight: 52,
                            }}
                        >
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                                {statusCard.tone === 'neutral' && (
                                    <Box
                                        sx={{
                                            width: 14,
                                            height: 14,
                                            borderRadius: '50%',
                                            border: 2,
                                            borderColor: 'text.secondary',
                                            flexShrink: 0,
                                        }}
                                    />
                                )}
                                <Typography color='inherit' sx={{ fontWeight: 600 }}>
                                    {statusCard.text}
                                </Typography>
                            </Box>
                            {boardStatus.effectivePause &&
                                boardStatus.comment &&
                                (boardStatus.status === Status.CorrectMove ||
                                    boardStatus.status === Status.Complete) && (
                                    <Typography
                                        variant='body2'
                                        color='inherit'
                                        sx={{
                                            display: { xs: 'block', lg: 'none' },
                                            whiteSpace: 'pre-wrap',
                                            opacity: 0.95,
                                        }}
                                    >
                                        {boardStatus.comment}
                                    </Typography>
                                )}
                        </Box>

                        <Box
                            sx={{
                                p: 2,
                                borderRadius: 2,
                                bgcolor: 'action.hover',
                            }}
                        >
                            <Box
                                sx={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    mb: 1,
                                }}
                            >
                                <Typography
                                    variant='caption'
                                    sx={{
                                        textTransform: 'uppercase',
                                        letterSpacing: 0.6,
                                        color: 'text.secondary',
                                        fontWeight: 600,
                                    }}
                                >
                                    This session
                                </Typography>
                                <Typography
                                    component={Link}
                                    href='/openings'
                                    variant='body2'
                                    color='primary'
                                    sx={{ textDecoration: 'none', fontWeight: 500 }}
                                >
                                    History →
                                </Typography>
                            </Box>
                            <Box
                                sx={{
                                    display: 'grid',
                                    gridTemplateColumns: 'repeat(4, 1fr)',
                                    gap: 1,
                                    textAlign: 'center',
                                }}
                            >
                                <Box>
                                    <Typography
                                        sx={{ fontWeight: 700, fontSize: 20, lineHeight: 1.2 }}
                                    >
                                        {sessionStats.total}
                                    </Typography>
                                    <Typography variant='caption' color='text.secondary'>
                                        positions
                                    </Typography>
                                </Box>
                                <Box>
                                    <Typography
                                        sx={{ fontWeight: 700, fontSize: 20, lineHeight: 1.2 }}
                                    >
                                        {sessionStats.accuracy === null
                                            ? '–'
                                            : `${sessionStats.accuracy}%`}
                                    </Typography>
                                    <Typography variant='caption' color='text.secondary'>
                                        accuracy
                                    </Typography>
                                </Box>
                                <Box>
                                    <Typography
                                        sx={{ fontWeight: 700, fontSize: 20, lineHeight: 1.2 }}
                                    >
                                        {formatSessionMinutes(runMs)}
                                    </Typography>
                                    <Typography variant='caption' color='text.secondary'>
                                        time
                                    </Typography>
                                </Box>
                                <Box>
                                    <Typography
                                        sx={{ fontWeight: 700, fontSize: 20, lineHeight: 1.2 }}
                                    >
                                        +{sessionStats.xp}
                                    </Typography>
                                    <Typography variant='caption' color='text.secondary'>
                                        XP
                                    </Typography>
                                </Box>
                            </Box>
                        </Box>

                        <DrillSettings pauseMode={pauseMode} onPauseModeChange={setPauseMode} />
                    </Stack>
                </Box>
            )}
        </Box>
    );
}
