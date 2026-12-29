import { EventType, trackEvent } from '@/analytics/events';
import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { useChess } from '@/board/pgn/PgnBoard';
import { SolitaireAfterPgnText } from '@/board/pgn/solitaire/SolitaireAfterPgnText';
import { CLASSICAL_GAMES_TASK_ID } from '@/components/profile/trainingPlan/suggestedTasks';
import useGame from '@/context/useGame';
import { Game } from '@/database/game';
import { formatTime } from '@/database/requirement';
import { useIsInMyGames } from '@/hooks/useIsInMyGames';
import { Chess } from '@jackstenglein/chess';
import { Check, EventAvailable } from '@mui/icons-material';
import {
    Alert,
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Stack,
    TextField,
} from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers-pro';
import { DateTime } from 'luxon';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { getGameDuration, isShortGame } from './gameDuration';
import { getGameDate, logPlayedGame } from './gameProgress';

/** Renders below the moves on the game page. */
export function GameAfterPgnText() {
    const { chess, solitaire } = useChess();
    const { game, isOwner } = useGame();
    const isInMyGames = useIsInMyGames(game, Boolean(isOwner));

    if (solitaire?.enabled) {
        return <SolitaireAfterPgnText />;
    }
    if (!game || !chess || !isInMyGames || isShortGame(chess)) {
        return null;
    }
    return <LogGameButton game={game} chess={chess} />;
}

/**
 * Logs the game as played to the user's training plan, on the game's date and with the time
 * from its clocks. Asks for whichever of the two is unknown.
 */
export function LogGameButton({ game, chess }: { game: Game; chess: Chess }) {
    const t = useTranslations('games.logGame');
    const tTime = useTranslations('common');
    const api = useApi();
    const request = useRequest<string>();
    const [logged, setLogged] = useState(false);
    const [dialog, setDialog] = useState<{
        date: DateTime | null;
        minutes?: number;
        maybeLogged?: boolean;
    }>();

    const onLog = (date: DateTime, minutes: number, force?: boolean) => {
        request.onStart();
        logPlayedGame({ api, game, date, minutes, force })
            .then((result) => {
                if (result === 'maybeLogged') {
                    request.reset();
                    setDialog({ date, minutes, maybeLogged: true });
                    return;
                }
                if (result === 'logged') {
                    trackEvent(EventType.UpdateProgress, {
                        requirement_id: CLASSICAL_GAMES_TASK_ID,
                        incremental_minutes: minutes,
                        source: 'log_game',
                    });
                }
                request.onSuccess(
                    result === 'logged'
                        ? t('loggedTime', { time: formatTime(minutes, tTime) })
                        : t('alreadyLogged'),
                );
                setLogged(true);
                setDialog(undefined);
            })
            .catch((err: unknown) => request.onFailure(err));
    };

    const onClick = () => {
        const date = getGameDate(chess.header().getRawValue('Date'));
        const duration = getGameDuration(chess);
        if (date && duration?.complete) {
            onLog(date, duration.minutes);
        } else {
            setDialog({ date, minutes: duration?.minutes });
        }
    };

    return (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 1.5 }}>
            <Button
                size='small'
                startIcon={logged ? <Check /> : <EventAvailable />}
                disabled={logged}
                loading={request.isLoading()}
                loadingPosition='start'
                onClick={onClick}
                data-testid='log-game-button'
            >
                {logged ? t('logged') : t('logGame')}
            </Button>

            {dialog && (
                <LogGameDialog
                    key={String(dialog.maybeLogged)}
                    initialDate={dialog.date}
                    initialMinutes={dialog.minutes}
                    maybeLogged={dialog.maybeLogged}
                    loading={request.isLoading()}
                    onClose={() => setDialog(undefined)}
                    onSubmit={(date, minutes) => onLog(date, minutes, dialog.maybeLogged)}
                />
            )}
            <RequestSnackbar request={request} showSuccess />
        </Box>
    );
}

function LogGameDialog({
    initialDate,
    initialMinutes,
    maybeLogged,
    loading,
    onClose,
    onSubmit,
}: {
    initialDate: DateTime | null;
    initialMinutes?: number;
    maybeLogged?: boolean;
    loading: boolean;
    onClose: () => void;
    onSubmit: (date: DateTime, minutes: number) => void;
}) {
    const t = useTranslations('games.logGame');
    const [date, setDate] = useState(initialDate);
    const [minutes, setMinutes] = useState(initialMinutes ? `${initialMinutes}` : '');
    const minutesNumber = parseInt(minutes);
    const isValid = date?.isValid && date <= DateTime.now() && minutesNumber > 0;

    return (
        <Dialog open onClose={loading ? undefined : onClose} maxWidth='xs' fullWidth>
            <DialogTitle>{t('logGame')}</DialogTitle>
            <DialogContent>
                <Stack spacing={2} sx={{ pt: 1 }}>
                    {maybeLogged && <Alert severity='warning'>{t('maybeLogged')}</Alert>}
                    <DatePicker
                        label={t('date')}
                        disableFuture
                        value={date}
                        onChange={setDate}
                        slotProps={{ textField: { fullWidth: true } }}
                    />
                    <TextField
                        label={t('minutes')}
                        value={minutes}
                        onChange={(e) => setMinutes(e.target.value.replace(/\D/g, '').slice(0, 3))}
                        slotProps={{ htmlInput: { inputMode: 'numeric' } }}
                    />
                </Stack>
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose} disabled={loading}>
                    {t('cancel')}
                </Button>
                <Button
                    disabled={!isValid}
                    loading={loading}
                    onClick={() => date && onSubmit(date, minutesNumber)}
                >
                    {t('log')}
                </Button>
            </DialogActions>
        </Dialog>
    );
}
