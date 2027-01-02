'use client';

import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { useReconcile } from '@/board/Board';
import { ResultGraph } from '@/board/pgn/explorer/Database';
import { useChess } from '@/board/pgn/PgnBoard';
import { restorePgn } from '@/board/pgn/restorePgn';
import { Link } from '@/components/navigation/Link';
import useGame from '@/context/useGame';
import {
    COVERAGE_MIN_GAMES,
    COVERAGE_X_PERCENT,
    ignoredGapKey,
    OpeningCallerRole,
    OpeningRepertoire,
} from '@/database/openings';
import { Chess, EventType, Move, type Event } from '@jackstenglein/chess';
import {
    computeRepertoireCoverageCompletion,
    detectGapsAtPosition,
    listCoverageMovesAtPosition,
    scanOpponentCoverageTree,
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
import {
    Alert,
    Button,
    LinearProgress,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableRow,
    TextField,
    Tooltip,
    Typography,
} from '@mui/material';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { coverageEmptyMessage, listMutedCoverageRows } from './coverageTableRows';
import ImportDialog from './ImportDialog';
import { mergeImportedPgns } from './importPgn';
import { loadOnDemandPosition, type OnDemandPosition } from './onDemandCoverage';

/** Wait for a burst of editor moves to settle before rescanning coverage. */
const LIVE_TREE_DEBOUNCE_MS = 400;

interface CoveragePanelProps {
    repertoire: OpeningRepertoire;
    onUpdated: (repertoire: OpeningRepertoire, chess?: Chess) => void;
    /** Called after from-course merge so the parent can refresh move-budget totals. */
    onBudgetUpdated?: (data: { colorMoveCount: number; colorCap: number | null }) => void;
    /** Lichess explorer moves for a FEN (cohort rating brackets; cached by caller). */
    fetchExplorerMoves: (fen: string) => Promise<CoverageExplorerMove[]>;
    /** Color-budget totals shown in the repertoire header. */
    colorMoveCount: number;
    colorCap: number | null;
    accessRole?: OpeningCallerRole;
    isOwner: boolean;
    onShare: () => void;
    onDelete: () => void;
}

interface NodeScan {
    fen: string;
    ply: number;
    order: number;
    bookSans: string[];
    explorerMoves: CoverageExplorerMove[];
    positionGames: number;
    pathReach: number;
}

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
export function mainlineOpponentFensAfterCurrent(chess: Chess, ourSide: 'w' | 'b'): string[] {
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
    onShare,
    onDelete,
}: CoveragePanelProps) {
    const api = useApi();
    const { chess, board } = useChess();
    const { isOwner: canEdit } = useGame();
    const reconcile = useReconcile();
    const request = useRequest();
    const [fen, setFen] = useState(() => chess?.fen() ?? '');
    const [scan, setScan] = useState<NodeScan[]>([]);
    const [scanning, setScanning] = useState(false);
    const [scanFailed, setScanFailed] = useState(false);
    const [scanNonce, setScanNonce] = useState(0);
    /** The current position's explorer data, when it is outside the bounded scan. */
    const [onDemand, setOnDemand] = useState<OnDemandPosition | null>(null);
    const [onDemandFailed, setOnDemandFailed] = useState(false);
    const [onDemandNonce, setOnDemandNonce] = useState(0);
    /** Live editor tree revision (debounced), so coverage does not wait for autosave. */
    const [liveRevision, setLiveRevision] = useState(0);
    /** Revision the current `scan` was computed from. */
    const [scannedRevision, setScannedRevision] = useState(-1);
    const [importOpen, setImportOpen] = useState(false);
    const scanKeyRef = useRef('');

    const dismissed = useMemo(() => repertoire.ignoredGaps ?? [], [repertoire.ignoredGaps]);
    const ourSide = repertoire.color === 'white' ? 'w' : 'b';
    const sideToMove = fen.split(' ')[1];
    const isOpponentToMove = Boolean(fen) && sideToMove !== ourSide;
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

    useEffect(() => {
        if (!chess) {
            return;
        }
        let timer: ReturnType<typeof setTimeout> | undefined;
        const observer = {
            types: [
                EventType.NewVariation,
                EventType.DeleteMove,
                EventType.DeleteBeforeMove,
                EventType.PromoteVariation,
            ],
            handler: (_event: Event) => {
                clearTimeout(timer);
                timer = setTimeout(
                    () => setLiveRevision((revision) => revision + 1),
                    LIVE_TREE_DEBOUNCE_MS,
                );
            },
        };
        chess.addObserver(observer);
        return () => {
            clearTimeout(timer);
            chess.removeObserver(observer);
        };
    }, [chess]);

    const clearHoverArrow = useCallback(() => {
        reconcile();
    }, [reconcile]);

    useEffect(() => {
        clearHoverArrow();
    }, [fen, clearHoverArrow]);

    // Full-repertoire scan of the live editor tree (not the persisted pgn): unlimited
    // ply; stops on cumulative % / min-games. Explorer fetches are sequential + cached
    // by fetchExplorerMoves, so rescans after an edit only fetch genuinely new positions.
    // Sibling branches are scanned concurrently, with a small explorer concurrency limit.
    // The previous scan stays visible until the new one completes.
    useEffect(() => {
        const key = `${repertoire.owner}/${repertoire.id}|${liveRevision}|${xPercent}|${COVERAGE_MIN_GAMES}|${scanNonce}`;
        if (!chess?.firstMove()) {
            scanKeyRef.current = key;
            setScan([]);
            setScannedRevision(-1);
            setScanning(false);
            return;
        }
        if (scanKeyRef.current === key && scan.length > 0) {
            return;
        }
        let cancelled = false;
        scanKeyRef.current = key;
        setScanning(true);
        setScanFailed(false);

        void (async () => {
            try {
                const nodes = await scanOpponentCoverageTree({
                    chess,
                    color: repertoire.color,
                    fetchExplorerMoves,
                    xPercent,
                    minGames: COVERAGE_MIN_GAMES,
                    shouldCancel: () => cancelled,
                });
                if (cancelled) {
                    return;
                }
                setScan(
                    nodes.map((node, order) => ({
                        fen: node.fen,
                        ply: node.ply,
                        order,
                        bookSans: node.bookSans,
                        explorerMoves: node.explorerMoves,
                        positionGames: node.positionGames,
                        pathReach: node.pathReach,
                    })),
                );
                setScannedRevision(liveRevision);
            } catch {
                if (!cancelled) {
                    setScan([]);
                    setScannedRevision(-1);
                    setScanFailed(true);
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
        liveRevision,
        repertoire.color,
        xPercent,
        fetchExplorerMoves,
        scanNonce,
        chess,
    ]);

    const treeMaps = useMemo(() => {
        if (scan.length === 0 || scannedRevision < 0) {
            return null;
        }
        const explorerByFen = new Map(scan.map((node) => [node.fen, node.explorerMoves] as const));
        const positionGamesByFen = new Map(
            scan.map((node) => [node.fen, node.positionGames] as const),
        );
        const annotated = scan.map((node) => ({
            fen: node.fen,
            ply: node.ply,
            bookSans: node.bookSans,
            pathReach: node.pathReach,
        }));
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
    }, [scan, scannedRevision]);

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
        // Only persist once the scan matches the saved tree, so the stored completion
        // and moveCount describe the same repertoire and never race an in-flight autosave.
        if (!canEdit || !treeMaps || scanning || scannedRevision !== liveRevision || !chess) {
            return;
        }
        // Compare rendered PGN only here, after a scan, so completion is stored
        // against the same tree that autosave persisted.
        if (chess.renderPgn().trim() !== repertoire.pgn.trim()) {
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
            existing?.moveCount === repertoire.moveCount &&
            existing?.xPercent === xPercent &&
            Math.abs((existing?.completionPercent ?? 0) - completionPercent) < 0.15 &&
            existing !== undefined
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
        scannedRevision,
        liveRevision,
        chess,
        repertoire.pgn,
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

    const scannedHere = Boolean(treeMaps?.scanByFen.has(normalizedFen));
    const needsOnDemand = isOpponentToMove && Boolean(treeMaps) && !scanning && !scannedHere;
    const onDemandHere = onDemand?.fen === normalizedFen ? onDemand : undefined;
    const onDemandLoading = needsOnDemand && !onDemandHere && !onDemandFailed;

    // Stepping onto a position the bounded scan did not reach (reach under X%, or a
    // thin sample earlier on the line): fetch just this position with the same cached,
    // retrying fetcher and show its moves greyed out. Never part of gaps or completion.
    useEffect(() => {
        setOnDemandFailed(false);
        if (!needsOnDemand || !chess || !treeMaps) {
            return;
        }
        let cancelled = false;
        const line: { fenBefore: string; san: string }[] = [];
        for (let move = chess.currentMove(); move; move = move.previous) {
            line.unshift({ fenBefore: move.previous?.fen ?? chess.setUpFen(), san: move.san });
        }
        const scanned = new Map(
            [...treeMaps.scanByFen].map(([fen, node]) => [
                fen,
                { explorerMoves: node.explorerMoves, positionGames: node.positionGames },
            ]),
        );

        loadOnDemandPosition({
            fen: chess.fen(),
            line,
            ourSide,
            scanned,
            fetchExplorerMoves,
            shouldCancel: () => cancelled,
        })
            .then((position) => {
                if (!cancelled && position) {
                    setOnDemand(position);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setOnDemandFailed(true);
                }
            });
        return () => {
            cancelled = true;
        };
        // `fen` identifies the position; the scan data only seeds the path reach.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [needsOnDemand, normalizedFen, onDemandNonce, fetchExplorerMoves]);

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
            subtree:
                chess && scannedRevision === liveRevision
                    ? {
                          chess,
                          color: repertoire.color,
                          explorerByFen: treeMaps.explorerByFen,
                          positionGamesByFen: treeMaps.positionGamesByFen,
                          pathReachByFen: treeMaps.pathReachByFen,
                          bookSansByFen: treeMaps.bookSansByFen,
                      }
                    : undefined,
        });
    }, [
        isOpponentToMove,
        treeMaps,
        normalizedFen,
        dismissed,
        xPercent,
        chess,
        scannedRevision,
        liveRevision,
        repertoire.color,
    ]);

    /** Moves under the filters, plus every dismissed move; display-only, never gaps. */
    const mutedRows = useMemo(() => {
        const empty = { belowThreshold: [], dismissed: [] };
        if (!isOpponentToMove || !treeMaps || !normalizedFen) {
            return empty;
        }
        const node = treeMaps.annotated.find((n) => n.fen === normalizedFen);
        const scanned = treeMaps.scanByFen.get(normalizedFen);
        if (!node || !scanned) {
            if (!onDemandHere || !chess) {
                return empty;
            }
            // Outside the scan: every move is shown greyed out, none can qualify.
            return listMutedCoverageRows({
                fen: onDemandHere.fen,
                ply: chess.currentMove() ? chess.history().length : 0,
                bookSans: siblingMoves(chess, chess.currentMove()).map((m) => m.san),
                explorerMoves: onDemandHere.explorerMoves,
                dismissedKeys: dismissed,
                xPercent: Infinity,
                minGames: Infinity,
                positionGames: onDemandHere.positionGames,
                pathReach: onDemandHere.pathReach,
            });
        }
        return listMutedCoverageRows({
            fen: node.fen,
            ply: node.ply,
            bookSans: node.bookSans,
            explorerMoves: scanned.explorerMoves,
            dismissedKeys: dismissed,
            xPercent,
            minGames: COVERAGE_MIN_GAMES,
            positionGames: scanned.positionGames,
            pathReach: node.pathReach,
        });
        // liveRevision: the book moves at an outside-the-scan position come from the live tree.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        isOpponentToMove,
        treeMaps,
        normalizedFen,
        dismissed,
        xPercent,
        onDemandHere,
        liveRevision,
    ]);

    /** Active rows first, then below-threshold, then dismissed. */
    const tableRows = useMemo(
        () => [
            ...coverageRows.map((row) => ({ row, state: 'active' as const })),
            ...mutedRows.belowThreshold.map((row) => ({ row, state: 'belowThreshold' as const })),
            ...mutedRows.dismissed.map((row) => ({ row, state: 'dismissed' as const })),
        ],
        [coverageRows, mutedRows],
    );

    const positionGames = isOpponentToMove
        ? (scan.find((n) => n.fen === normalizedFen)?.positionGames ?? onDemandHere?.positionGames)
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

    /**
     * Merges PGNs (pasted, uploaded or from a course) into the live editor tree (not the last autosave, so unsaved edits are
     * kept), then saves it. The board is rolled back if the save is rejected, e.g. by the free
     * move cap.
     */
    const onImportPgn = async (texts: string[], options?: { skipEmpty?: boolean }) => {
        if (!chess) {
            throw new Error('The board is not ready yet');
        }
        const previousPgn = chess.renderPgn();
        const { pgn, games } = mergeImportedPgns(previousPgn, texts, options);

        restorePgn(chess, pgn);
        setLiveRevision((revision) => revision + 1);
        reconcile();
        try {
            const resp = await api.updateOpening(repertoire.owner, repertoire.id, {
                pgn,
                expectedUpdatedAt: repertoire.updatedAt,
            });
            onUpdated(resp.data.repertoire, chess);
            onBudgetUpdated?.({
                colorMoveCount: resp.data.colorMoveCount,
                colorCap: resp.data.colorCap,
            });
        } catch (err) {
            restorePgn(chess, previousPgn);
            setLiveRevision((revision) => revision + 1);
            reconcile();
            throw err;
        }
        return { games };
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
                        Spar
                    </Button>
                    <Button variant='outlined' size='small' disabled={!isOwner} onClick={onShare}>
                        Share
                    </Button>
                    {canEdit && (
                        <Button variant='outlined' size='small' onClick={() => setImportOpen(true)}>
                            Import
                        </Button>
                    )}
                    {isOwner && (
                        <Button
                            variant='outlined'
                            size='small'
                            color='error'
                            onClick={onDelete}
                            data-testid='delete-repertoire-button'
                        >
                            Delete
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
                    direction='row'
                    spacing={1}
                    sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }}
                >
                    <Typography variant='body2'>Cover positions I will play in at least</Typography>
                    <Tooltip title='Minimum cumulative % of games (from the start position) for a move to count as a gap or affect completion'>
                        <TextField
                            size='small'
                            variant='standard'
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
                            slotProps={{
                                htmlInput: {
                                    min: 0,
                                    max: 100,
                                    step: 0.5,
                                    'aria-label': 'Coverage threshold percent',
                                    style: { textAlign: 'center' },
                                },
                            }}
                            sx={{ width: 56 }}
                        />
                    </Tooltip>
                    <Typography variant='body2'>percent of games</Typography>
                    {canEdit && Number(thresholdDraft) !== xPercent && (
                        <Button size='small' onClick={saveThreshold} disabled={request.isLoading()}>
                            Apply
                        </Button>
                    )}
                </Stack>
                <Stack spacing={1}>
                    {!isOpponentToMove && (
                        <Typography variant='body2' color='text.secondary'>
                            Step to a position where your opponent is to move to see coverage.
                        </Typography>
                    )}
                    {isOpponentToMove && scanning && !current && (
                        <Typography variant='body2'>Loading coverage…</Typography>
                    )}
                    {isOpponentToMove && onDemandLoading && tableRows.length === 0 && (
                        <Typography variant='body2'>
                            Loading Lichess data for this position…
                        </Typography>
                    )}
                    {isOpponentToMove &&
                        !scanning &&
                        !onDemandLoading &&
                        tableRows.length === 0 && (
                            <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
                                <Typography color='text.secondary'>
                                    {coverageEmptyMessage({
                                        failed: scanFailed || onDemandFailed,
                                        positionGames,
                                    })}
                                </Typography>
                                {(scanFailed || onDemandFailed) && (
                                    <Button
                                        size='small'
                                        onClick={() =>
                                            scanFailed
                                                ? setScanNonce((n) => n + 1)
                                                : setOnDemandNonce((n) => n + 1)
                                        }
                                    >
                                        Retry
                                    </Button>
                                )}
                            </Stack>
                        )}
                    {isOpponentToMove && tableRows.length > 0 && (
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
                                {tableRows.map(({ row, state }) => (
                                    <TableRow
                                        key={row.key}
                                        hover
                                        onClick={() => onClickRow(row)}
                                        onMouseEnter={() => onHoverRow(row)}
                                        onMouseLeave={clearHoverArrow}
                                        sx={{
                                            cursor: 'pointer',
                                            ...(state !== 'active' && {
                                                '& .MuiTableCell-root': { color: 'text.disabled' },
                                            }),
                                        }}
                                    >
                                        <TableCell>{row.san}</TableCell>
                                        <TableCell align='right'>
                                            {row.percent.toFixed(1)}%
                                        </TableCell>
                                        <TableCell align='right'>
                                            {row.localPercent.toFixed(1)}%
                                        </TableCell>
                                        <TableCell
                                            sx={{
                                                minWidth: 120,
                                                opacity: state === 'active' ? 1 : 0.5,
                                            }}
                                        >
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
                                            {state === 'dismissed' ? (
                                                <Button
                                                    size='small'
                                                    disabled={request.isLoading()}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        restore(row.key);
                                                    }}
                                                >
                                                    Restore
                                                </Button>
                                            ) : state === 'belowThreshold' ? (
                                                <Tooltip
                                                    title={
                                                        scannedHere
                                                            ? `Below the ${xPercent}% / ${COVERAGE_MIN_GAMES}-game filters; not counted as a gap or in completion`
                                                            : 'Outside the repertoire scan; not counted as a gap or in completion'
                                                    }
                                                >
                                                    <span>—</span>
                                                </Tooltip>
                                            ) : (
                                                <CompletionCell
                                                    row={row}
                                                    onDismiss={() => dismiss(row)}
                                                />
                                            )}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}

                    {(positionGames !== undefined || scanning) && (
                        <Typography variant='caption' color='text.secondary'>
                            {positionGames !== undefined
                                ? `${positionGames.toLocaleString()} games · Lichess Database`
                                : ''}
                            {scanning
                                ? `${positionGames !== undefined ? ' · ' : ''}scanning repertoire…`
                                : ''}
                        </Typography>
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
            </Stack>
            {canEdit && (
                <ImportDialog
                    repertoire={repertoire}
                    open={importOpen}
                    onClose={() => setImportOpen(false)}
                    onImportPgn={onImportPgn}
                    colorCap={colorCap}
                />
            )}
        </>
    );
}

function CompletionCell({ row, onDismiss }: { row: CoverageMoveRow; onDismiss: () => void }) {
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
