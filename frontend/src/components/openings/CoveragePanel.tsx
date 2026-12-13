'use client';

import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { useReconcile } from '@/board/Board';
import { ResultGraph } from '@/board/pgn/explorer/Database';
import { useChess } from '@/board/pgn/PgnBoard';
import {
    COVERAGE_MIN_GAMES,
    COVERAGE_X_PERCENT,
    ignoredGapKey,
    OpeningRepertoire,
} from '@/database/openings';
import {
    detectGapsAtPosition,
    type CoverageExplorerMove,
    type CoverageGap,
} from '@jackstenglein/chess-dojo-common/src/openings/coverage';
import { bookSansAtFen } from '@jackstenglein/chess-dojo-common/src/openings/pgnStats';
import { EventType, type Event } from '@jackstenglein/chess';
import {
    Button,
    Stack,
    Tab,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableRow,
    Tabs,
    Typography,
} from '@mui/material';
import { useCallback, useEffect, useMemo, useState } from 'react';

interface CoveragePanelProps {
    repertoire: OpeningRepertoire;
    onUpdated: (repertoire: OpeningRepertoire) => void;
    /** Lichess explorer moves for a FEN (cohort rating brackets; cached by caller). */
    fetchExplorerMoves: (fen: string) => Promise<CoverageExplorerMove[]>;
}

/**
 * Coverage gaps for the **current board position** (underboard tab).
 * Click a row to add the move (autosave path); hover draws an explorer-style arrow.
 */
