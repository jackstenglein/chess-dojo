import { parsePgnDate, stripTagValue, toPgnDate } from '@/api/gameApi';
import { RequestSnackbar } from '@/api/Request';
import { useAuth } from '@/auth/Auth';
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
import { EditNote, Language, SwapHoriz, UploadFile } from '@mui/icons-material';
import {
    Button,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    IconButton,
    Stack,
    TextField,
    Tooltip,
} from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers-pro';
import { DateTime } from 'luxon';
import { useTranslations } from 'next-intl';
import { KeyboardEvent, useRef, useState } from 'react';
import { dailyPrimaryButtonSx } from './daily/DailyCard';

/** What the user can fill in before annotating a new game. All of it is optional. */
export interface NewGameInfo {
    white: string;
    black: string;
    tournament: string;
    date: DateTime | null;
    minutes: string;
    increment: string;
}

const EMPTY_INFO: NewGameInfo = {
    white: '',
    black: '',
    tournament: '',
    date: null,
    minutes: '',
    increment: '',
};

/** A game the user imported into the form. */
interface ImportedGame {
    /** The request to create the game, as imported. */
    request: CreateGameRequest;
    /** The game's PGN. */
    pgnText: string;
    /** The info found in the PGN. */
    info: NewGameInfo;
    /** The number of full moves in the game. */
    moves: number;
}

/**
 * Reads the info of the given PGN. Throws an error if the PGN is invalid.
 * @param pgnText The PGN to read.
 */
