import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { useAuth } from '@/auth/Auth';
import useGame, { GameContext } from '@/context/useGame';
import LoadingPage from '@/loading/LoadingPage';
import { Chess, Event, EventType, Move, Observer } from '@jackstenglein/chess';
import { Color } from '@lichess-org/chessground/types';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useNavigationGuard } from 'next-navigation-guard';
import React, {
    createContext,
    forwardRef,
    RefObject,
    useCallback,
    useContext,
    useEffect,
    useImperativeHandle,
    useMemo,
    useRef,
    useState,
    type JSX,
} from 'react';
import { useLocalStorage } from 'usehooks-ts';
import { BoardApi, onMoveFunc } from '../Board';
import { InlineCommentProvider } from './InlineCommentEditor';
import ResizableContainer from './ResizableContainer';
import { UndoDeleteProvider } from './UndoDelete';
import {
    getUnsavedSuggestedVariationRoots,
    saveSuggestedVariation,
} from './boardTools/underboard/comments/suggestVariation';
import { AutoSaveVariations } from './boardTools/underboard/settings/ViewerSettings';
import { CoordinateSize } from './boardTools/underboard/settings/viewerSettingsConstants';
import { DefaultUnderboardTab, UnderboardTab } from './boardTools/underboard/underboardTabs';
import { ButtonProps as MoveButtonProps } from './pgnText/MoveButton';
import { CONTAINER_ID } from './resize';
import {
    SolitaireChessOptions,
    useSolitaireChess,
    UseSolitaireChessResponse,
} from './solitaire/useSolitaireChess';

export const BlockBoardKeyboardShortcuts = 'blockBoardKeyboardShortcuts';

interface ChessConfig {
    initKey?: string;
    allowMoveDeletion?: boolean;
    allowDeleteBefore?: boolean;
    disableTakebacks?: Color | 'both';
    disableNullMoves?: boolean;
    disableEngine?: boolean;
    /** The course sets the export policy. Standalone copies use the PGN's StudyExport header. */
    disableExport?: boolean;
    /** Hides full-game PGN copy, download and clone in legacy course modules. */
    disableGameCopy?: boolean;
    showElapsedMoveTimes?: boolean;
}

interface ChessContextType {
    chess?: Chess;
    board?: BoardApi;
    boardRef?: RefObject<HTMLDivElement | null>;
    config?: ChessConfig;
    toggleOrientation?: () => void;
    keydownMap?: React.RefObject<Record<string, boolean>>;
    slots?: PgnBoardSlots;
    slotProps?: PgnBoardSlotProps;
    orientation?: 'white' | 'black';
    solitaire?: UseSolitaireChessResponse;
    addEngineMoveRef?: React.RefObject<(() => void) | null>;
}

export const ChessContext = createContext<ChessContextType>({});

export function useChess() {
    return useContext(ChessContext);
}

export interface PgnBoardApi {
    getPgn: () => string;
    solitaire: {
        start: (move: Move | null, opts?: SolitaireChessOptions) => void;
        stop: () => void;
    };
    addObserver: (observer: Observer) => void;
    removeObserver: (observer: Observer) => void;
}

export interface PgnBoardSlots {
    moveButtonExtras?: React.JSXElementConstructor<MoveButtonProps>;
    /** Extra items at the end of the menu that opens when a move is right-clicked. */
    moveMenuItems?: React.JSXElementConstructor<{ move: Move; onClose: () => void }>;
    /** Shown above the engine and the PGN text, at the top of the PGN panel. */
    beforePgnText?: JSX.Element;
    afterPgnText?: JSX.Element;
    /** Rendered at the right end of the row under the board. */
    boardButtons?: JSX.Element;
    /** Pinned under the PGN text, outside its scrolling, so it is always in view. */
    pgnFooter?: JSX.Element;
    /** Shown over the middle of the PGN panel, halfway down it. It does not catch clicks. */
    overPgnText?: JSX.Element;
    /**
     * Shown under the board in BoardButtons, in the same place as the game owner's
     * StatusIcon (autosave cloud). Used when there is no Game (e.g. openings editor).
     */
    boardStatus?: JSX.Element;
}

