'use client';

import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { useAuth } from '@/auth/Auth';
import {
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
    TextField,
} from '@mui/material';
import { useState } from 'react';
import { removeCachedOpeningRepertoire } from './openingRepertoireCache';

interface DeleteRepertoireDialogProps {
    open: boolean;
    repertoire: { owner: string; id: string; name: string } | null;
    onClose: () => void;
    onDeleted: () => void;
}

/**
 * Permanent-delete confirmation. The Delete button stays disabled until the user types "delete".
 */
export default function DeleteRepertoireDialog({
    open,
    repertoire,
    onClose,
    onDeleted,
}: DeleteRepertoireDialogProps) {
    const api = useApi();
    const { user } = useAuth();
    const request = useRequest();
    const [confirmText, setConfirmText] = useState('');

    const handleClose = () => {
        if (request.isLoading()) {
            return;
        }
        onClose();
        request.reset();
        setConfirmText('');
    };

    const onDelete = () => {
        if (!repertoire || confirmText.trim() !== 'delete') {
            return;
        }
        request.onStart();
        api.deleteOpening(repertoire.owner, repertoire.id)
            .then(() => {
                if (user) {
                    removeCachedOpeningRepertoire(user.username, repertoire.owner, repertoire.id);
                }
                request.onSuccess();
                setConfirmText('');
                onDeleted();
            })
            .catch((err) => request.onFailure(err));
    };

    return (
        <Dialog open={open} onClose={handleClose} fullWidth maxWidth='xs'>
            <DialogTitle>Delete repertoire?</DialogTitle>
            <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <RequestSnackbar request={request} />
                <DialogContentText>
                    Permanently delete “{repertoire?.name}”? This action is permanent and cannot be
                    undone.
                </DialogContentText>
                <TextField
                    label='Type "delete" to confirm'
                    value={confirmText}
                    onChange={(e) => setConfirmText(e.target.value.toLowerCase())}
                    fullWidth
                    size='small'
                    autoComplete='off'
                    autoFocus
                    slotProps={{ htmlInput: { 'data-testid': 'delete-repertoire-confirm-input' } }}
                />
            </DialogContent>
            <DialogActions>
                <Button disabled={request.isLoading()} onClick={handleClose}>
                    Cancel
                </Button>
                <Button
                    data-testid='delete-repertoire-confirm-button'
                    color='error'
                    variant='contained'
                    loading={request.isLoading()}
                    disabled={confirmText.trim() !== 'delete' || request.isLoading()}
                    onClick={onDelete}
                >
                    Delete
                </Button>
            </DialogActions>
        </Dialog>
    );
}
