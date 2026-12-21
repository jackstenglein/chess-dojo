'use client';

import { EventType, trackEvent } from '@/analytics/events';
import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { useAuth } from '@/auth/Auth';
import { Link } from '@/components/navigation/Link';
import { OpeningColor, OpeningRepertoireResponse, moveCapForUser } from '@/database/openings';
import UpsellDialog, { RestrictedAction } from '@/upsell/UpsellDialog';
import {
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    MenuItem,
    Stack,
    TextField,
} from '@mui/material';
import { isAxiosError } from 'axios';
import { useMemo, useState } from 'react';

function openingsApiPublicMessage(err: unknown): string {
    if (!isAxiosError(err)) {
        return '';
    }
    const data: unknown = err.response?.data;
    if (!data || typeof data !== 'object') {
        return '';
    }
    const record = data as Record<string, unknown>;
    return typeof record.publicMessage === 'string' ? record.publicMessage : '';
}

export interface OpeningsHomeActionsProps {
    /** Called after a repertoire is created successfully. */
    onCreated?: (resp: OpeningRepertoireResponse) => void;
    /**
     * Per-color move caps used to gate private creation on the free tier.
     * Defaults to the entitlement cap for the signed-in user.
     */
    colorCaps?: { white: number | null; black: number | null };
}

/**
 * Shared with me / Drill / New repertoire actions from the openings home page.
 * Owns the create dialog and upsell prompts so profile and /openings stay in sync.
 */
export default function OpeningsHomeActions({ onCreated, colorCaps }: OpeningsHomeActionsProps) {
    const api = useApi();
    const { user } = useAuth();
    const createRequest = useRequest();
    const [createOpen, setCreateOpen] = useState(false);
    const [name, setName] = useState('');
    const [color, setColor] = useState<OpeningColor>('white');
    const [visibility, setVisibility] = useState<'public' | 'private'>('public');
    const [upsellAction, setUpsellAction] = useState<string | null>(null);

    const caps = useMemo(() => {
        if (colorCaps) {
            return colorCaps;
        }
        const cap = moveCapForUser(user);
        return { white: cap, black: cap };
    }, [colorCaps, user]);

    const onCreateFailure = (err: unknown) => {
        const message = openingsApiPublicMessage(err);
        if (message.toLowerCase().includes('budget') || message.toLowerCase().includes('cap')) {
            setUpsellAction(RestrictedAction.OpeningsMoveCap);
        } else if (message.toLowerCase().includes('private')) {
            setUpsellAction(RestrictedAction.OpeningsPrivate);
        }
        createRequest.onFailure(err);
    };

    const onCreate = () => {
        if (!name.trim()) {
            return;
        }
        if (visibility === 'private' && caps[color] !== null) {
            setUpsellAction(RestrictedAction.OpeningsPrivate);
            return;
        }
        createRequest.onStart();
        api.createOpening({ name: name.trim(), color, active: true, visibility })
            .then((resp) => {
                trackEvent(EventType.CreateOpeningRepertoire, {
                    color,
                    visibility,
                });
                createRequest.onSuccess();
                setCreateOpen(false);
                setName('');
                setVisibility('public');
                onCreated?.(resp.data);
            })
            .catch(onCreateFailure);
    };

    return (
        <>
            <RequestSnackbar request={createRequest} />
            <Stack direction='row' spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                <Button component={Link} href='/openings/shared' variant='outlined'>
                    Shared with me
                </Button>
                <Button component={Link} href='/openings/drill' variant='outlined'>
                    Drill
                </Button>
                <Button variant='contained' onClick={() => setCreateOpen(true)}>
                    New repertoire
                </Button>
            </Stack>

            <Dialog open={createOpen} onClose={() => setCreateOpen(false)} fullWidth maxWidth='xs'>
                <DialogTitle>New repertoire</DialogTitle>
                <DialogContent>
                    <Stack spacing={2} sx={{ mt: 1 }}>
                        <TextField
                            label='Name'
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            autoFocus
                            fullWidth
                        />
                        <TextField
                            select
                            label='Color'
                            value={color}
                            onChange={(e) => setColor(e.target.value as OpeningColor)}
                            fullWidth
                        >
                            <MenuItem value='white'>White</MenuItem>
                            <MenuItem value='black'>Black</MenuItem>
                        </TextField>
                        <TextField
                            select
                            label='Visibility'
                            value={visibility}
                            onChange={(e) => setVisibility(e.target.value as 'public' | 'private')}
                            fullWidth
                        >
                            <MenuItem value='public'>Public</MenuItem>
                            <MenuItem value='private'>Private (Core+)</MenuItem>
                        </TextField>
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setCreateOpen(false)}>Cancel</Button>
                    <Button
                        variant='contained'
                        onClick={onCreate}
                        disabled={!name.trim() || createRequest.isLoading()}
                    >
                        Create
                    </Button>
                </DialogActions>
            </Dialog>
            <UpsellDialog
                open={!!upsellAction}
                onClose={() => setUpsellAction(null)}
                currentAction={upsellAction ?? undefined}
            />
        </>
    );
}
