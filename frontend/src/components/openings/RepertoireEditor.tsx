'use client';

import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { AuthStatus, useAuth } from '@/auth/Auth';
import {
    CustomUnderboardTab,
    DefaultUnderboardTab,
} from '@/board/pgn/boardTools/underboard/underboardTabs';
import PgnBoard from '@/board/pgn/PgnBoard';
import { useSidePanelTabs } from '@/board/pgn/sidePanelTabs';
import { Link } from '@/components/navigation/Link';
import { GameContext } from '@/context/useGame';
import {
    OpeningCallerRole,
    OpeningRepertoire,
    OpeningRepertoireResponse,
} from '@/database/openings';
import PgnErrorBoundary from '@/games/view/PgnErrorBoundary';
import LoadingPage from '@/loading/LoadingPage';
import { FEN } from '@jackstenglein/chess';
import HealthAndSafetyIcon from '@mui/icons-material/HealthAndSafety';
import { Alert, Box, Button, Stack, Typography } from '@mui/material';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import CoveragePanel from './CoveragePanel';
import FromCourseDialog from './FromCourseDialog';
import RepertoireAutosave from './RepertoireAutosave';
import ShareInviteModal from './ShareInviteModal';
import { useCoverageExplorerFetch } from './useCoverageExplorerFetch';

interface RepertoireEditorProps {
    owner: string;
    id: string;
}

const editorTabs = [
    DefaultUnderboardTab.PgnText,
    DefaultUnderboardTab.Editor,
    DefaultUnderboardTab.Comments,
    DefaultUnderboardTab.Explorer,
    DefaultUnderboardTab.Settings,
];

/**
 * Line view for a repertoire — Edit / Cover / Drill / Practice / Share.
 * Owner + Editors annotate; PGN autosaves like the game editor (no Save button).
 * Coverage lives in an underboard tab for the current position.
 */
