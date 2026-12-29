import { RequestSnackbar } from '@/api/Request';
import { useSaveReminder } from '@/games/time/useSaveReminder';
import { useUnsavedGame } from '@/hooks/useUnsavedGame';
import { CloudOff } from '@mui/icons-material';
import {
    Alert,
    Box,
    Button,
    IconButton,
    Snackbar,
    Stack,
    Tooltip,
    Typography,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import SaveGameDialog, { SaveGameDialogType } from './SaveGameDialog';

interface UnsavedGameBannerProps {
    dismissable?: boolean;
}

/**
 * Renders a banner notifying the user that the current analysis is unsaved. The banner
 * can be optionally dismissed and can open a dialog to save the game.
 */
export function UnsavedGameBanner({ dismissable }: UnsavedGameBannerProps) {
    const t = useTranslations('games.unsavedBanner');
    const {
        showDialog,
        setShowDialog,
        showBanner,
        setShowBanner,
        request,
        onSubmit,
        stagedGame,
        setStagedGame,
    } = useUnsavedGame();

    return (
        <>
            {showBanner && (
                <Alert
                    severity='warning'
                    variant='outlined'
                    action={
                        <Box>
                            {dismissable && (
                                <Button onClick={() => setShowBanner(false)}>{t('dismiss')}</Button>
                            )}
                            <Button onClick={() => setShowDialog(true)}>{t('save')}</Button>
                        </Box>
                    }
                >
                    <Stack
                        direction='row'
                        sx={{
                            alignItems: 'center',
                        }}
                    >
                        <Typography>{t('analysisNotSaved')}</Typography>
                    </Stack>
                </Alert>
            )}
            {showDialog && (
                <SaveGameDialog
                    type={SaveGameDialogType.Save}
                    open={showDialog}
                    title={t('saveAnalysis')}
                    loading={request.isLoading()}
                    onSubmit={onSubmit}
                    onClose={() => setShowDialog(false)}
                    createGameRequest={stagedGame}
                    setCreateGameRequest={setStagedGame}
                />
            )}
            <RequestSnackbar request={request} />
        </>
    );
}

/**
 * Renders an icon notifying the user that the current analysis is unsaved. When clicked,
 * a dialog opens to save the game. After a minute of work, a reminder to save is shown.
 */
export function UnsavedGameIcon() {
    const t = useTranslations('games.unsavedBanner');
    const { showDialog, setShowDialog, request, onSubmit, stagedGame, setStagedGame } =
        useUnsavedGame();
    const { showReminder, closeReminder } = useSaveReminder();

    return (
        <>
            <Snackbar
                open={showReminder && !showDialog}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
                data-testid='save-game-reminder'
            >
                <Alert
                    severity='info'
                    variant='filled'
                    action={
                        <>
                            <Button color='inherit' size='small' onClick={closeReminder}>
                                {t('dismiss')}
                            </Button>
                            <Button
                                color='inherit'
                                size='small'
                                onClick={() => {
                                    closeReminder();
                                    setShowDialog(true);
                                }}
                            >
                                {t('save')}
                            </Button>
                        </>
                    }
                >
                    {t('saveReminder')}
                </Alert>
            </Snackbar>
            <Tooltip title={t('analysisNotSaved')}>
                <IconButton onClick={() => setShowDialog(true)}>
                    <CloudOff color='error' />
                </IconButton>
            </Tooltip>

            {showDialog && (
                <SaveGameDialog
                    type={SaveGameDialogType.Save}
                    open={showDialog}
                    title={t('saveAnalysis')}
                    loading={request.isLoading()}
                    onSubmit={onSubmit}
                    onClose={() => setShowDialog(false)}
                    createGameRequest={stagedGame}
                    setCreateGameRequest={setStagedGame}
                />
            )}
            <RequestSnackbar request={request} />
        </>
    );
}
