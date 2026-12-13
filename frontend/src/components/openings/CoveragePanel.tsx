'use client';

import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { useAuth } from '@/auth/Auth';
import {
    COVERAGE_MIN_GAMES,
    COVERAGE_X_PERCENT,
    coverageMaxPlyForCohort,
    ignoredGapKey,
    OpeningRepertoire,
} from '@/database/openings';
import {
    collectOpponentNodesForCohort,
    detectGapsAtPosition,
    type CoverageExplorerMove,
    type CoverageGap,
} from '@jackstenglein/chess-dojo-common/src/openings/coverage';
import {
    Button,
    Stack,
    Tab,
    Tabs,
    Typography,
} from '@mui/material';
import { useCallback, useEffect, useMemo, useState } from 'react';

interface CoveragePanelProps {
    repertoire: OpeningRepertoire;
    onUpdated: (repertoire: OpeningRepertoire) => void;
    /**
     * Optional explorer fetch — when omitted, panel shows ignored gaps only
     * and a note that live Lichess coverage needs position fetch wiring.
     */
    fetchExplorerMoves?: (fen: string) => Promise<CoverageExplorerMove[]>;
}

/**
 * Coverage gaps from Lichess@level plus a Dismissed tab to restore ignored gaps.
 */
export default function CoveragePanel({
    repertoire,
    onUpdated,
    fetchExplorerMoves,
}: CoveragePanelProps) {
    const api = useApi();
    const { user } = useAuth();
    const request = useRequest();
    const [tab, setTab] = useState<'gaps' | 'dismissed'>('gaps');
    const [gaps, setGaps] = useState<CoverageGap[]>([]);
    const [loadingGaps, setLoadingGaps] = useState(false);

    const dismissed = useMemo(() => repertoire.ignoredGaps ?? [], [repertoire.ignoredGaps]);
    const maxPly = coverageMaxPlyForCohort(user?.dojoCohort);

    const refreshGaps = useCallback(async () => {
        if (!fetchExplorerMoves || !repertoire.pgn.trim()) {
            setGaps([]);
            return;
        }
        setLoadingGaps(true);
        try {
            const nodes = collectOpponentNodesForCohort({
                pgn: repertoire.pgn,
                color: repertoire.color,
                cohort: user?.dojoCohort,
                maxPlyOverride: repertoire.coverage?.maxPly ?? maxPly,
            });
            const found: CoverageGap[] = [];
            for (const node of nodes) {
                const moves = await fetchExplorerMoves(node.fen);
                found.push(
                    ...detectGapsAtPosition({
                        fen: node.fen,
                        ply: node.ply,
                        bookSans: node.bookSans,
                        explorerMoves: moves,
                        ignoredGaps: dismissed,
                        xPercent: repertoire.coverage?.xPercent ?? COVERAGE_X_PERCENT,
                        minGames: COVERAGE_MIN_GAMES,
                    }),
                );
            }
            setGaps(found);
        } catch {
            setGaps([]);
        } finally {
            setLoadingGaps(false);
        }
    }, [fetchExplorerMoves, repertoire, maxPly, dismissed, user?.dojoCohort]);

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

    return (
        <Stack spacing={2}>
            <RequestSnackbar request={request} />
            <Typography variant='h6'>Coverage</Typography>
            <Typography variant='body2' color='text.secondary'>
                Lichess @ your level · ≥{COVERAGE_X_PERCENT}% · ≥{COVERAGE_MIN_GAMES} games · max ply{' '}
                {maxPly}
            </Typography>
            <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ minHeight: 36 }}>
                <Tab value='gaps' label={`Gaps (${gaps.length})`} />
                <Tab value='dismissed' label={`Dismissed (${dismissed.length})`} />
            </Tabs>

            {tab === 'gaps' && (
                <Stack spacing={1}>
                    {!fetchExplorerMoves && (
                        <Typography variant='body2' color='text.secondary'>
                            Connect Lichess explorer fetch to load live gaps. Dismissed gaps still
                            work below.
                        </Typography>
                    )}
                    {loadingGaps && <Typography variant='body2'>Loading gaps…</Typography>}
                    {!loadingGaps && gaps.length === 0 && fetchExplorerMoves && (
                        <Typography color='text.secondary'>No coverage gaps found.</Typography>
                    )}
                    {gaps.map((gap) => (
                        <Stack
                            key={gap.key}
                            direction='row'
                            justifyContent='space-between'
                            alignItems='center'
                        >
                            <Typography variant='body2'>
                                {gap.san} · {gap.percent.toFixed(1)}% · {gap.games} games (ply{' '}
                                {gap.ply})
                            </Typography>
                            <Button size='small' onClick={() => dismiss(gap)}>
                                Dismiss
                            </Button>
                        </Stack>
                    ))}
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
                                    justifyContent='space-between'
                                    alignItems='center'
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
