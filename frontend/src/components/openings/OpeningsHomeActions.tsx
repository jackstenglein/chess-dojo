'use client';

import { EventType, trackEvent } from '@/analytics/events';
import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { Link } from '@/components/navigation/Link';
import { OpeningColor, OpeningRepertoireResponse } from '@/database/openings';
import { OrDivider } from '@/games/import/OrDivider';
import { useRouter } from '@/i18n/navigation';
import UpsellDialog, { RestrictedAction } from '@/upsell/UpsellDialog';
import { OpeningPgnMergeError } from '@jackstenglein/chess-dojo-common/src/openings/mergePgn';
import { Clear } from '@mui/icons-material';
import {
    Alert,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControl,
    IconButton,
    MenuItem,
    OutlinedInput,
    Stack,
    TextField,
} from '@mui/material';
import { isAxiosError } from 'axios';
import { useRef, useState } from 'react';
import { mergeImportedPgns } from './importPgn';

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
}

/**
 * Shared with me / Drill / New repertoire actions from the openings home page.
 * Owns the create dialog and upsell prompts so profile and /openings stay in sync.
 */
export default function OpeningsHomeActions({ onCreated }: OpeningsHomeActionsProps) {
    const api = useApi();
    const router = useRouter();
    const createRequest = useRequest();
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [createOpen, setCreateOpen] = useState(false);
    const [name, setName] = useState('');
    const [color, setColor] = useState<OpeningColor>('white');
    const [visibility, setVisibility] = useState<'public' | 'private'>('private');
    const [importing, setImporting] = useState(false);
    const [pgnText, setPgnText] = useState('');
    const [file, setFile] = useState<File>();
    const [pgnError, setPgnError] = useState('');
    const [upsellAction, setUpsellAction] = useState<string | null>(null);

    const resetCreateForm = () => {
        setName('');
        setColor('white');
        setVisibility('private');
        setImporting(false);
        setPgnText('');
        setFile(undefined);
        setPgnError('');
    };

    const closeCreateDialog = () => {
        setCreateOpen(false);
        resetCreateForm();
    };

    const onCreateFailure = (err: unknown) => {
        const message = openingsApiPublicMessage(err);
        if (message.toLowerCase().includes('budget') || message.toLowerCase().includes('cap')) {
            setUpsellAction(RestrictedAction.OpeningsMoveCap);
        }
        createRequest.onFailure(err);
    };

    const createRepertoire = (
        pgn?: string,
        importMeta?: { games: number; method: 'file' | 'paste' },
    ) => {
        if (!name.trim()) {
            return;
        }
        createRequest.onStart();
        api.createOpening({
            name: name.trim(),
            color,
            active: true,
            visibility,
            ...(pgn ? { pgn } : {}),
        })
            .then((resp) => {
                trackEvent(EventType.CreateOpeningRepertoire, {
                    color,
                    visibility,
                });
                if (importMeta) {
                    trackEvent(EventType.OpeningImportPgn, importMeta);
                }
                createRequest.onSuccess();
                closeCreateDialog();
                onCreated?.(resp.data);
                router.push(`/openings/${resp.data.repertoire.owner}/${resp.data.repertoire.id}`);
            })
            .catch(onCreateFailure);
    };

    const onStartNew = () => {
        createRepertoire();
    };

    const onImportPgn = async () => {
        if (!importing) {
            setImporting(true);
            return;
        }
        if (!file && !pgnText.trim()) {
            setPgnError('Paste a PGN or upload a .pgn file.');
            return;
        }
        setPgnError('');
        try {
            const text = file ? await file.text() : pgnText;
            const { pgn, games } = mergeImportedPgns('', [text]);
            createRepertoire(pgn, { games, method: file ? 'file' : 'paste' });
        } catch (err) {
            if (err instanceof OpeningPgnMergeError) {
                setPgnError(err.message);
            } else {
                createRequest.onFailure(err);
            }
        }
    };

    const canSubmit = Boolean(name.trim()) && !createRequest.isLoading();
    const canImport = canSubmit && (!importing || Boolean(file) || Boolean(pgnText.trim()));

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

            <Dialog
                open={createOpen}
                onClose={closeCreateDialog}
                fullWidth
                maxWidth={importing ? 'sm' : 'xs'}
            >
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
                            <MenuItem value='private'>Private</MenuItem>
                            <MenuItem value='public'>Public</MenuItem>
                        </TextField>
                        {importing && (
                            <>
                                <FormControl error={!!pgnError} fullWidth>
                                    <OutlinedInput
                                        onClick={(e) => {
                                            e.preventDefault();
                                            fileInputRef.current?.click();
                                        }}
                                        value={file?.name ?? ''}
                                        placeholder='Select a .pgn file (multiple games are all merged)'
                                        fullWidth
                                        size='small'
                                        endAdornment={
                                            file ? (
                                                <IconButton
                                                    size='small'
                                                    aria-label='Clear file'
                                                    onClick={(e) => {
                                                        e.preventDefault();
                                                        e.stopPropagation();
                                                        setFile(undefined);
                                                    }}
                                                >
                                                    <Clear fontSize='inherit' />
                                                </IconButton>
                                            ) : undefined
                                        }
                                        sx={{ caretColor: 'transparent' }}
                                        inputProps={{ style: { cursor: 'pointer' } }}
                                    />
                                </FormControl>
                                <input
                                    ref={fileInputRef}
                                    type='file'
                                    hidden
                                    accept='.pgn,.txt'
                                    data-testid='create-import-pgn-file'
                                    onChange={(e) => {
                                        const picked = e.target.files?.[0];
                                        if (picked) {
                                            setFile(picked);
                                            setPgnText('');
                                            setPgnError('');
                                        }
                                        e.target.value = '';
                                    }}
                                />
                                <OrDivider />
                                <TextField
                                    label='Paste PGN'
                                    value={pgnText}
                                    onChange={(e) => {
                                        setPgnText(e.target.value);
                                        setFile(undefined);
                                        setPgnError('');
                                    }}
                                    multiline
                                    minRows={6}
                                    maxRows={6}
                                    fullWidth
                                    slotProps={{
                                        htmlInput: { 'data-testid': 'create-import-pgn-text' },
                                    }}
                                />
                                {pgnError && <Alert severity='error'>{pgnError}</Alert>}
                            </>
                        )}
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button onClick={closeCreateDialog}>Cancel</Button>
                    <Button onClick={onImportPgn} disabled={!canImport}>
                        Import PGN
                    </Button>
                    <Button variant='contained' onClick={onStartNew} disabled={!canSubmit}>
                        Start new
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