export interface PgnBoardSlotProps {
    pgnText?: {
        hideResult?: boolean;
        /** Keep the result, but leave out the line above it. */
        hideResultDivider?: boolean;
    };
    board?: {
        onMove?: onMoveFunc;
        /** How big the coordinates are for someone who has not chosen. Standard if not given. */
        defaultCoordinateSize?: CoordinateSize;
    };
}

interface PgnBoardProps extends ChessConfig {
    allowPanelHiding?: boolean;
    underboardTabs: UnderboardTab[];
    initialUnderboardTab?: string;
    rightTabs?: UnderboardTab[];
    initialRightTab?: string;
    tabStorageKeyPrefix?: string;
    sidePanelTabs?: DefaultUnderboardTab[];
    /** Start with the board as big as the window allows, with narrower side panels. */
    largeBoard?: boolean;
    /** Size the right panel for reading commentary at this text size. */
    commentaryTextSize?: number;
    pgn?: string;
    fen?: string;
    showPlayerHeaders?: boolean;
    hideBoardButtons?: boolean;
    startOrientation?: Color;
    onInitialize?: (board: BoardApi, chess: Chess) => void;
    slots?: PgnBoardSlots;
    slotProps?: PgnBoardSlotProps;
}

const PgnBoard = forwardRef<PgnBoardApi, PgnBoardProps>(
    (
        {
            allowPanelHiding = false,
            underboardTabs,
            initialUnderboardTab,
            rightTabs,
            initialRightTab,
            tabStorageKeyPrefix,
            sidePanelTabs,
            largeBoard,
            commentaryTextSize,
            pgn,
            fen,
            showPlayerHeaders = true,
            hideBoardButtons,
            startOrientation = 'white',
            onInitialize: parentOnInitialize,
            initKey,
            allowMoveDeletion,
            allowDeleteBefore,
            disableTakebacks,
            disableNullMoves: disableNullMovesProp,
            disableEngine,
            disableExport,
            disableGameCopy,
            showElapsedMoveTimes,
            slots,
            slotProps,
        },
        ref,
    ) => {
        const t = useTranslations('games.unsavedNavigationGuard');
        const gameContext = useGame();
        const { game, onUpdateGame } = gameContext;
        const { user } = useAuth();
        const api = useApi();
        const [autoSaveVariations] = useLocalStorage<boolean>(
            AutoSaveVariations.key,
            AutoSaveVariations.default,
        );

        const autoSaveRequest = useRequest();
        useEffect(() => {
            if (!allowPanelHiding) return;
            const desktop = window.matchMedia('(min-width: 900px)');
            const bodyOverflow = document.body.style.overflow;
            const rootOverflow = document.documentElement.style.overflow;
            const update = () => {
                document.body.style.overflow = desktop.matches ? 'hidden' : bodyOverflow;
                document.documentElement.style.overflow = desktop.matches ? 'hidden' : rootOverflow;
            };
            update();
            desktop.addEventListener('change', update);
            return () => {
                desktop.removeEventListener('change', update);
                document.body.style.overflow = bodyOverflow;
                document.documentElement.style.overflow = rootOverflow;
            };
        }, [allowPanelHiding]);

        const [board, setBoard] = useState<BoardApi>();
        const [boardRef, setBoardRef] = useState<RefObject<HTMLDivElement | null>>();

        const disableNullMoves = disableNullMovesProp ?? !game;
        const [chess] = useState<Chess>(new Chess({ disableNullMoves }));
        const [hasUnsavedGameChanges, setHasUnsavedGameChanges] = useState(false);
        const [pendingGameNavigation, setPendingGameNavigation] = useState<{
            cohort: string;
            id: string;
        }>();
        const [orientation, setOrientation] = useState(game?.orientation || startOrientation);
        const keydownMap = useRef<Record<string, boolean>>({});
        const solitaire = useSolitaireChess(chess, board);
        const addEngineMoveRef = useRef<(() => void) | null>(null);

        const hasUnsavedSuggestedVariations = useCallback(() => {
            if (!game || !user || game.owner === user.username) {
                return false;
            }
            return getUnsavedSuggestedVariationRoots(user, chess).length > 0;
        }, [chess, game, user]);

        const hasUnsavedBoardChanges = useCallback(() => {
            return hasUnsavedGameChanges || hasUnsavedSuggestedVariations();
        }, [hasUnsavedGameChanges, hasUnsavedSuggestedVariations]);

        const navGuard = useNavigationGuard({
            enabled: hasUnsavedBoardChanges,
        });

        useEffect(() => {
            const handleBeforeUnload = (e: BeforeUnloadEvent) => {
                if (hasUnsavedBoardChanges()) {
                    e.preventDefault();
                }
            };

            window.addEventListener('beforeunload', handleBeforeUnload);
            return () => window.removeEventListener('beforeunload', handleBeforeUnload);
        }, [hasUnsavedBoardChanges]);

        const rejectNavigation = useCallback(() => {
            if (navGuard.active) {
                navGuard.reject();
            }
            setPendingGameNavigation(undefined);
        }, [navGuard]);

        const acceptNavigation = useCallback(() => {
            if (pendingGameNavigation) {
                const { cohort, id } = pendingGameNavigation;
                setPendingGameNavigation(undefined);
                gameContext.onNavigateToGame?.(cohort, id);
                return;
            }

            navGuard.accept();
        }, [gameContext, navGuard, pendingGameNavigation]);

        useEffect(() => {
            if ((navGuard.active || pendingGameNavigation) && !hasUnsavedBoardChanges()) {
                acceptNavigation();
            }
        }, [acceptNavigation, hasUnsavedBoardChanges, navGuard.active, pendingGameNavigation]);

        // Pages that manage their own saves can track unsaved board edits through this setter.
        const reportUnsaved = gameContext.setHasUnsavedGameChanges;
        useEffect(() => {
            reportUnsaved?.(hasUnsavedGameChanges);
        }, [reportUnsaved, hasUnsavedGameChanges]);
        const guardedGameContext = useMemo(
            () => ({
                ...gameContext,
                hasUnsavedGameChanges,
                setHasUnsavedGameChanges,
                onNavigateToGame: gameContext.onNavigateToGame
                    ? (cohort: string, id: string) => {
                          if (hasUnsavedBoardChanges()) {
                              setPendingGameNavigation({ cohort, id });
                              return;
                          }
                          gameContext.onNavigateToGame?.(cohort, id);
                      }
                    : undefined,
            }),
            [gameContext, hasUnsavedBoardChanges, hasUnsavedGameChanges],
        );

        const toggleOrientation = useCallback(() => {
            if (board) {
                board.toggleOrientation();
                setOrientation(board.state.orientation);
            }
        }, [board, setOrientation]);

        const chessContext = useMemo(
            () => ({
                chess,
                board,
                boardRef,
                config: {
                    initKey,
                    allowMoveDeletion,
                    allowDeleteBefore,
                    disableTakebacks,
                    disableEngine,
                    disableExport,
                    disableGameCopy,
                    showElapsedMoveTimes,
                },
                toggleOrientation,
                keydownMap,
                slots,
                slotProps: {
                    ...slotProps,
                    board: {
                        ...slotProps?.board,
                        onMove: slotProps?.board?.onMove
                            ? slotProps.board.onMove
                            : solitaire.enabled
                              ? solitaire.onMove
                              : undefined,
                    },
                },
                orientation,
                solitaire,
                addEngineMoveRef,
            }),
            [
                chess,
                board,
                boardRef,
                allowMoveDeletion,
                allowDeleteBefore,
                orientation,
                toggleOrientation,
                keydownMap,
                slots,
                slotProps,
                disableTakebacks,
                disableEngine,
                disableExport,
                disableGameCopy,
                initKey,
                showElapsedMoveTimes,
                solitaire,
                addEngineMoveRef,
            ],
        );

        const onInitialize = useCallback(
            (board: BoardApi, chess: Chess, boardRef: RefObject<HTMLDivElement | null>) => {
                parentOnInitialize?.(board, chess);
                setBoard(board);
                setBoardRef(boardRef);
            },
            [parentOnInitialize, setBoard],
        );

        // Board applies gameOrientation when it (re)initializes. This syncs the
        // context and handles an orientation change without a position change.
        const gameOrientation = game?.orientation || startOrientation || 'white';
        useEffect(() => {
            setOrientation(gameOrientation);
            if (board && gameOrientation !== board.state.orientation) {
                board.toggleOrientation();
            }
        }, [gameOrientation, board]);

        useEffect(() => {
            // eslint-disable-next-line react-hooks/immutability
            chess.disableNullMoves = disableNullMoves;
        }, [chess, disableNullMoves]);

        useEffect(() => {
            if (!chess || !autoSaveVariations || !user || !game || game.owner === user.username) {
                return;
            }

            const observer = {
                types: [EventType.NewVariation],
                handler: (event: Event) => {
                    if (event.type === EventType.NewVariation && event.move) {
                        saveSuggestedVariation(user, game, api, chess, event.move)
                            .then((response) => {
                                if (response?.game) {
                                    onUpdateGame?.(response.game);
                                }
                            })
                            .catch((err) => {
                                autoSaveRequest.onFailure(err);
                            });
                    }
                },
            };

            chess.addObserver(observer);
            return () => chess.removeObserver(observer);
        }, [chess, autoSaveVariations, user, game, api, onUpdateGame]);
        useImperativeHandle(ref, (): PgnBoardApi => {
            return {
                getPgn() {
                    return chess.renderPgn() || '';
                },
                solitaire: {
                    start: solitaire.start,
                    stop: solitaire.stop,
                },
                addObserver(observer: Observer) {
                    chess.addObserver(observer);
                },
                removeObserver(observer: Observer) {
                    chess.removeObserver(observer);
                },
            };
        }, [chess, solitaire.start, solitaire.stop]);

        return (
            <Box
                id={CONTAINER_ID}
                sx={{
                    gridArea: 'pgn',
                    width: 1,
                    maxWidth: 1,
                    overflowX: 'clip',
                    overflowY: chess ? undefined : 'hidden',
                }}
            >
                {(!chess || (!pgn && !fen)) && (
                    <LoadingPage disableShrink sx={{ position: 'absolute', width: 1 }} />
                )}

                {(pgn || fen) && (
                    <ChessContext.Provider value={chessContext}>
                        <RequestSnackbar request={autoSaveRequest} />
                        <GameContext.Provider value={guardedGameContext}>
                            <InlineCommentProvider>
                                <UndoDeleteProvider>
                                    <ResizableContainer
                                        {...{
                                            allowPanelHiding,
                                            underboardTabs,
                                            initialUnderboardTab,
                                            rightTabs,
                                            initialRightTab,
                                            tabStorageKeyPrefix,
                                            sidePanelTabs,
                                            largeBoard,
                                            commentaryTextSize,
                                            showPlayerHeaders,
                                            pgn,
                                            fen,
                                            startOrientation: gameOrientation,
                                            onInitialize,
                                            hideBoardButtons,
                                        }}
                                    />
                                </UndoDeleteProvider>
                            </InlineCommentProvider>
                        </GameContext.Provider>
                    </ChessContext.Provider>
                )}

                <Dialog
                    data-testid='unsaved-board-nav-guard'
                    open={navGuard.active || Boolean(pendingGameNavigation)}
                    onClose={rejectNavigation}
                >
                    <DialogTitle>{t('title')}</DialogTitle>
                    <DialogContent>
                        {hasUnsavedGameChanges
                            ? t('gameWarning')
                            : hasUnsavedSuggestedVariations()
                              ? t('suggestedVariationWarning')
                              : null}
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={rejectNavigation}>{t('cancel')}</Button>
                        <Button color='error' onClick={acceptNavigation}>
                            {t('leave')}
                        </Button>
                    </DialogActions>
                </Dialog>
            </Box>
        );
    },
);
PgnBoard.displayName = 'PgnBoard';

export default PgnBoard;
