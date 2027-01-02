'use client';

import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { AuthStatus, useAuth } from '@/auth/Auth';
import { BoardApi } from '@/board/Board';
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
import { useRouter } from '@/i18n/navigation';
import LoadingPage from '@/loading/LoadingPage';
import { Chess, FEN } from '@jackstenglein/chess';
import MenuBookIcon from '@mui/icons-material/MenuBook';
import { Alert, Box } from '@mui/material';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import CoveragePanel from './CoveragePanel';
import DeleteRepertoireDialog from './DeleteRepertoireDialog';
import { upsertCachedOpeningRepertoire } from './openingRepertoireCache';
import RepertoireAutosave from './RepertoireAutosave';
import RepertoireTimeLogger from './RepertoireTimeLogger';
import ShareInviteModal from './ShareInviteModal';
import { useCoverageExplorerFetch } from './useCoverageExplorerFetch';

interface RepertoireEditorProps {
    owner: string;
    id: string;
}

/** Initial PGN/FEN fed to PgnBoard — must stay stable across autosaves. */
interface BoardSource {
    pgn?: string;
    fen?: string;
}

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
    const router = useRouter();
    const { user, status: authStatus } = useAuth();
    const searchParams = useSearchParams();
    const request = useRequest<OpeningRepertoireResponse>();
    const [repertoire, setRepertoire] = useState<OpeningRepertoire | undefined>();
    const [accessRole, setAccessRole] = useState<OpeningCallerRole | undefined>();
    const [colorCap, setColorCap] = useState<number | null>(null);
    const [colorMoveCount, setColorMoveCount] = useState(0);
    const [shareOpen, setShareOpen] = useState(searchParams.get('mode') === 'share');
    const [deleteOpen, setDeleteOpen] = useState(false);
    /** Stable PgnBoard input — only set on load; autosave / from-course must not remount. */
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
        load.then((resp) => {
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
        }).catch((err) => request.onFailure(err));
    }, [api, owner, id, user, authStatus, request]);

    const canEdit =
        accessRole === OpeningCallerRole.enum.OWNER || accessRole === OpeningCallerRole.enum.EDITOR;
    const isOwner = accessRole === OpeningCallerRole.enum.OWNER;

    /** Metadata-only updates (autosave, dismiss gaps, share) — do not touch boardSource. */
    const onRepertoireMetaUpdated = (next: OpeningRepertoire, chess?: Chess) => {
        setRepertoire(next);
        if (user) {
            upsertCachedOpeningRepertoire(user.username, next, chess);
        }
    };

    const onAutosaved = (
        data: {
            repertoire: OpeningRepertoire;
            colorMoveCount: number;
            colorCap: number | null;
        },
        chess?: Chess,
    ) => {
        onRepertoireMetaUpdated(data.repertoire, chess);
        setColorMoveCount(data.colorMoveCount);
        setColorCap(data.colorCap);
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
                    onBudgetUpdated={({ colorMoveCount: nextCount, colorCap: nextCap }) => {
                        setColorMoveCount(nextCount);
                        setColorCap(nextCap);
                    }}
                    fetchExplorerMoves={fetchExplorerMoves}
                    colorMoveCount={colorMoveCount}
                    colorCap={colorCap}
                    accessRole={accessRole}
                    isOwner={isOwner}
                    onShare={() => setShareOpen(true)}
                    onDelete={() => setDeleteOpen(true)}
                />
            ),
        };
    }, [repertoire, fetchExplorerMoves, colorMoveCount, colorCap, accessRole, isOwner]);

    const underboardTabs = useMemo(() => {
        if (!repertoireTab) {
            return leftTabs;
        }
        return [repertoireTab, ...leftTabs];
    }, [leftTabs, repertoireTab]);

    const hasTrainingPlan = Boolean(repertoire?.trainingPlan);
    // Stable so the board does not re-initialize on every render. A response repertoire starts
    // with white's first move already played, so open the board after it.
    const onBoardInitialize = useCallback(
        (_: BoardApi, chess: Chess) => {
            const [first] = chess.history();
            if (hasTrainingPlan && first && !first.next) {
                chess.seek(first);
            }
        },
        [hasTrainingPlan],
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
    // boardSource is frozen after load so autosave response PGN does not remount/seek(null).
    if (!boardSource) {
        return <LoadingPage />;
    }
    const boardPgn = boardSource.pgn;
    const boardFen = boardSource.fen;

    return (
        <Box sx={{ pt: 2, pb: { xs: 4, md: 0 }, px: { xs: 1, md: 2 } }}>
            <RequestSnackbar request={request} />

            <PgnErrorBoundary pgn={boardPgn}>
                <GameContext.Provider value={gameContext}>
                    <PgnBoard
                        allowPanelHiding
                        key={`${owner}/${id}`}
                        pgn={boardPgn}
                        fen={boardFen}
                        underboardTabs={underboardTabs}
                        rightTabs={rightTabs}
                        sidePanelTabs={editorTabs}
                        initialUnderboardTab={openCover ? 'repertoire' : undefined}
                        onInitialize={onBoardInitialize}
                        allowMoveDeletion={canEdit}
                        allowDeleteBefore={canEdit}
                        disableEngine={!canEdit}
                        startOrientation={repertoire.color}
                        showPlayerHeaders={false}
                        slotProps={{
                            pgnText: {
                                collapseDeepVariations: (repertoire.moveCount ?? 0) >= 200,
                            },
                        }}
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

            {isOwner && repertoire.trainingPlan && <RepertoireTimeLogger repertoire={repertoire} />}

            {isOwner && (
                <ShareInviteModal
                    repertoire={repertoire}
                    open={shareOpen}
                    onClose={() => setShareOpen(false)}
                    onUpdated={onRepertoireMetaUpdated}
                    requiresUpsell={colorCap !== null}
                />
            )}
            {isOwner && (
                <DeleteRepertoireDialog
                    open={deleteOpen}
                    repertoire={repertoire}
                    onClose={() => setDeleteOpen(false)}
                    onDeleted={() => {
                        setDeleteOpen(false);
                        router.push('/openings');
                    }}
                />
            )}
        </Box>
    );
}
