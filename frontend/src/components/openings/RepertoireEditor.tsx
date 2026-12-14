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
import { GameContext } from '@/context/useGame';
import {
    OpeningCallerRole,
    OpeningRepertoire,
    OpeningRepertoireResponse,
} from '@/database/openings';
import PgnErrorBoundary from '@/games/view/PgnErrorBoundary';
import LoadingPage from '@/loading/LoadingPage';
import { FEN } from '@jackstenglein/chess';
import MenuBookIcon from '@mui/icons-material/MenuBook';
import { Alert, Box } from '@mui/material';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import CoveragePanel from './CoveragePanel';
import FromCourseDialog from './FromCourseDialog';
import RepertoireAutosave from './RepertoireAutosave';
import ShareInviteModal from './ShareInviteModal';
import { useCoverageExplorerFetch } from './useCoverageExplorerFetch';

interface RepertoireEditorProps {
    owner: string;
    id: string;
}

/** Initial PGN/FEN fed to PgnBoard — must stay stable across autosaves. */
type BoardSource = { pgn?: string; fen?: string };

function boardSourceFromPgn(pgn: string | undefined): BoardSource {
    const hasPgn = Boolean(pgn?.trim());
    return {
        pgn: hasPgn ? pgn : undefined,
        fen: hasPgn ? undefined : FEN.start,
    };
}

const editorTabs = [
    DefaultUnderboardTab.PgnText,
    DefaultUnderboardTab.Editor,
    DefaultUnderboardTab.Comments,
    DefaultUnderboardTab.Explorer,
    DefaultUnderboardTab.Settings,
];

/**
 * Line view for a repertoire. Owner + Editors annotate; PGN autosaves like the
 * game editor (no Save button). Actions + coverage live in the Repertoire underboard tab.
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
    /** Stable PgnBoard input — only set on load / intentional PGN replace, never autosave. */
    const [boardSource, setBoardSource] = useState<BoardSource | null>(null);
    const boardSourceKeyRef = useRef('');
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
                // Feed PgnBoard only on first successful load for this owner/id.
                // Autosave must not change this — Board reloads + seek(null) when pgn changes.
                const key = `${owner}/${id}`;
                if (boardSourceKeyRef.current !== key) {
                    boardSourceKeyRef.current = key;
                    setBoardSource(boardSourceFromPgn(resp.data.repertoire.pgn));
                }
                request.onSuccess(resp.data);
            })
            .catch((err) => request.onFailure(err));
    }, [api, owner, id, user, authStatus, request]);

    const canEdit =
        accessRole === OpeningCallerRole.enum.OWNER ||
        accessRole === OpeningCallerRole.enum.EDITOR;
    const isOwner = accessRole === OpeningCallerRole.enum.OWNER;

    /** Metadata-only updates (autosave, dismiss gaps, share) — do not touch boardSource. */
    const onRepertoireMetaUpdated = (next: OpeningRepertoire) => {
        setRepertoire(next);
    };

    const onAutosaved = (data: {
        repertoire: OpeningRepertoire;
        colorMoveCount: number;
        colorCap: number | null;
    }) => {
        onRepertoireMetaUpdated(data.repertoire);
        setColorMoveCount(data.colorMoveCount);
        setColorCap(data.colorCap);
    };

    /** Full PGN replace (e.g. from course) — remount board on the new tree. */
    const onRepertoirePgnReplaced = (next: OpeningRepertoire) => {
        setRepertoire(next);
        setBoardSource(boardSourceFromPgn(next.pgn));
    };

    const gameContext = useMemo(
        () => ({
            isOwner: canEdit,
        }),
        [canEdit],
    );

    const repertoireTab: CustomUnderboardTab | undefined = useMemo(() => {
        if (!repertoire) {
            return undefined;
        }
        return {
            name: 'repertoire',
            tooltip: 'Repertoire',
            icon: <MenuBookIcon fontSize='small' />,
            element: (
                <CoveragePanel
                    repertoire={repertoire}
                    onUpdated={onRepertoireMetaUpdated}
                    fetchExplorerMoves={fetchExplorerMoves}
                    colorMoveCount={colorMoveCount}
                    colorCap={colorCap}
                    accessRole={accessRole}
                    isOwner={isOwner}
                    coverActive={openCover}
                    onShare={() => setShareOpen(true)}
                    onFromCourse={() => setFromCourseOpen(true)}
                />
            ),
        };
    }, [
        repertoire,
        fetchExplorerMoves,
        colorMoveCount,
        colorCap,
        accessRole,
        isOwner,
        openCover,
    ]);

    const underboardTabs = useMemo(() => {
        if (!repertoireTab) {
            return leftTabs;
        }
        return [...leftTabs, repertoireTab];
    }, [leftTabs, repertoireTab]);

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
    // boardSource is frozen after load so autosave response PGN does not remount/seek(null).
    if (!boardSource) {
        return <LoadingPage />;
    }
    const boardPgn = boardSource.pgn;
    const boardFen = boardSource.fen;

    return (
        <Box sx={{ pt: 2, pb: 4, px: { xs: 1, md: 2 } }}>
            <RequestSnackbar request={request} />

            <PgnErrorBoundary pgn={boardPgn}>
                <GameContext.Provider value={gameContext}>
                    <PgnBoard
                        key={`${owner}/${id}`}
                        pgn={boardPgn}
                        fen={boardFen}
                        underboardTabs={underboardTabs}
                        rightTabs={rightTabs}
                        sidePanelTabs={editorTabs}
                        initialUnderboardTab={openCover ? 'repertoire' : undefined}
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
                    onUpdated={onRepertoireMetaUpdated}
                    requiresUpsell={colorCap !== null}
                />
            )}
            {canEdit && (
                <FromCourseDialog
                    repertoire={repertoire}
                    open={fromCourseOpen}
                    onClose={() => setFromCourseOpen(false)}
                    onUpdated={onRepertoirePgnReplaced}
                />
            )}
        </Box>
    );
}
