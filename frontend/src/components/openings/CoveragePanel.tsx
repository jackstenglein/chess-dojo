'use client';

import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { useAuth } from '@/auth/Auth';
import { useReconcile } from '@/board/Board';
import { ResultGraph } from '@/board/pgn/explorer/Database';
import { useChess } from '@/board/pgn/PgnBoard';
import { Link } from '@/components/navigation/Link';
import useGame from '@/context/useGame';
import {
    COVERAGE_MIN_GAMES,
    COVERAGE_X_PERCENT,
    coverageMaxPlyForCohort,
    ignoredGapKey,
    OpeningCallerRole,
    OpeningRepertoire,
} from '@/database/openings';
import { restorePgn } from '@/board/pgn/restorePgn';
import {
    annotateOpponentNodesWithPathReach,
    collectOpponentNodesForCohort,
    computeRepertoireCoverageCompletion,
    detectGapsAtPosition,
    listCoverageMovesAtPosition,
    type CoverageExplorerMove,
    type CoverageGap,
    type CoverageMoveRow,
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
    Alert,
    Button,
    LinearProgress,
    Stack,
    Tab,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableRow,
    Tabs,
    TextField,
    Tooltip,
    Typography,
} from '@mui/material';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import FromCourseDialog from './FromCourseDialog';

