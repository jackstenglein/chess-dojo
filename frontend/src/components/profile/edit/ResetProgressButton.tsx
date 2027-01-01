import { EventType, trackEvent } from '@/analytics/events';
import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import WarningIcon from '@mui/icons-material/Warning';
import {
    Alert,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
    TextField,
} from '@mui/material';
import { useState } from 'react';

const REQUIRED_CONFIRM_TEXT = 'confirm';

export function ResetProgressButton() {
    const [open, setOpen] = useState(false);

    return (
        <>
            <Alert
                severity='warning'
                variant='outlined'
                icon={<WarningIcon />}
                sx={{
                    alignItems: { xs: 'flex-start', sm: 'center' },
                    flexDirection: { xs: 'column', sm: 'row' },
                    '& .MuiAlert-action': {
                        pt: { xs: 1, sm: 0 },
                        pl: { xs: 0, sm: 2 },
                        flexShrink: 0,
                    },
                }}
                action={
                    <Button
                        color='error'
                        data-testid='reset-progress-open-button'
                        onClick={() => setOpen(true)}
                        startIcon={<RestartAltIcon />}
                        sx={{ whiteSpace: 'nowrap' }}
                    >
                        Reset Progress
                    </Button>
                }
            >
                Clear your training plan progress for all cohorts. Use this if you are returning
                after a long break and want task progress to start at zero.
            </Alert>

            <ResetProgressDialog open={open} onClose={() => setOpen(false)} />
        </>
    );
}

/**
 * A dialog which asks the user to type "confirm" and then clears their training plan
 * progress for all cohorts. Activity history is kept.
 */
export function ResetProgressDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
    const api = useApi();
    const request = useRequest<string>();
    const [confirmText, setConfirmText] = useState('');

    const normalizedConfirmText = confirmText.trim().toLowerCase();
    const canReset = normalizedConfirmText === REQUIRED_CONFIRM_TEXT;

    const closeDialog = () => {
        if (request.isLoading()) {
            return;
        }
        setConfirmText('');
        request.reset();
        onClose();
    };

    const resetProgress = () => {
        if (!canReset || request.isLoading()) {
            return;
        }

        request.onStart();
        api.resetUserProgress(normalizedConfirmText)
            .then(() => {
                trackEvent(EventType.ResetProgress);
                request.onSuccess('Training plan progress reset');
                setConfirmText('');
                onClose();
            })
            .catch(request.onFailure);
    };

    return (
        <>
            <Dialog open={open} onClose={closeDialog}>
                <DialogTitle>Reset Training Plan Progress?</DialogTitle>
                <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <DialogContentText>
                        This will completely clear your training plan progress for all cohorts. Your
                        activity history, comments, custom tasks, ratings, and graduations will not
                        be deleted.
                    </DialogContentText>
                    <TextField
                        label='Type "confirm" to confirm'
                        value={confirmText}
                        onChange={(e) => setConfirmText(e.target.value.toLowerCase())}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                resetProgress();
                            }
                        }}
                        fullWidth
                        size='small'
                        autoComplete='off'
                    />
                </DialogContent>
                <DialogActions>
                    <Button disabled={request.isLoading()} onClick={closeDialog}>
                        Cancel
                    </Button>
                    <Button
                        color='error'
                        data-testid='reset-progress-confirm-button'
                        disabled={!canReset}
                        loading={request.isLoading()}
                        onClick={resetProgress}
                    >
                        Reset Progress
                    </Button>
                </DialogActions>
            </Dialog>

            <RequestSnackbar request={request} showSuccess />
        </>
    );
}
