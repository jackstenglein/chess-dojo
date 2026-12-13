'use client';

import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { useAuth } from '@/auth/Auth';
import { useReconcile } from '@/board/Board';
import { ResultGraph } from '@/board/pgn/explorer/Database';
import { useChess } from '@/board/pgn/PgnBoard';
import {
    COVERAGE_MIN_GAMES,
    COVERAGE_X_PERCENT,
    coverageMaxPlyForCohort,
    ignoredGapKey,
    OpeningRepertoire,
} from '@/database/openings';
import {
    annotateOpponentNodesWithPathReach,
    collectOpponentNodesForCohort,
    detectGapsAtPosition,
    type CoverageExplorerMove,
    type CoverageGap,
} from '@jackstenglein/chess-dojo-common/src/openings/coverage';
import {
    pickBiggestGapPosition,
    pickFirstGapPosition,
    pickNextGapInLine,
    type CoveragePosition,
} from '@jackstenglein/chess-dojo-common/src/openings/coverageNavigate';
import {
    normalizeOpeningFen,
    siblingMoves,
} from '@jackstenglein/chess-dojo-common/src/openings/pgnStats';
import { Chess, EventType, Move, type Event } from '@jackstenglein/chess';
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
    Tooltip,
    Typography,
} from '@mui/material';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

interface CoveragePanelProps {
    repertoire: OpeningRepertoire;
    onUpdated: (repertoire: OpeningRepertoire) => void;
    /** Lichess explorer moves for a FEN (cohort rating brackets; cached by caller). */
    fetchExplorerMoves: (fen: string) => Promise<CoverageExplorerMove[]>;
}

type NodeScan = {
    fen: string;
    ply: number;
    order: number;
    bookSans: string[];
    explorerMoves: CoverageExplorerMove[];
    positionGames: number;
};

/**
 * Seeks the live board chess to the repertoire position with the given normalized FEN.
 * Opponent-node FENs are positions after a move (or the setup fen).
 */
export function seekToCoverageFen(chess: Chess, targetFen: string): boolean {
    const target = normalizeOpeningFen(targetFen);
    if (normalizeOpeningFen(chess.setUpFen()) === target) {
        chess.seek(null);
        return true;
    }

    const find = (parent: Move | null): Move | null => {
        for (const move of siblingMoves(chess, parent)) {
            if (normalizeOpeningFen(move.fen) === target) {
                return move;
            }
            const deeper = find(move);
            if (deeper) {
                return deeper;
            }
        }
        return null;
    };

    const hit = find(null);
    if (!hit) {
        return false;
    }
    chess.seek(hit);
    return true;
}

/**
 * Opponent-to-move FENs along the mainline continuation after the current move
 * (excludes the current position).
 */
export function mainlineOpponentFensAfterCurrent(
    chess: Chess,
    ourSide: 'w' | 'b',
): string[] {
    const fens: string[] = [];
    let cursor: Move | null =
        chess.currentMove() === null ? chess.firstMove() : (chess.currentMove()?.next ?? null);
    while (cursor) {
        const fen = normalizeOpeningFen(cursor.fen);
        if (fen.split(' ')[1] !== ourSide) {
            fens.push(fen);
        }
        cursor = cursor.next;
    }
    return fens;
}

/**
 * Coverage gaps for the **current board position** (underboard tab), plus repertoire-wide
 * gap navigation that reuses a cached full-tree scan.
 */
