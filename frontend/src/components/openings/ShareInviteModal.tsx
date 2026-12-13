'use client';

import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { getConfig } from '@/config';
import {
    OpeningAccessRole,
    OpeningRepertoire,
    OpeningVisibility,
} from '@/database/openings';
import { RatingSystem, User } from '@/database/user';
import UpsellDialog, { RestrictedAction } from '@/upsell/UpsellDialog';
import { Check, Link as LinkIcon } from '@mui/icons-material';
import {
    Alert,
    Autocomplete,
    Box,
    Button,
    debounce,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    IconButton,
    List,
    ListItem,
    ListItemText,
    MenuItem,
    Stack,
    TextField,
    Tooltip,
    Typography,
} from '@mui/material';
import { useMemo, useState } from 'react';

const roleOptions = [
    { role: OpeningAccessRole.VIEWER, label: 'Viewer', description: 'Read-only access' },
    {
        role: OpeningAccessRole.EDITOR,
        label: 'Editor',
        description: 'Edit moves, comments, and NAGs',
    },
];

interface ShareInviteModalProps {
    repertoire: OpeningRepertoire;
    open: boolean;
    onClose: () => void;
    onUpdated: (repertoire: OpeningRepertoire) => void;
    /** When true, show upsell instead of invite controls. */
    requiresUpsell?: boolean;
}

/**
 * Core+ username Viewer/Editor invites for a private (or public) repertoire.
 */
export default function ShareInviteModal({
    repertoire,
    open,
    onClose,
    onUpdated,
    requiresUpsell,
}: ShareInviteModalProps) {
    const api = useApi();
    const request = useRequest();
    const [copied, setCopied] = useState(false);
    const [options, setOptions] = useState<User[]>([]);
    const [inputValue, setInputValue] = useState('');
    const [addedUsers, setAddedUsers] = useState<User[]>([]);
    const [addedRole, setAddedRole] = useState<OpeningAccessRole>(OpeningAccessRole.VIEWER);
    const [editAccess, setEditAccess] = useState<Record<string, OpeningAccessRole | 'REMOVE'>>(
        () => ({ ...(repertoire.access || {}) }),
    );
    const [upsellOpen, setUpsellOpen] = useState(false);

    const newAccess = useMemo(() => {
        const next: Record<string, OpeningAccessRole> = {};
        for (const [username, role] of Object.entries(editAccess)) {
            if (role !== 'REMOVE') {
                next[username] = role;
            }
        }
        for (const user of addedUsers) {
            next[user.username] = addedRole;
        }
        return next;
    }, [editAccess, addedUsers, addedRole]);

    const searchUsers = useMemo(
        () =>
            debounce((query: string) => {
                if (!query.trim()) {
                    setOptions([]);
                    return;
                }
                api.searchUsers(query, [
                    'display',
                    'discord',
                    RatingSystem.Chesscom,
                    RatingSystem.Lichess,
                ])
                    .then((users) => setOptions(users))
                    .catch(() => setOptions([]));
            }, 400),
        [api],
    );

    const onCopyLink = async () => {
        await navigator.clipboard.writeText(
            `${getConfig().baseUrl}/openings/${repertoire.owner}/${repertoire.id}`,
        );
        setCopied(true);
        setTimeout(() => setCopied(false), 3000);
    };

    const onSave = () => {
        if (requiresUpsell) {
            setUpsellOpen(true);
            return;
        }
        request.onStart();
        api.shareOpening({
            owner: repertoire.owner,
            id: repertoire.id,
            access: newAccess,
        })
            .then((resp) => {
                onUpdated(resp.data.repertoire);
                request.onSuccess();
                onClose();
            })
            .catch((err) => request.onFailure(err));
    };

    return (
        <>
            <Dialog fullWidth open={open} onClose={onClose}>
                <DialogTitle>Share “{repertoire.name}”</DialogTitle>
                <DialogContent>
                    <RequestSnackbar request={request} />
                    {requiresUpsell && (
                        <Alert severity='info' sx={{ mb: 2 }}>
                            Username invites require Core+. Free users can still use a public share
                            link.
                        </Alert>
                    )}
                    <Stack direction='row' alignItems='center' spacing={1} sx={{ mb: 2 }}>
                        <Typography variant='body2' color='text.secondary' sx={{ flexGrow: 1 }}>
                            {repertoire.visibility === OpeningVisibility.public
                                ? 'Public link — anyone can view'
                                : 'Private — invitees only'}
                        </Typography>
                        <Tooltip title={copied ? 'Copied' : 'Copy link'}>
                            <IconButton onClick={onCopyLink}>
                                {copied ? <Check color='success' /> : <LinkIcon />}
                            </IconButton>
                        </Tooltip>
                    </Stack>

                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mb: 2 }}>
                        <Autocomplete
                            multiple
                            sx={{ flexGrow: 1 }}
                            options={options}
                            value={addedUsers}
                            onChange={(_, value) => setAddedUsers(value)}
                            inputValue={inputValue}
                            onInputChange={(_, value) => {
                                setInputValue(value);
                                searchUsers(value);
                            }}
                            getOptionLabel={(u) => u.displayName || u.username}
                            isOptionEqualToValue={(a, b) => a.username === b.username}
                            filterOptions={(x) => x}
                            renderInput={(params) => (
                                <TextField {...params} label='Add people' placeholder='Username' />
                            )}
                            disabled={requiresUpsell}
                        />
                        <TextField
                            select
                            label='Role'
                            value={addedRole}
                            onChange={(e) => setAddedRole(e.target.value as OpeningAccessRole)}
                            sx={{ minWidth: 140 }}
                            disabled={requiresUpsell}
                        >
                            {roleOptions.map((opt) => (
                                <MenuItem key={opt.role} value={opt.role}>
                                    {opt.label}
                                </MenuItem>
                            ))}
                        </TextField>
                    </Stack>

                    <List dense>
                        {Object.entries(editAccess).map(([username, role]) => (
                            <ListItem
                                key={username}
                                secondaryAction={
                                    <TextField
                                        select
                                        size='small'
                                        value={role}
                                        onChange={(e) =>
                                            setEditAccess((prev) => ({
                                                ...prev,
                                                [username]: e.target.value as
                                                    | OpeningAccessRole
                                                    | 'REMOVE',
                                            }))
                                        }
                                        disabled={requiresUpsell}
                                        sx={{ minWidth: 140 }}
                                    >
                                        {roleOptions.map((opt) => (
                                            <MenuItem key={opt.role} value={opt.role}>
                                                {opt.label}
                                            </MenuItem>
                                        ))}
                                        <MenuItem value='REMOVE'>Remove</MenuItem>
                                    </TextField>
                                }
                            >
                                <ListItemText primary={username} />
                            </ListItem>
                        ))}
                        {Object.keys(editAccess).length === 0 && (
                            <Box sx={{ py: 1 }}>
                                <Typography variant='body2' color='text.secondary'>
                                    No invitees yet.
                                </Typography>
                            </Box>
                        )}
                    </List>
                </DialogContent>
                <DialogActions>
                    <Button onClick={onClose}>Cancel</Button>
                    <Button variant='contained' onClick={onSave} disabled={request.isLoading()}>
                        {requiresUpsell ? 'Upgrade to invite' : 'Save'}
                    </Button>
                </DialogActions>
            </Dialog>
            <UpsellDialog
                open={upsellOpen}
                onClose={() => setUpsellOpen(false)}
                currentAction={RestrictedAction.OpeningsInvite}
            />
        </>
    );
}