interface CoveragePanelProps {
    repertoire: OpeningRepertoire;
    onUpdated: (repertoire: OpeningRepertoire) => void;
    /** Called after from-course merge so the parent can refresh move-budget totals. */
    onBudgetUpdated?: (data: { colorMoveCount: number; colorCap: number | null }) => void;
    /** Lichess explorer moves for a FEN (cohort rating brackets; cached by caller). */
    fetchExplorerMoves: (fen: string) => Promise<CoverageExplorerMove[]>;
    /** Color-budget totals shown in the repertoire header. */
    colorMoveCount: number;
    colorCap: number | null;
    accessRole?: OpeningCallerRole;
    isOwner: boolean;
    /** Highlight Cover when deep-linked with ?mode=cover. */
    coverActive?: boolean;
    onShare: () => void;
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
 * Repertoire underboard tab: actions + coverage gaps for the current position,
 * plus repertoire-wide gap navigation that reuses a cached full-tree scan.
 */
export default function CoveragePanel({
    repertoire,
    onUpdated,
    onBudgetUpdated,
    fetchExplorerMoves,
    colorMoveCount,
    colorCap,
    accessRole,
    isOwner,
    coverActive,
    onShare,
}: CoveragePanelProps) {
    const api = useApi();
    const { user } = useAuth();
    const { chess, board } = useChess();
    const { isOwner: canEdit } = useGame();
    const reconcile = useReconcile();
    const request = useRequest();
    const [tab, setTab] = useState<'gaps' | 'dismissed'>('gaps');
    const [fen, setFen] = useState(() => chess?.fen() ?? '');
    const [scan, setScan] = useState<NodeScan[]>([]);
    const [scanning, setScanning] = useState(false);
    const [fromCourseOpen, setFromCourseOpen] = useState(false);
    const scanKeyRef = useRef('');

    const dismissed = useMemo(() => repertoire.ignoredGaps ?? [], [repertoire.ignoredGaps]);
    const ourSide = repertoire.color === 'white' ? 'w' : 'b';
    const sideToMove = fen.split(' ')[1];
    const isOpponentToMove = Boolean(fen) && sideToMove !== ourSide;
    const maxPly = repertoire.coverage?.maxPly ?? coverageMaxPlyForCohort(user?.dojoCohort);
    const xPercent = repertoire.coverage?.xPercent ?? COVERAGE_X_PERCENT;
    const [thresholdDraft, setThresholdDraft] = useState(String(xPercent));

    useEffect(() => {
        setThresholdDraft(String(xPercent));
    }, [xPercent]);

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

    const treeMaps = useMemo(() => {
        if (scan.length === 0 || !repertoire.pgn.trim()) {
            return null;
        }
        const explorerByFen = new Map(
            scan.map((node) => [node.fen, node.explorerMoves] as const),
        );
        const positionGamesByFen = new Map(
            scan.map((node) => [node.fen, node.positionGames] as const),
        );
        const annotated = annotateOpponentNodesWithPathReach({
            pgn: repertoire.pgn,
            color: repertoire.color,
            maxPly,
            explorerByFen,
        });
        const pathReachByFen = new Map(annotated.map((n) => [n.fen, n.pathReach] as const));
        const bookSansByFen = new Map(annotated.map((n) => [n.fen, n.bookSans] as const));
        const scanByFen = new Map(scan.map((node) => [node.fen, node]));
        return {
            explorerByFen,
            positionGamesByFen,
            pathReachByFen,
            bookSansByFen,
            annotated,
            scanByFen,
        };
    }, [scan, repertoire.pgn, repertoire.color, maxPly]);

    const positions: CoveragePosition[] = useMemo(() => {
        if (!treeMaps) {
            return [];
        }
        return treeMaps.annotated.map((node, order) => {
            const scanned = treeMaps.scanByFen.get(node.fen);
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
    }, [treeMaps, dismissed, xPercent]);

    // Persist overall completion after a successful repertoire scan (for /openings list).
    const summarySaveKeyRef = useRef('');
    useEffect(() => {
        if (!canEdit || !treeMaps || scanning) {
            return;
        }
        const overall = computeRepertoireCoverageCompletion({
            nodes: treeMaps.annotated,
            explorerByFen: treeMaps.explorerByFen,
            positionGamesByFen: treeMaps.positionGamesByFen,
            ignoredGaps: dismissed,
            xPercent,
            minGames: COVERAGE_MIN_GAMES,
        });
        const completionPercent = Math.round(overall.completion * 1000) / 10;
        const existing = repertoire.coverageSummary;
        if (
            existing &&
            existing.moveCount === repertoire.moveCount &&
            existing.xPercent === xPercent &&
            Math.abs(existing.completionPercent - completionPercent) < 0.15
        ) {
            return;
        }
        const key = `${repertoire.owner}/${repertoire.id}|${repertoire.moveCount}|${xPercent}|${completionPercent}`;
        if (summarySaveKeyRef.current === key) {
            return;
        }
        summarySaveKeyRef.current = key;
        void api
            .updateOpening(repertoire.owner, repertoire.id, {
                coverageSummary: {
                    completionPercent,
                    xPercent,
                    moveCount: repertoire.moveCount,
                    computedAt: new Date().toISOString(),
                },
            })
            .then((resp) => onUpdated(resp.data.repertoire))
            .catch(() => {
                // Allow a retry on the next effect pass.
                summarySaveKeyRef.current = '';
            });
    }, [
        api,
        canEdit,
        treeMaps,
        scanning,
        dismissed,
        xPercent,
        repertoire.owner,
        repertoire.id,
        repertoire.moveCount,
        repertoire.coverageSummary,
        onUpdated,
    ]);

    const normalizedFen = fen.trim() ? normalizeOpeningFen(fen) : '';
    const current = positions.find((p) => p.fen === normalizedFen);
    const gaps = isOpponentToMove ? (current?.gaps ?? []) : [];

    const coverageRows: CoverageMoveRow[] = useMemo(() => {
        if (!isOpponentToMove || !treeMaps || !normalizedFen) {
            return [];
        }
        const node = treeMaps.annotated.find((n) => n.fen === normalizedFen);
        const scanned = treeMaps.scanByFen.get(normalizedFen);
        if (!node || !scanned) {
            return [];
        }
        return listCoverageMovesAtPosition({
            fen: node.fen,
            ply: node.ply,
            bookSans: node.bookSans,
            explorerMoves: scanned.explorerMoves,
            ignoredGaps: dismissed,
            xPercent,
            minGames: COVERAGE_MIN_GAMES,
            positionGames: scanned.positionGames,
            pathReach: node.pathReach,
            subtree: {
                pgn: repertoire.pgn,
                color: repertoire.color,
                maxPly,
                explorerByFen: treeMaps.explorerByFen,
                positionGamesByFen: treeMaps.positionGamesByFen,
                pathReachByFen: treeMaps.pathReachByFen,
                bookSansByFen: treeMaps.bookSansByFen,
            },
        });
    }, [
        isOpponentToMove,
        treeMaps,
        normalizedFen,
        dismissed,
        xPercent,
        repertoire.pgn,
        repertoire.color,
        maxPly,
    ]);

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

    const saveThreshold = () => {
        const parsed = Number(thresholdDraft);
        if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
            setThresholdDraft(String(xPercent));
            return;
        }
        // Avoid float noise; store one decimal place max.
        const next = Math.round(parsed * 10) / 10;
        if (next === xPercent) {
            setThresholdDraft(String(xPercent));
            return;
        }
        request.onStart();
        api.updateOpening(repertoire.owner, repertoire.id, {
            coverage: { ...repertoire.coverage, xPercent: next },
            expectedUpdatedAt: repertoire.updatedAt,
        })
            .then((resp) => {
                onUpdated(resp.data.repertoire);
                request.onSuccess();
            })
            .catch((err) => {
                setThresholdDraft(String(xPercent));
                request.onFailure(err);
            });
    };

    /** Apply server-merged PGN to the live board without jumping to the start. */
    const onFromCourseMerged = (data: {
        repertoire: OpeningRepertoire;
        colorMoveCount: number;
        colorCap: number | null;
    }) => {
        if (chess && data.repertoire.pgn?.trim()) {
            restorePgn(chess, data.repertoire.pgn);
            reconcile();
        }
        onUpdated(data.repertoire);
        onBudgetUpdated?.({
            colorMoveCount: data.colorMoveCount,
            colorCap: data.colorCap,
        });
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

    const onClickRow = (row: CoverageMoveRow) => {
        if (!chess) {
            return;
        }
        clearHoverArrow();
        // Gaps: play onto the board (autosave / budget may add). Covered: follow the book line.
        const played = chess.move(row.san);
        if (played) {
            reconcile();
        }
    };

    const onHoverRow = (row: CoverageMoveRow) => {
        if (!chess || !board) {
            return;
        }
        const legal = chess.moves();
        const match = legal.find((m) => m.san === row.san);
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
        <>
        <Stack spacing={1.5} sx={{ p: 1.5, height: 1, overflow: 'auto' }}>
            <RequestSnackbar request={request} />

            <Stack spacing={0.5}>
                <Typography variant='h6'>{repertoire.name}</Typography>
                <Typography variant='body2' color='text.secondary'>
                    {repertoire.color} · {repertoire.moveCount} moves
                    {colorCap !== null ? ` · color ${colorMoveCount}/${colorCap}` : ''}
                    {accessRole ? ` · ${accessRole}` : ''}
                    {canEdit ? ' · autosaves' : ''}
                </Typography>
            </Stack>

            <Stack direction='row' sx={{ flexWrap: 'wrap', gap: 1 }}>
                <Button component={Link} href='/openings' variant='outlined' size='small'>
                    All openings
                </Button>
                <Button
                    component={Link}
                    href={`/openings/${repertoire.owner}/${repertoire.id}?mode=cover`}
                    variant={coverActive ? 'contained' : 'outlined'}
                    size='small'
                >
                    Cover
                </Button>
                <Button
                    component={Link}
                    href={`/openings/drill?owner=${repertoire.owner}&id=${repertoire.id}`}
                    variant='outlined'
                    size='small'
                >
                    Drill
                </Button>
                <Button
                    component={Link}
                    href={`/openings/${repertoire.owner}/${repertoire.id}/practice`}
                    variant='outlined'
                    size='small'
                >
                    Practice
                </Button>
                <Button
                    variant='outlined'
                    size='small'
                    disabled={!isOwner}
                    onClick={onShare}
                >
                    Share
                </Button>
                {canEdit && (
                    <Button
                        variant='outlined'
                        size='small'
                        onClick={() => setFromCourseOpen(true)}
                    >
                        From course
                    </Button>
                )}
            </Stack>

            {!canEdit && (
                <Alert severity='info'>
                    View-only. Owner and Editors can edit moves, comments, and NAGs.
                </Alert>
            )}

            <Typography variant='subtitle1'>Coverage</Typography>
            <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1}
                sx={{ alignItems: { sm: 'center' }, flexWrap: 'wrap' }}
            >
                <Typography variant='body2' color='text.secondary' sx={{ flex: 1 }}>
                    Lichess @ your level · cumulative ≥{xPercent}% from start · ≥
                    {COVERAGE_MIN_GAMES} games/position · max ply {maxPly}
                    {positionGames !== undefined
                        ? ` · ${positionGames.toLocaleString()} games here`
                        : ''}
                    {scanning ? ' · scanning repertoire…' : ''}
                </Typography>
                <Stack direction='row' spacing={1} sx={{ alignItems: 'center' }}>
                    <Tooltip title='Minimum cumulative % of games (from the start position) for a move to count as a gap or affect completion'>
                        <TextField
                            size='small'
                            label='Gap threshold %'
                            type='number'
                            value={thresholdDraft}
                            disabled={!canEdit || request.isLoading()}
                            onChange={(e) => setThresholdDraft(e.target.value)}
                            onBlur={saveThreshold}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    (e.target as HTMLInputElement).blur();
                                }
                            }}
                            slotProps={{ htmlInput: { min: 0, max: 100, step: 0.5 } }}
                            sx={{ width: 140 }}
                        />
                    </Tooltip>
                    {canEdit && Number(thresholdDraft) !== xPercent && (
                        <Button size='small' onClick={saveThreshold} disabled={request.isLoading()}>
                            Apply
                        </Button>
                    )}
                </Stack>
            </Stack>
            <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ minHeight: 36 }}>
                <Tab
                    value='gaps'
                    label={`Gaps (${coverageRows.length}${gaps.length ? ` · ${gaps.length} gaps` : ''})`}
                />
                <Tab value='dismissed' label={`Dismissed (${dismissed.length})`} />
            </Tabs>

            {tab === 'gaps' && (
                <Stack spacing={1}>
                    {!isOpponentToMove && (
                        <Typography variant='body2' color='text.secondary'>
                            Step to a position where your opponent is to move to see coverage.
                        </Typography>
                    )}
                    {isOpponentToMove && scanning && !current && (
                        <Typography variant='body2'>Loading coverage…</Typography>
                    )}
                    {isOpponentToMove && !scanning && coverageRows.length === 0 && (
                        <Typography color='text.secondary'>
                            No qualifying opponent moves here.
                        </Typography>
                    )}
                    {isOpponentToMove && coverageRows.length > 0 && (
                        <Table size='small'>
                            <TableHead>
                                <TableRow>
                                    <TableCell>Move</TableCell>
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
                                    <TableCell sx={{ minWidth: 100 }}>
                                        <Tooltip title='Share of qualifying deeper opponent moves that already have a repertoire reply'>
                                            <span>Completion</span>
                                        </Tooltip>
                                    </TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {coverageRows.map((row) => (
                                    <TableRow
                                        key={row.key}
                                        hover
                                        onClick={() => onClickRow(row)}
                                        onMouseEnter={() => onHoverRow(row)}
                                        onMouseLeave={clearHoverArrow}
                                        sx={{ cursor: 'pointer' }}
                                    >
                                        <TableCell>{row.san}</TableCell>
                                        <TableCell align='right'>
                                            {row.percent.toFixed(1)}%
                                        </TableCell>
                                        <TableCell align='right'>
                                            {row.localPercent.toFixed(1)}%
                                        </TableCell>
                                        <TableCell sx={{ minWidth: 120 }}>
                                            <ResultGraph
                                                totalGames={row.games}
                                                resultCount={{
                                                    white: row.white,
                                                    draws: row.draws,
                                                    black: row.black,
                                                    analysis: 0,
                                                }}
                                            />
                                        </TableCell>
                                        <TableCell sx={{ minWidth: 100 }}>
                                            <CompletionCell
                                                row={row}
                                                onDismiss={() => dismiss(row)}
                                            />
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
        {canEdit && (
            <FromCourseDialog
                repertoire={repertoire}
                open={fromCourseOpen}
                onClose={() => setFromCourseOpen(false)}
                onUpdated={onFromCourseMerged}
                colorCap={colorCap}
            />
        )}
        </>
    );
}

function CompletionCell({
    row,
    onDismiss,
}: {
    row: CoverageMoveRow;
    onDismiss: () => void;
}) {
    if (row.kind === 'gap') {
        return (
            <Button
                size='small'
                onClick={(e) => {
                    e.stopPropagation();
                    onDismiss();
                }}
            >
                Dismiss
            </Button>
        );
    }
    const pct = Math.round(row.completion * 100);
    return (
        <Tooltip title={`${pct}% of qualifying deeper opponent moves are covered`}>
            <Stack spacing={0.25} sx={{ minWidth: 72 }}>
                <Typography variant='caption' color='text.secondary'>
                    {pct}%
                </Typography>
                <LinearProgress
                    variant='determinate'
                    value={pct}
                    color={pct >= 100 ? 'success' : pct >= 50 ? 'primary' : 'warning'}
                    sx={{ height: 6, borderRadius: 1 }}
                />
            </Stack>
        </Tooltip>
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