export function parseGame(pgnText: string): Omit<ImportedGame, 'request'> {
    const chess = new Chess({ pgn: pgnText });
    const { tags } = chess.header();
    const timeControl = /^(\d+)(?:\+(\d+))?$/.exec(chess.header().getRawValue('TimeControl') ?? '');
    const seconds = parseInt(timeControl?.[1] ?? '0');
    const hasMinutes = seconds > 0 && seconds % 60 === 0;
    return {
        pgnText,
        info: {
            white: stripTagValue(tags.White),
            black: stripTagValue(tags.Black),
            tournament: stripTagValue(tags.Event),
            date: parsePgnDate(chess.header().getRawValue('Date')),
            minutes: hasMinutes ? `${seconds / 60}` : '',
            increment: hasMinutes ? (timeControl?.[2] ?? '') : '',
        },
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
    info: NewGameInfo,
    imported?: Pick<ImportedGame, 'info' | 'pgnText'>,
): string {
    const chess = imported ? new Chess({ pgn: imported.pgnText }) : new Chess();
    const old = imported?.info ?? EMPTY_INFO;
    if (!chess.header().getRawValue('Result')) {
        // The backend rejects a PGN without any headers.
        chess.setHeader('Result', '*');
    }
    if (info.white.trim() !== old.white) {
        chess.setHeader('White', info.white.trim());
    }
    if (info.black.trim() !== old.black) {
        chess.setHeader('Black', info.black.trim());
    }
    if (info.tournament.trim() !== old.tournament) {
        chess.setHeader('Event', info.tournament.trim());
    }
    const date = info.date?.isValid ? toPgnDate(info.date) : '';
    if (date !== (old.date ? toPgnDate(old.date) : '')) {
        chess.setHeader('Date', date ?? '');
    }
    if (info.minutes !== old.minutes || info.increment !== old.increment) {
        const seconds = 60 * (parseInt(info.minutes) || 0);
        const increment = parseInt(info.increment) || 0;
        chess.setHeader(
            'TimeControl',
            seconds ? (increment ? `${seconds}+${increment}` : `${seconds}`) : '',
        );
    }
    return chess.renderPgn();
}

/**
 * Starts annotating a new game: asks for its info, then creates it in My Games and opens it,
 * where it is saved and the time is logged automatically.
 * @param variant Whether to render the main button of a daily card or an icon.
 */
export function AnnotateGameButton({ variant }: { variant: 'button' | 'icon' }) {
    const t = useTranslations('profile.trainingPlan.annotateGame');
    const [open, setOpen] = useState(false);

    return (
        <>
            {variant === 'button' ? (
                <Button
                    size='small'
                    variant='contained'
                    disableElevation
                    startIcon={<EditNote />}
                    onClick={() => setOpen(true)}
                    sx={dailyPrimaryButtonSx}
                    data-testid='annotate-game-button'
                >
                    {t('annotate')}
                </Button>
            ) : (
                <Tooltip title={t('annotate')}>
                    <IconButton
                        aria-label={t('annotate')}
                        onClick={() => setOpen(true)}
                        data-testid='annotate-game-button'
                    >
                        <EditNote color='primary' />
                    </IconButton>
                </Tooltip>
            )}
            {open && <NewGameDialog onClose={() => setOpen(false)} />}
        </>
    );
}

function NewGameDialog({ onClose }: { onClose: () => void }) {
    const t = useTranslations('profile.trainingPlan.annotateGame');
    const tImport = useTranslations('games.import.page');
    const tGame = useTranslations('games.listItem');
    const { user } = useAuth();
    const { createGame, request } = useSaveGame();
    const [info, setInfo] = useState({ ...EMPTY_INFO, white: user?.displayName ?? '' });
    const [importDialog, setImportDialog] = useState<'pgn' | 'online'>();
    const [imported, setImported] = useState<ImportedGame>();
    const blackRef = useRef<HTMLInputElement>(null);
    // Kept until the game page opens, which can take a moment after the game is created.
    const [loading, setLoading] = useState<'skip' | 'start'>();

    const update = (values: Partial<NewGameInfo>) => setInfo((old) => ({ ...old, ...values }));
    const digits = (value: string) => value.replace(/\D/g, '').slice(0, 3);

    const onWhiteKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault();
            blackRef.current?.focus();
        }
    };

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

    const onStart = async (button: 'skip' | 'start') => {
        if (!user) {
            return;
        }
        setLoading(button);
        // The user is here to annotate, so the time counts from the start.
        setUnsavedTime({ ms: 0, edited: true });
        const created = await createGame({
            ...(imported?.request ?? { type: GameImportTypes.manual }),
            pgnText: newGamePgn(button === 'skip' ? EMPTY_INFO : info, imported),
            directory,
        });
        if (!created) {
            setUnsavedTime(undefined);
            setLoading(undefined);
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
                    <Stack direction='row' spacing={1} sx={{ alignItems: 'center' }}>
                        <Stack
                            direction={{ xs: 'column', sm: 'row' }}
                            spacing={{ xs: 2, sm: 1 }}
                            sx={{ flexGrow: 1 }}
                        >
                            <TextField
                                fullWidth
                                label={t('white')}
                                value={info.white}
                                onChange={(e) => update({ white: e.target.value })}
                                onKeyDown={onWhiteKeyDown}
                            />
                            <TextField
                                autoFocus
                                fullWidth
                                label={t('black')}
                                value={info.black}
                                onChange={(e) => update({ black: e.target.value })}
                                inputRef={blackRef}
                            />
                        </Stack>
                        <Tooltip title={t('swap')}>
                            <IconButton
                                aria-label={t('swap')}
                                onClick={() => update({ white: info.black, black: info.white })}
                            >
                                <SwapHoriz sx={{ rotate: { xs: '90deg', sm: '0deg' } }} />
                            </IconButton>
                        </Tooltip>
                    </Stack>
                    <TextField
                        label={t('tournament')}
                        value={info.tournament}
                        onChange={(e) => update({ tournament: e.target.value })}
                    />
                    <DatePicker
                        label={t('date')}
                        disableFuture
                        value={info.date}
                        onChange={(date) => update({ date })}
                        slotProps={{ textField: { fullWidth: true } }}
                    />
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 2, sm: 1 }}>
                        <TextField
                            fullWidth
                            label={t('minutes')}
                            value={info.minutes}
                            onChange={(e) => update({ minutes: digits(e.target.value) })}
                            slotProps={{ htmlInput: { inputMode: 'numeric' } }}
                        />
                        <TextField
                            fullWidth
                            label={t('increment')}
                            value={info.increment}
                            onChange={(e) => update({ increment: digits(e.target.value) })}
                            slotProps={{ htmlInput: { inputMode: 'numeric' } }}
                        />
                    </Stack>
                </Stack>
            </DialogContent>
            <DialogActions>
                {!imported && (
                    <Button
                        onClick={() => void onStart('skip')}
                        loading={loading === 'skip'}
                        disabled={Boolean(loading)}
                    >
                        {t('skip')}
                    </Button>
                )}
                <Button
                    variant='contained'
                    onClick={() => void onStart('start')}
                    loading={loading === 'start'}
                    disabled={Boolean(loading)}
                >
                    {t('start')}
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
