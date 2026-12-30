import { RequestSnackbar } from '@/api/Request';
import { useAuth } from '@/auth/Auth';
import {
    EditableGameInfo,
    EMPTY_GAME_INFO,
    getChangedHeaders,
    readGameInfo,
} from '@/games/edit/gameInfo';
import { GameInfoFields } from '@/games/edit/GameInfoFields';
import { OnlineGameForm } from '@/games/import/OnlineGameForm';
import { PGNForm } from '@/games/import/PGNForm';
import { setUnsavedTime } from '@/games/time/annotationTimeStore';
import useSaveGame from '@/hooks/useSaveGame';
import { Chess } from '@jackstenglein/chess';
import { MY_GAMES_DIRECTORY_ID } from '@jackstenglein/chess-dojo-common/src/database/directory';
import {
    CreateGameRequest,
    GameImportTypes,
} from '@jackstenglein/chess-dojo-common/src/database/game';
import { cleanupPgn, splitPgns } from '@jackstenglein/chess-dojo-common/src/pgn/pgn';
import {
    Add,
    AddCircle,
    CreateNewFolder,
    EditNote,
    Language,
    UploadFile,
} from '@mui/icons-material';
import {
    Button,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    IconButton,
    ListItemIcon,
    Menu,
    MenuItem,
    Stack,
    Tooltip,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { dailyPrimaryButtonSx } from './daily/DailyCard';
import { ANNOTATE_GAMES_TASK_ID, CLASSICAL_GAMES_TASK_ID } from './suggestedTasks';

/** A game the user imported into the form. */
interface ImportedGame {
    /** The request to create the game, as imported. */
    request: CreateGameRequest;
    /** The game's PGN. */
    pgnText: string;
    /** The info found in the PGN. */
    info: EditableGameInfo;
    /** The number of full moves in the game. */
    moves: number;
}

/**
 * Reads the info of the given PGN. Throws an error if the PGN is invalid.
 * @param pgnText The PGN to read.
 */
export function parseGame(pgnText: string): Omit<ImportedGame, 'request'> {
    const chess = new Chess({ pgn: pgnText });
    return {
        pgnText,
        info: readGameInfo(chess),
        moves: Math.ceil(chess.history().length / 2),
    };
}

/**
 * Returns the PGN of the game to create. Headers that the user did not change are kept as they
 * were imported.
 * @param info The info the user filled in.
 * @param imported The imported game, if any. Without one, the game has no moves.
 */
export function newGamePgn(
    info: EditableGameInfo,
    imported?: Pick<ImportedGame, 'info' | 'pgnText'>,
): string {
    const chess = imported ? new Chess({ pgn: imported.pgnText }) : new Chess();
    if (!chess.header().getRawValue('Result')) {
        // The backend rejects a PGN without any headers.
        chess.setHeader('Result', '*');
    }
    const headers = getChangedHeaders(info, imported?.info ?? EMPTY_GAME_INFO);
    for (const [name, value] of Object.entries(headers)) {
        chess.setHeader(name, value);
    }
    return chess.renderPgn();
}

/** Whether adding a game is the main way to log the task. */
export function isAddGameTask(taskId: string): boolean {
    return taskId === CLASSICAL_GAMES_TASK_ID || taskId === ANNOTATE_GAMES_TASK_ID;
}

/**
 * Adds a game to a task: either creates it in My Games and opens it, where it is saved and logged
 * automatically, or logs the task by hand.
 * @param taskId The task to add the game to.
 * @param variant Whether to render the main button of a daily card or an icon.
 * @param onLogManually Opens the dialog to log the task by hand.
 */
export function AddNewGameButton({
    taskId,
    variant,
    onLogManually,
}: {
    taskId: string;
    variant: 'button' | 'icon';
    onLogManually: () => void;
}) {
    const t = useTranslations('profile.trainingPlan.addGame');
    const [anchor, setAnchor] = useState<HTMLElement>();
    const [open, setOpen] = useState(false);

    const onSelect = (action: () => void) => () => {
        setAnchor(undefined);
        action();
    };

    return (
        <>
            {variant === 'button' ? (
                <Button
                    size='small'
                    variant='contained'
                    disableElevation
                    startIcon={<Add />}
                    aria-haspopup='menu'
                    onClick={(e) => setAnchor(e.currentTarget)}
                    sx={dailyPrimaryButtonSx}
                    data-testid='add-game-button'
                >
                    {t('addNewGame')}
                </Button>
            ) : (
                <Tooltip title={t('addNewGame')}>
                    <IconButton
                        aria-label={t('addNewGame')}
                        aria-haspopup='menu'
                        onClick={(e) => setAnchor(e.currentTarget)}
                        data-testid='add-game-button'
                    >
                        <AddCircle color='primary' />
                    </IconButton>
                </Tooltip>
            )}
            <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(undefined)}>
                <MenuItem onClick={onSelect(() => setOpen(true))}>
                    <ListItemIcon>
                        <CreateNewFolder fontSize='small' />
                    </ListItemIcon>
                    {t('addToMyGames')}
                </MenuItem>
                <MenuItem onClick={onSelect(onLogManually)}>
                    <ListItemIcon>
                        <EditNote fontSize='small' />
                    </ListItemIcon>
                    {t('logManually')}
                </MenuItem>
            </Menu>
            {open && (
                <NewGameDialog
                    isAnnotating={taskId === ANNOTATE_GAMES_TASK_ID}
                    onClose={() => setOpen(false)}
                />
            )}
        </>
    );
}

