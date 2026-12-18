'use client';

import { EventType, trackEvent } from '@/analytics/events';
import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { useAuth } from '@/auth/Auth';
import { Game } from '@/database/game';
import { OpeningColor, OpeningRepertoireSummary } from '@/database/openings';
import {
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    List,
    ListItemButton,
    ListItemText,
    Stack,
    Typography,
} from '@mui/material';
import { useEffect, useMemo, useState } from 'react';
import { upsertCachedOpeningRepertoire } from './openingRepertoireCache';

interface AddFromGameSheetProps {
    open: boolean;
    onClose: () => void;
    game: Game;
    throughPly: number;
    previewSans: string[];
    color: OpeningColor;
    onAdded?: () => void;
}

/**
 * Mandatory repertoire picker with SAN preview through the clicked ply.
 */
export default function AddFromGameSheet({
    open,
    onClose,
    game,
    throughPly,
    previewSans,
    color,
    onAdded,
}: AddFromGameSheetProps) {
    const api = useApi();
    const { user } = useAuth();
    const listRequest = useRequest<OpeningRepertoireSummary[]>();
    const saveRequest = useRequest();
    const [selected, setSelected] = useState<OpeningRepertoireSummary | null>(null);

    useEffect(() => {
        if (!open) {
            return;
        }
        listRequest.onStart();
        api.listOpenings(color)
            .then((resp) => listRequest.onSuccess(resp.data.repertoires))
            .catch((err) => listRequest.onFailure(err));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, color]);

    const options = listRequest.data ?? [];
    const previewText = useMemo(() => previewSans.join(' '), [previewSans]);

    const onConfirm = () => {
        if (!selected) {
            return;
        }
        saveRequest.onStart();
        api.fromGame({
            targetOwner: selected.owner,
            targetId: selected.id,
            game: { cohort: game.cohort, id: game.id },
            throughPly,
            color,
            previewSans,
        })
            .then((resp) => {
                trackEvent(EventType.OpeningAddFromGame, {
                    throughPly,
                    color,
                    targetId: selected.id,
                });
                if (user) {
                    upsertCachedOpeningRepertoire(user.username, resp.data.repertoire);
                }
                saveRequest.onSuccess();
                onAdded?.();
                onClose();
            })
            .catch((err) => saveRequest.onFailure(err));
    };

    return (
        <Dialog open={open} onClose={onClose} fullWidth maxWidth='sm'>
            <DialogTitle>Add to repertoire</DialogTitle>
            <DialogContent>
                <RequestSnackbar request={listRequest} />
                <RequestSnackbar request={saveRequest} />
                <Stack spacing={2} sx={{ mt: 1 }}>
                    <Typography variant='body2' color='text.secondary'>
                        Moves through ply {throughPly} will be added. Choose a destination
                        repertoire ({color}).
                    </Typography>
                    <Typography
                        component='pre'
                        sx={{ p: 1.5, bgcolor: 'action.hover', borderRadius: 1, fontSize: 13 }}
                    >
                        {previewText || '(no moves)'}
                    </Typography>
                    <List dense>
                        {options.map((rep) => (
                            <ListItemButton
                                key={rep.id}
                                selected={selected?.id === rep.id}
                                onClick={() => setSelected(rep)}
                            >
                                <ListItemText
                                    primary={rep.name}
                                    secondary={`${rep.moveCount} moves · ${rep.visibility}`}
                                />
                            </ListItemButton>
                        ))}
                    </List>
                    {options.length === 0 && (
                        <Typography color='text.secondary'>
                            No {color} repertoires yet. Create one under Openings first.
                        </Typography>
                    )}
                </Stack>
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose}>Cancel</Button>
                <Button
                    variant='contained'
                    onClick={onConfirm}
                    disabled={!selected || saveRequest.isLoading()}
                >
                    Add moves
                </Button>
            </DialogActions>
        </Dialog>
    );
}