export default function CoveragePanel({
    repertoire,
    onUpdated,
    fetchExplorerMoves,
}: CoveragePanelProps) {
    const api = useApi();
    const { chess, board } = useChess();
    const reconcile = useReconcile();
    const request = useRequest();
    const [tab, setTab] = useState<'gaps' | 'dismissed'>('gaps');
    const [fen, setFen] = useState(() => chess?.fen() ?? '');
    const [gaps, setGaps] = useState<CoverageGap[]>([]);
    const [loadingGaps, setLoadingGaps] = useState(false);
    const [positionGames, setPositionGames] = useState<number | undefined>();

    const dismissed = useMemo(() => repertoire.ignoredGaps ?? [], [repertoire.ignoredGaps]);
    const ourSide = repertoire.color === 'white' ? 'w' : 'b';
    const sideToMove = fen.split(' ')[1];
    const isOpponentToMove = Boolean(fen) && sideToMove !== ourSide;

    useEffect(() => {
        if (!chess) {
            return;
        }
        const observer = {
            types: [EventType.Initialized, EventType.LegalMove, EventType.DeleteMove],
            handler: (_event: Event) => {
                setFen(chess.fen());
            },
        };
        setFen(chess.fen());
        chess.addObserver(observer);
        return () => chess.removeObserver(observer);
    }, [chess]);

    const clearHoverArrow = useCallback(() => {
        reconcile();
    }, [reconcile]);

    useEffect(() => {
        // Clear any hover arrow when the position changes.
        clearHoverArrow();
    }, [fen, clearHoverArrow]);

    const refreshGaps = useCallback(async () => {
        if (!fen.trim() || !repertoire.pgn.trim() || !isOpponentToMove) {
            setGaps([]);
            setPositionGames(undefined);
            return;
        }
        setLoadingGaps(true);
        try {
            const moves = await fetchExplorerMoves(fen);
            const total = moves.reduce((sum, m) => sum + m.white + m.black + m.draws, 0);
            setPositionGames(total);
            const bookSans = bookSansAtFen(repertoire.pgn, fen);
            const plyToken = fen.split(' ')[5];
            const fullMove = Number(plyToken) || 1;
            const ply = Math.max(0, (fullMove - 1) * 2 + (sideToMove === 'b' ? 1 : 0));
            setGaps(
                detectGapsAtPosition({
                    fen,
                    ply,
                    bookSans,
                    explorerMoves: moves,
                    ignoredGaps: dismissed,
                    xPercent: repertoire.coverage?.xPercent ?? COVERAGE_X_PERCENT,
                    minGames: COVERAGE_MIN_GAMES,
                    positionGames: total,
                }),
            );
        } catch {
            setGaps([]);
            setPositionGames(undefined);
        } finally {
            setLoadingGaps(false);
        }
    }, [
        fen,
        repertoire.pgn,
        repertoire.coverage?.xPercent,
        fetchExplorerMoves,
        dismissed,
        isOpponentToMove,
        sideToMove,
    ]);

    useEffect(() => {
        void refreshGaps();
    }, [refreshGaps]);

    const dismiss = (gap: CoverageGap) => {
        request.onStart();
        api.updateIgnoredGaps(repertoire.owner, repertoire.id, { add: [gap.key] })
            .then((resp) => {
                onUpdated(resp.data.repertoire);
                request.onSuccess();
            })
            .catch((err) => request.onFailure(err));
    };

    const restore = (key: string) => {
        request.onStart();
        api.updateIgnoredGaps(repertoire.owner, repertoire.id, { remove: [key] })
            .then((resp) => {
                onUpdated(resp.data.repertoire);
                request.onSuccess();
            })
            .catch((err) => request.onFailure(err));
    };

    /** Same path as the analysis explorer move table: chess.move + reconcile → autosave. */
    const onClickGap = (gap: CoverageGap) => {
        if (!chess) {
            return;
        }
        clearHoverArrow();
        const played = chess.move(gap.san);
        if (played) {
            reconcile();
        }
    };

    const onHoverGap = (gap: CoverageGap) => {
        if (!chess || !board) {
            return;
        }
        const legal = chess.moves();
        const match = legal.find((m) => m.san === gap.san);
        if (!match) {
            return;
        }
        board.set({
            drawable: {
                autoShapes: [{ orig: match.from, dest: match.to, brush: 'paleGreen' }],
            },
        });
    };

    return (
        <Stack spacing={1.5} sx={{ p: 1.5, height: 1, overflow: 'auto' }}>
            <RequestSnackbar request={request} />
            <Typography variant='subtitle1'>Coverage</Typography>
            <Typography variant='body2' color='text.secondary'>
                Lichess @ your level · ≥{COVERAGE_X_PERCENT}% · ≥{COVERAGE_MIN_GAMES} games
                {positionGames !== undefined
                    ? ` · ${positionGames.toLocaleString()} games here`
                    : ''}
            </Typography>
            <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ minHeight: 36 }}>
                <Tab value='gaps' label={`Gaps (${gaps.length})`} />
                <Tab value='dismissed' label={`Dismissed (${dismissed.length})`} />
            </Tabs>

            {tab === 'gaps' && (
                <Stack spacing={1}>
                    {!isOpponentToMove && (
                        <Typography variant='body2' color='text.secondary'>
                            Step to a position where your opponent is to move to see coverage gaps.
                        </Typography>
                    )}
                    {isOpponentToMove && loadingGaps && (
                        <Typography variant='body2'>Loading gaps…</Typography>
                    )}
                    {isOpponentToMove && !loadingGaps && gaps.length === 0 && (
                        <Typography color='text.secondary'>No coverage gaps here.</Typography>
                    )}
                    {isOpponentToMove && gaps.length > 0 && (
                        <Table size='small'>
                            <TableHead>
                                <TableRow>
                                    <TableCell>Opponent&apos;s move</TableCell>
                                    <TableCell align='right'>% of games</TableCell>
                                    <TableCell>Results</TableCell>
                                    <TableCell align='right' />
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {gaps.map((gap) => (
                                    <TableRow
                                        key={gap.key}
                                        hover
                                        onClick={() => onClickGap(gap)}
                                        onMouseEnter={() => onHoverGap(gap)}
                                        onMouseLeave={clearHoverArrow}
                                        sx={{ cursor: 'pointer' }}
                                    >
                                        <TableCell>{gap.san}</TableCell>
                                        <TableCell align='right'>
                                            {gap.percent.toFixed(1)}%
                                        </TableCell>
                                        <TableCell sx={{ minWidth: 120 }}>
                                            <ResultGraph
                                                totalGames={gap.games}
                                                resultCount={{
                                                    white: gap.white,
                                                    draws: gap.draws,
                                                    black: gap.black,
                                                    analysis: 0,
                                                }}
                                            />
                                        </TableCell>
                                        <TableCell align='right'>
                                            <Button
                                                size='small'
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    dismiss(gap);
                                                }}
                                            >
                                                Dismiss
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </Stack>
            )}

            {tab === 'dismissed' && (
                <Stack spacing={1}>
                    {dismissed.length === 0 ? (
                        <Typography color='text.secondary'>No dismissed gaps.</Typography>
                    ) : (
                        dismissed.map((key) => {
                            const [, san] = key.split('|');
                            return (
                                <Stack
                                    key={key}
                                    direction='row'
                                    sx={{ justifyContent: 'space-between', alignItems: 'center' }}
                                >
                                    <Typography variant='body2'>{san || key}</Typography>
                                    <Button size='small' onClick={() => restore(key)}>
                                        Restore
                                    </Button>
                                </Stack>
                            );
                        })
                    )}
                </Stack>
            )}
        </Stack>
    );
}

/** Helper for callers that already have fen+san. */
export function gapKey(fen: string, san: string) {
    return ignoredGapKey(fen, san);
}