function NewGameDialog({ isAnnotating, onClose }: { isAnnotating: boolean; onClose: () => void }) {
    const t = useTranslations('profile.trainingPlan.addGame');
    const tImport = useTranslations('games.import.page');
    const tGame = useTranslations('games.listItem');
    const { user } = useAuth();
    const { createGame, request } = useSaveGame();
    const [info, setInfo] = useState({ ...EMPTY_GAME_INFO, white: user?.displayName ?? '' });
    const [importDialog, setImportDialog] = useState<'pgn' | 'online'>();
    const [imported, setImported] = useState<ImportedGame>();
    // Kept until the game page opens, which can take a moment after the game is created.
    const [loading, setLoading] = useState(false);

    const update = (values: Partial<EditableGameInfo>) => setInfo((old) => ({ ...old, ...values }));

    const directory = { owner: user?.username ?? '', id: MY_GAMES_DIRECTORY_ID };

    const onImport = async (req: CreateGameRequest) => {
        const pgns = splitPgns(req.pgnText ?? '');
        if (pgns.length !== 1) {
            // A Lichess study or several games: there is no single game to fill in.
            if (await createGame({ ...req, directory })) {
                onClose();
            }
            return;
        }
        try {
            const game = parseGame(cleanupPgn(pgns[0]));
            const hasPlayer = game.info.white || game.info.black;
            setImported({ ...game, request: req });
            // What the PGN does not say stays as the user filled it in.
            setInfo((old) => ({
                white: hasPlayer ? game.info.white : old.white,
                black: hasPlayer ? game.info.black : old.black,
                tournament: game.info.tournament || old.tournament,
                date: game.info.date ?? old.date,
                minutes: game.info.minutes || old.minutes,
                increment: game.info.minutes ? game.info.increment : old.increment,
            }));
            setImportDialog(undefined);
            request.reset();
        } catch {
            request.onFailure({ message: tImport('invalidPgn') });
        }
    };

    const onNext = async () => {
        if (!user) {
            return;
        }
        setLoading(true);
        if (isAnnotating) {
            // The user is here to annotate, so the time counts from the start.
            setUnsavedTime({ ms: 0, edited: true });
        }
        const created = await createGame({
            ...(imported?.request ?? { type: GameImportTypes.manual }),
            pgnText: newGamePgn(info, imported),
            directory,
        });
        if (!created) {
            setUnsavedTime(undefined);
            setLoading(false);
        }
    };

    return (
        <Dialog open onClose={loading ? undefined : onClose} maxWidth='xs' fullWidth>
            <DialogTitle>{t('title')}</DialogTitle>
            <DialogContent>
                <Stack spacing={2} sx={{ pt: 1 }}>
                    {imported ? (
                        <Chip
                            icon={<UploadFile />}
                            label={tGame('moves', { count: imported.moves })}
                            onDelete={loading ? undefined : () => setImported(undefined)}
                            sx={{ alignSelf: 'start' }}
                            data-testid='imported-game'
                        />
                    ) : (
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                            <Button
                                fullWidth
                                variant='outlined'
                                startIcon={<UploadFile />}
                                onClick={() => setImportDialog('pgn')}
                            >
                                PGN
                            </Button>
                            <Button
                                fullWidth
                                variant='outlined'
                                startIcon={<Language />}
                                onClick={() => setImportDialog('online')}
                                sx={{ textTransform: 'none', whiteSpace: 'nowrap' }}
                            >
                                Chess.com / Lichess
                            </Button>
                        </Stack>
                    )}
                    <GameInfoFields autoFocus info={info} onChange={update} />
                </Stack>
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose} disabled={loading}>
                    {t('cancel')}
                </Button>
                <Button variant='contained' onClick={() => void onNext()} loading={loading}>
                    {t('next')}
                </Button>
            </DialogActions>
            <RequestSnackbar request={request} />

            <Dialog
                open={Boolean(importDialog)}
                onClose={() => setImportDialog(undefined)}
                fullWidth
                scroll='body'
            >
                {importDialog === 'pgn' && (
                    <PGNForm
                        loading={request.isLoading()}
                        onSubmit={(req) => void onImport(req)}
                        onClose={() => setImportDialog(undefined)}
                    />
                )}
                {importDialog === 'online' && (
                    <OnlineGameForm
                        loading={request.isLoading()}
                        onSubmit={(req) => void onImport(req)}
                        onClose={() => setImportDialog(undefined)}
                    />
                )}
            </Dialog>
        </Dialog>
    );
}