export default function RepertoireEditor({ owner, id }: RepertoireEditorProps) {
    const api = useApi();
    const { user, status: authStatus } = useAuth();
    const searchParams = useSearchParams();
    const request = useRequest<OpeningRepertoireResponse>();
    const [repertoire, setRepertoire] = useState<OpeningRepertoire | undefined>();
    const [accessRole, setAccessRole] = useState<OpeningCallerRole | undefined>();
    const [colorCap, setColorCap] = useState<number | null>(null);
    const [colorMoveCount, setColorMoveCount] = useState(0);
    const [shareOpen, setShareOpen] = useState(searchParams.get('mode') === 'share');
    const [fromCourseOpen, setFromCourseOpen] = useState(false);
    const { leftTabs, rightTabs } = useSidePanelTabs(editorTabs);
    const fetchExplorerMoves = useCoverageExplorerFetch(user?.dojoCohort);
    const openCover = searchParams.get('mode') === 'cover';

    useEffect(() => {
        // Wait for auth so we don't race public vs JWT get on first paint.
        if (authStatus === AuthStatus.Loading || request.isSent()) {
            return;
        }
        request.onStart();
        const load = user ? api.getOpening(owner, id) : api.getPublicOpening(owner, id);
        load
            .then((resp) => {
                setRepertoire(resp.data.repertoire);
                setAccessRole(resp.data.accessRole);
                setColorCap(resp.data.colorCap);
                setColorMoveCount(resp.data.colorMoveCount);
                request.onSuccess(resp.data);
            })
            .catch((err) => request.onFailure(err));
    }, [api, owner, id, user, authStatus, request]);

    const canEdit =
        accessRole === OpeningCallerRole.enum.OWNER ||
        accessRole === OpeningCallerRole.enum.EDITOR;
    const isOwner = accessRole === OpeningCallerRole.enum.OWNER;

    const onAutosaved = (data: {
        repertoire: OpeningRepertoire;
        colorMoveCount: number;
        colorCap: number | null;
    }) => {
        setRepertoire(data.repertoire);
        setColorMoveCount(data.colorMoveCount);
        setColorCap(data.colorCap);
    };

    const gameContext = useMemo(
        () => ({
            isOwner: canEdit,
        }),
        [canEdit],
    );

    const coverageTab: CustomUnderboardTab | undefined = useMemo(() => {
        if (!repertoire) {
            return undefined;
        }
        return {
            name: 'coverage',
            tooltip: 'Coverage gaps',
            icon: <HealthAndSafetyIcon fontSize='small' />,
            element: (
                <CoveragePanel
                    repertoire={repertoire}
                    onUpdated={(next) => setRepertoire(next)}
                    fetchExplorerMoves={fetchExplorerMoves}
                />
            ),
        };
    }, [repertoire, fetchExplorerMoves]);

    const underboardTabs = useMemo(() => {
        if (!coverageTab) {
            return leftTabs;
        }
        return [...leftTabs, coverageTab];
    }, [leftTabs, coverageTab]);

    if (authStatus === AuthStatus.Loading || (request.isLoading() && !repertoire)) {
        return <LoadingPage />;
    }

    if (!repertoire) {
        return (
            <Box sx={{ p: 4 }}>
                <RequestSnackbar request={request} />
                <Alert severity='error'>Repertoire not found or not accessible.</Alert>
            </Box>
        );
    }

    // New repertoires have empty PGN — PgnBoard requires pgn or fen or it spins forever.
    const hasPgn = Boolean(repertoire.pgn?.trim());
    const boardPgn = hasPgn ? repertoire.pgn : undefined;
    const boardFen = hasPgn ? undefined : FEN.start;

    return (
        <Box sx={{ pt: 2, pb: 4, px: { xs: 1, md: 2 } }}>
            <RequestSnackbar request={request} />

            <Stack
                direction={{ xs: 'column', md: 'row' }}
                spacing={2}
                sx={{
                    mb: 2,
                    px: 1,
                    justifyContent: 'space-between',
                    alignItems: { xs: 'stretch', md: 'center' },
                }}
            >
                <Stack spacing={0.5}>
                    <Typography variant='h5'>{repertoire.name}</Typography>
                    <Typography variant='body2' color='text.secondary'>
                        {repertoire.color} · {repertoire.moveCount} moves
                        {colorCap === null
                            ? ` · color total ${colorMoveCount} (unlimited)`
                            : ` · color ${colorMoveCount}/${colorCap}`}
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
                        href={`/openings/${owner}/${id}?mode=cover`}
                        variant={openCover ? 'contained' : 'outlined'}
                        size='small'
                    >
                        Cover
                    </Button>
                    <Button
                        component={Link}
                        href={`/openings/drill?owner=${owner}&id=${id}`}
                        variant='outlined'
                        size='small'
                    >
                        Drill
                    </Button>
                    <Button
                        component={Link}
                        href={`/openings/${owner}/${id}/practice`}
                        variant='outlined'
                        size='small'
                    >
                        Practice
                    </Button>
                    <Button
                        variant='outlined'
                        size='small'
                        disabled={!isOwner}
                        onClick={() => setShareOpen(true)}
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
            </Stack>

            {!canEdit && (
                <Alert severity='info' sx={{ mb: 2, mx: 1 }}>
                    View-only. Owner and Editors can edit moves, comments, and NAGs.
                </Alert>
            )}

            <PgnErrorBoundary pgn={boardPgn}>
                <GameContext.Provider value={gameContext}>
                    <PgnBoard
                        key={`${owner}/${id}`}
                        pgn={boardPgn}
                        fen={boardFen}
                        underboardTabs={underboardTabs}
                        rightTabs={rightTabs}
                        sidePanelTabs={editorTabs}
                        initialUnderboardTab={openCover ? 'coverage' : undefined}
                        allowMoveDeletion={canEdit}
                        allowDeleteBefore={canEdit}
                        disableEngine={!canEdit}
                        startOrientation={repertoire.color}
                        showPlayerHeaders={false}
                        slots={
                            canEdit
                                ? {
                                      boardStatus: (
                                          <RepertoireAutosave
                                              repertoire={repertoire}
                                              onSaved={onAutosaved}
                                          />
                                      ),
                                  }
                                : undefined
                        }
                    />
                </GameContext.Provider>
            </PgnErrorBoundary>

            {isOwner && (
                <ShareInviteModal
                    repertoire={repertoire}
                    open={shareOpen}
                    onClose={() => setShareOpen(false)}
                    onUpdated={(next) => setRepertoire(next)}
                    requiresUpsell={colorCap !== null}
                />
            )}
            {canEdit && (
                <FromCourseDialog
                    repertoire={repertoire}
                    open={fromCourseOpen}
                    onClose={() => setFromCourseOpen(false)}
                    onUpdated={(next) => setRepertoire(next)}
                />
            )}
        </Box>
    );
}
