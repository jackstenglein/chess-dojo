'use client';

import { EventType, trackEvent } from '@/analytics/events';
import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { AuthStatus, useAuth } from '@/auth/Auth';
import { BoardApi } from '@/board/Board';
import { DefaultUnderboardTab } from '@/board/pgn/boardTools/underboard/underboardTabs';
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
import { Chess, FEN } from '@jackstenglein/chess';
import {
    Alert,
    Box,
    Button,
    Stack,
    Typography,
} from '@mui/material';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import CoveragePanel from './CoveragePanel';
import FromCourseDialog from './FromCourseDialog';
import ShareInviteModal from './ShareInviteModal';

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
 * Wraps PgnBoard for moves, comments, and NAGs. Owner + Editors can save.
 */
export default function RepertoireEditor({ owner, id }: RepertoireEditorProps) {
    const api = useApi();
    const { user, status: authStatus } = useAuth();
    const searchParams = useSearchParams();
    const request = useRequest<OpeningRepertoireResponse>();
    const saveRequest = useRequest();
    const chessRef = useRef<Chess | undefined>(undefined);
    const [repertoire, setRepertoire] = useState<OpeningRepertoire | undefined>();
    const [accessRole, setAccessRole] = useState<OpeningCallerRole | undefined>();
    const [colorCap, setColorCap] = useState<number | null>(null);
    const [colorMoveCount, setColorMoveCount] = useState(0);
    const [shareOpen, setShareOpen] = useState(searchParams.get('mode') === 'share');
    const [fromCourseOpen, setFromCourseOpen] = useState(false);
    const { leftTabs, rightTabs } = useSidePanelTabs(editorTabs);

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
        accessRole === 'OWNER' || accessRole === 'EDITOR' || accessRole === OpeningCallerRole.enum.OWNER || accessRole === OpeningCallerRole.enum.EDITOR;

    const onInitialize = useCallback((_: BoardApi, chess: Chess) => {
        chessRef.current = chess;
    }, []);

    const onSave = () => {
        if (!chessRef.current || !repertoire) {
            return;
        }
        saveRequest.onStart();
        const pgn = chessRef.current.renderPgn();
        api.updateOpening(owner, id, {
            pgn,
            expectedUpdatedAt: repertoire.updatedAt,
        })
            .then((resp) => {
                trackEvent(EventType.UpdateOpeningRepertoire, {
                    owner,
                    id,
                });
                setRepertoire(resp.data.repertoire);
                setAccessRole(resp.data.accessRole);
                setColorCap(resp.data.colorCap);
                setColorMoveCount(resp.data.colorMoveCount);
                saveRequest.onSuccess();
            })
            .catch((err) => saveRequest.onFailure(err));
    };

    const gameContext = useMemo(
        () => ({
            isOwner: canEdit,
        }),
        [canEdit],
    );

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
            <RequestSnackbar request={saveRequest} showSuccess />

            <Stack
                direction={{ xs: 'column', md: 'row' }}
                justifyContent='space-between'
                alignItems={{ xs: 'stretch', md: 'center' }}
                spacing={2}
                sx={{ mb: 2, px: 1 }}
            >
                <Stack spacing={0.5}>
                    <Typography variant='h5'>{repertoire.name}</Typography>
                    <Typography variant='body2' color='text.secondary'>
                        {repertoire.color} · {repertoire.moveCount} moves
                        {colorCap === null
                            ? ` · color total ${colorMoveCount} (unlimited)`
                            : ` · color ${colorMoveCount}/${colorCap}`}
                        {accessRole ? ` · ${accessRole}` : ''}
                    </Typography>
                </Stack>
                <Stack direction='row' flexWrap='wrap' gap={1}>
                    <Button component={Link} href='/openings' variant='outlined' size='small'>
                        All openings
                    </Button>
                    <Button
                        component={Link}
                        href={`/openings/${owner}/${id}?mode=cover`}
                        variant='outlined'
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
                        disabled={
                            accessRole !== 'OWNER' && accessRole !== OpeningCallerRole.enum.OWNER
                        }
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
                    {canEdit && (
                        <Button
                            variant='contained'
                            size='small'
                            onClick={onSave}
                            disabled={saveRequest.isLoading()}
                        >
                            Save
                        </Button>
                    )}
                </Stack>
            </Stack>

            {!canEdit && (
                <Alert severity='info' sx={{ mb: 2, mx: 1 }}>
                    View-only. Owner and Editors can edit moves, comments, and NAGs.
                </Alert>
            )}

            {searchParams.get('mode') === 'cover' && (
                <Box sx={{ mb: 2, px: 1 }}>
                    <CoveragePanel
                        repertoire={repertoire}
                        onUpdated={(next) => setRepertoire(next)}
                    />
                </Box>
            )}

            <PgnErrorBoundary pgn={boardPgn}>
                <GameContext.Provider value={gameContext}>
                    <PgnBoard
                        key={`${owner}/${id}/${repertoire.updatedAt}`}
                        pgn={boardPgn}
                        fen={boardFen}
                        underboardTabs={leftTabs}
                        rightTabs={rightTabs}
                        sidePanelTabs={editorTabs}
                        onInitialize={onInitialize}
                        allowMoveDeletion={canEdit}
                        allowDeleteBefore={canEdit}
                        disableEngine={!canEdit}
                        startOrientation={repertoire.color}
                        showPlayerHeaders={false}
                    />
                </GameContext.Provider>
            </PgnErrorBoundary>

            {(accessRole === 'OWNER' || accessRole === OpeningCallerRole.enum.OWNER) && (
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