export default function CoveragePanel({
    repertoire,
    onUpdated,
    fetchExplorerMoves,
}: CoveragePanelProps) {
    const api = useApi();
    const { user } = useAuth();
    const { chess, board } = useChess();
    const reconcile = useReconcile();
    const request = useRequest();
    const [tab, setTab] = useState<'gaps' | 'dismissed'>('gaps');
    const [fen, setFen] = useState(() => chess?.fen() ?? '');
    const [scan, setScan] = useState<NodeScan[]>([]);
    const [scanning, setScanning] = useState(false);
    const scanKeyRef = useRef('');

    const dismissed = useMemo(() => repertoire.ignoredGaps ?? [], [repertoire.ignoredGaps]);
    const ourSide = repertoire.color === 'white' ? 'w' : 'b';
    const sideToMove = fen.split(' ')[1];
    const isOpponentToMove = Boolean(fen) && sideToMove !== ourSide;
    const maxPly = repertoire.coverage?.maxPly ?? coverageMaxPlyForCohort(user?.dojoCohort);
    const xPercent = repertoire.coverage?.xPercent ?? COVERAGE_X_PERCENT;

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
        clearHoverArrow();
    }, [fen, clearHoverArrow]);

    // Full-repertoire scan (explorer fetches are cached by fetchExplorerMoves).
    useEffect(() => {
        const key = `${repertoire.owner}/${repertoire.id}|${repertoire.pgn}|${maxPly}|${xPercent}`;
        if (!repertoire.pgn.trim()) {
            scanKeyRef.current = key;
            setScan([]);
            setScanning(false);
            return;
        }
        if (scanKeyRef.current === key && scan.length > 0) {
            return;
        }
        let cancelled = false;
        scanKeyRef.current = key;
        setScan([]);
        setScanning(true);

        void (async () => {
            try {
                const nodes = collectOpponentNodesForCohort({
                    pgn: repertoire.pgn,
                    color: repertoire.color,
                    cohort: user?.dojoCohort,
                    maxPlyOverride: maxPly,
                });
                const next: NodeScan[] = [];
                for (let i = 0; i < nodes.length; i++) {
                    const node = nodes[i];
                    const explorerMoves = await fetchExplorerMoves(node.fen);
                    if (cancelled) {
                        return;
                    }
                    const positionGames = explorerMoves.reduce(
                        (sum, m) => sum + m.white + m.black + m.draws,
                        0,
                    );
                    next.push({
                        fen: node.fen,
                        ply: node.ply,
                        order: i,
                        bookSans: node.bookSans,
                        explorerMoves,
                        positionGames,
                    });
                }
                if (!cancelled) {
                    setScan(next);
                }
            } catch {
                if (!cancelled) {
                    setScan([]);
                }
            } finally {
                if (!cancelled) {
                    setScanning(false);
                }
            }
        })();

        return () => {
            cancelled = true;
        };
        // Intentionally omit `scan` — key + empty check gates refetch.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        repertoire.owner,
        repertoire.id,
        repertoire.pgn,
        repertoire.color,
        maxPly,
        xPercent,
        fetchExplorerMoves,
        user?.dojoCohort,
    ]);

    const positions: CoveragePosition[] = useMemo(() => {
        if (scan.length === 0 || !repertoire.pgn.trim()) {
            return [];
        }
        const explorerByFen = new Map(
            scan.map((node) => [node.fen, node.explorerMoves] as const),
        );
        const annotated = annotateOpponentNodesWithPathReach({
            pgn: repertoire.pgn,
            color: repertoire.color,
            maxPly,
            explorerByFen,
        });
        const scanByFen = new Map(scan.map((node) => [node.fen, node]));
        return annotated.map((node, order) => {
            const scanned = scanByFen.get(node.fen);
            const gaps = detectGapsAtPosition({
                fen: node.fen,
                ply: node.ply,
                bookSans: node.bookSans,
                explorerMoves: scanned?.explorerMoves ?? [],
                ignoredGaps: dismissed,
                xPercent,
                minGames: COVERAGE_MIN_GAMES,
                positionGames: scanned?.positionGames,
                pathReach: node.pathReach,
            });
            return {
                fen: node.fen,
                ply: node.ply,
                order,
                gaps,
            };
        });
    }, [scan, dismissed, xPercent, repertoire.pgn, repertoire.color, maxPly]);

    const normalizedFen = fen.trim() ? normalizeOpeningFen(fen) : '';
    const current = positions.find((p) => p.fen === normalizedFen);
    const gaps = isOpponentToMove ? (current?.gaps ?? []) : [];
    const positionGames = isOpponentToMove
        ? scan.find((n) => n.fen === normalizedFen)?.positionGames
        : undefined;

    const biggest = useMemo(() => pickBiggestGapPosition(positions), [positions]);
    const first = useMemo(() => pickFirstGapPosition(positions), [positions]);
    const nextInLine = useMemo(() => {
        if (!chess) {
            return undefined;
        }
        const line = mainlineOpponentFensAfterCurrent(chess, ourSide);
        return pickNextGapInLine(positions, line);
    }, [chess, ourSide, positions, fen]);

    const goTo = (target: CoveragePosition | undefined) => {
        if (!chess || !target) {
            return;
        }
        clearHoverArrow();
        if (seekToCoverageFen(chess, target.fen)) {
            reconcile();
        }
    };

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
                Lichess @ your level · cumulative ≥{COVERAGE_X_PERCENT}% from start · ≥
                {COVERAGE_MIN_GAMES} games/position · max ply {maxPly}
                {positionGames !== undefined
                    ? ` · ${positionGames.toLocaleString()} games here`
                    : ''}
                {scanning ? ' · scanning repertoire…' : ''}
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
                    {isOpponentToMove && scanning && !current && (
                        <Typography variant='body2'>Loading gaps…</Typography>
                    )}
                    {isOpponentToMove && !scanning && gaps.length === 0 && (
                        <Typography color='text.secondary'>No coverage gaps here.</Typography>
                    )}
                    {isOpponentToMove && gaps.length > 0 && (
                        <Table size='small'>
                            <TableHead>
                                <TableRow>
                                    <TableCell>Opponent&apos;s move</TableCell>
                                    <TableCell align='right'>
                                        <Tooltip title='Share of all games from the starting position (path probability × local share)'>
                                            <span>Cumulative %</span>
                                        </Tooltip>
                                    </TableCell>
                                    <TableCell align='right'>
                                        <Tooltip title='Share of games within this position only'>
                                            <span>Here %</span>
                                        </Tooltip>
                                    </TableCell>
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
                                        <TableCell align='right'>
                                            {gap.localPercent.toFixed(1)}%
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

                    <Stack spacing={1} sx={{ pt: 1 }}>
                        <NavButton
                            label='Go to biggest gap in repertoire'
                            disabledReason={
                                scanning
                                    ? 'Scanning repertoire…'
                                    : !biggest
                                      ? 'No undismissed gaps in this repertoire'
                                      : undefined
                            }
                            onClick={() => goTo(biggest)}
                        />
                        <NavButton
                            label='Go to next gap in this line'
                            disabledReason={
                                scanning
                                    ? 'Scanning repertoire…'
                                    : !nextInLine
                                      ? 'No further gap in this line'
                                      : undefined
                            }
                            onClick={() => goTo(nextInLine)}
                        />
                        <NavButton
                            label='Go to first gap in repertoire'
                            disabledReason={
                                scanning
                                    ? 'Scanning repertoire…'
                                    : !first
                                      ? 'No undismissed gaps in this repertoire'
                                      : undefined
                            }
                            onClick={() => goTo(first)}
                        />
                    </Stack>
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

function NavButton({
    label,
    disabledReason,
    onClick,
}: {
    label: string;
    disabledReason?: string;
    onClick: () => void;
}) {
    const button = (
        <Button
            size='small'
            variant='outlined'
            disabled={Boolean(disabledReason)}
            onClick={onClick}
            fullWidth
            sx={{ justifyContent: 'flex-start' }}
        >
            {label}
        </Button>
    );
    if (!disabledReason) {
        return button;
    }
    return (
        <Tooltip title={disabledReason}>
            <span>{button}</span>
        </Tooltip>
    );
}

/** Helper for callers that already have fen+san. */
export function gapKey(fen: string, san: string) {
    return ignoredGapKey(fen, san);
}
