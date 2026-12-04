'use client';

import { RequestSnackbar, useRequest } from '@/api/Request';
import {
    createWhatsNewCard,
    deleteWhatsNewCard,
    listWhatsNewCards,
    updateWhatsNewCard,
    uploadWhatsNewImage,
} from '@/api/whatsNewApi';
import { Link } from '@/components/navigation/Link';
import { resizeImageForUpload } from '@/components/whatsNew/resizeImage';
import { invalidateWhatsNew } from '@/components/whatsNew/useWhatsNew';
import { WhatsNewCardItem } from '@/components/whatsNew/WhatsNewCardItem';
import LoadingPage from '@/loading/LoadingPage';
import {
    STARTER_PLAN_LINK,
    WHATS_NEW_DESCRIPTION_MAX,
    WHATS_NEW_TITLE_MAX,
    WhatsNewAction,
    WhatsNewActions,
    WhatsNewCard,
} from '@jackstenglein/chess-dojo-common/src/whatsNew/api';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import UploadIcon from '@mui/icons-material/Upload';
import {
    Box,
    Button,
    Card,
    CardContent,
    Chip,
    Container,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
    FormControlLabel,
    IconButton,
    MenuItem,
    Stack,
    Switch,
    TextField,
    Tooltip,
    Typography,
} from '@mui/material';
import { useCallback, useEffect, useState } from 'react';

interface Draft {
    action: WhatsNewAction;
    title: string;
    description: string;
    link: string;
    imageUrl: string;
    active: boolean;
}

const EMPTY_DRAFT: Draft = {
    action: WhatsNewActions.LINK,
    title: '',
    description: '',
    link: '',
    imageUrl: '',
    active: true,
};

/** Ready-made cards for features worth announcing. Admins can edit them before saving. */
const TEMPLATES: { label: string; draft: Draft }[] = [
    {
        label: 'Dojo Rush',
        draft: {
            ...EMPTY_DRAFT,
            title: 'New: Dojo Rush trainer',
            description:
                'Solve as many puzzles as you can against the clock, and track your best runs.',
            link: '/puzzles/rush',
        },
    },
    {
        label: 'Starter Plan',
        draft: {
            ...EMPTY_DRAFT,
            action: WhatsNewActions.START_STARTER_PLAN,
            title: 'Try the Dojo Starter Plan',
            description:
                'A short guided plan that shows how Dojo training works. Everything you have already done stays completed.',
            link: STARTER_PLAN_LINK,
        },
    },
];

function isValidLink(link: string) {
    return link.startsWith('/') || /^https?:\/\/\S+$/.test(link);
}

function isValidUrl(url: string) {
    try {
        new URL(url);
        return /^https?:/.test(url);
    } catch {
        return false;
    }
}

function toDraft(card: WhatsNewCard): Draft {
    return {
        action: card.action ?? WhatsNewActions.LINK,
        title: card.title,
        description: card.description,
        link: card.link,
        imageUrl: card.imageUrl ?? '',
        active: card.active,
    };
}

/** Lets admins create, edit, hide and delete the What's New cards shown in the navbar. */
export function AdminWhatsNewPage() {
    const listRequest = useRequest();
    const saveRequest = useRequest<string>();
    const uploadRequest = useRequest();
    const [cards, setCards] = useState<WhatsNewCard[]>();
    const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
    const [editingId, setEditingId] = useState<string>();
    const [toDelete, setToDelete] = useState<WhatsNewCard>();

    const fetchCards = useCallback(() => {
        listRequest.onStart();
        listWhatsNewCards(true)
            .then((res) => {
                setCards(res.data.cards);
                listRequest.onSuccess();
            })
            .catch((err) => listRequest.onFailure(err));
    }, [listRequest]);

    useEffect(() => {
        if (!listRequest.isSent()) {
            fetchCards();
        }
    }, [listRequest, fetchCards]);

    const isStarter = draft.action === WhatsNewActions.START_STARTER_PLAN;
    const titleError = draft.title.trim().length > WHATS_NEW_TITLE_MAX;
    const descriptionError = draft.description.trim().length > WHATS_NEW_DESCRIPTION_MAX;
    const linkError = !isStarter && draft.link.trim() !== '' && !isValidLink(draft.link.trim());
    const imageError = draft.imageUrl.trim() !== '' && !isValidUrl(draft.imageUrl.trim());
    const canSave =
        draft.title.trim() !== '' &&
        (isStarter || draft.link.trim() !== '') &&
        !titleError &&
        !descriptionError &&
        !linkError &&
        !imageError;

    const update = (fields: Partial<Draft>) => setDraft((d) => ({ ...d, ...fields }));

    const onUploadImage = async (file: File | undefined) => {
        if (!file) {
            return;
        }
        uploadRequest.onStart();
        try {
            const imageUrl = await uploadWhatsNewImage(await resizeImageForUpload(file));
            update({ imageUrl });
            uploadRequest.onSuccess();
        } catch (err) {
            uploadRequest.onFailure(err);
        }
    };

    const resetForm = () => {
        setDraft(EMPTY_DRAFT);
        setEditingId(undefined);
    };

    const replaceCard = (card: WhatsNewCard) =>
        setCards((prev) => {
            const rest = (prev ?? []).filter((c) => c.id !== card.id);
            return [...rest, card].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        });

    const onSave = async () => {
        const fields = {
            action: draft.action,
            title: draft.title.trim(),
            description: draft.description.trim(),
            link: isStarter ? STARTER_PLAN_LINK : draft.link.trim(),
            active: draft.active,
        };
        const imageUrl = draft.imageUrl.trim();

        saveRequest.onStart();
        try {
            if (editingId) {
                const res = await updateWhatsNewCard({
                    id: editingId,
                    ...fields,
                    imageUrl: imageUrl || null,
                });
                replaceCard(res.data);
                saveRequest.onSuccess('Card updated');
            } else {
                const res = await createWhatsNewCard({
                    ...fields,
                    imageUrl: imageUrl || undefined,
                });
                replaceCard(res.data);
                saveRequest.onSuccess('Card created');
            }
            invalidateWhatsNew();
            resetForm();
        } catch (err) {
            saveRequest.onFailure(err);
        }
    };

    const onToggleActive = async (card: WhatsNewCard) => {
        saveRequest.onStart();
        try {
            const res = await updateWhatsNewCard({ id: card.id, active: !card.active });
            replaceCard(res.data);
            invalidateWhatsNew();
            saveRequest.onSuccess(res.data.active ? 'Card shown' : 'Card hidden');
        } catch (err) {
            saveRequest.onFailure(err);
        }
    };

    const onDelete = async () => {
        if (!toDelete) {
            return;
        }
        const card = toDelete;
        setToDelete(undefined);
        saveRequest.onStart();
        try {
            await deleteWhatsNewCard(card.id);
            setCards((prev) => prev?.filter((c) => c.id !== card.id));
            if (editingId === card.id) {
                resetForm();
            }
            invalidateWhatsNew();
            saveRequest.onSuccess('Card deleted');
        } catch (err) {
            saveRequest.onFailure(err);
        }
    };

    return (
        <Container sx={{ py: 5 }}>
            <RequestSnackbar request={listRequest} />
            <RequestSnackbar request={saveRequest} showSuccess />
            <RequestSnackbar request={uploadRequest} />

            <Stack direction='row' sx={{ alignItems: 'center', gap: 2, mb: 3 }}>
                <IconButton component={Link} href='/admin'>
                    <ArrowBackIcon />
                </IconButton>
                <Typography variant='h5'>What&apos;s New cards</Typography>
            </Stack>

            <Card variant='outlined' sx={{ mb: 4 }}>
                <CardContent>
                    <Stack
                        direction='row'
                        sx={{
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: 1,
                            mb: 2,
                        }}
                    >
                        <Typography variant='h6'>{editingId ? 'Edit card' : 'New card'}</Typography>
                        {!editingId && (
                            <Stack direction='row' sx={{ gap: 1, alignItems: 'center' }}>
                                <Typography variant='body2' color='text.secondary'>
                                    Templates:
                                </Typography>
                                {TEMPLATES.map((t) => (
                                    <Chip
                                        key={t.label}
                                        label={t.label}
                                        onClick={() => setDraft(t.draft)}
                                        variant='outlined'
                                    />
                                ))}
                            </Stack>
                        )}
                    </Stack>

                    <Stack direction={{ xs: 'column', md: 'row' }} sx={{ gap: 3 }}>
                        <Stack spacing={2} sx={{ flex: 1 }}>
                            <TextField
                                select
                                label='When clicked'
                                value={draft.action}
                                onChange={(e) =>
                                    update({ action: e.target.value as WhatsNewAction })
                                }
                                helperText={
                                    isStarter
                                        ? 'Switches the member to the Starter Plan and opens their training plan. Their progress is kept.'
                                        : 'Opens the link below.'
                                }
                            >
                                <MenuItem value={WhatsNewActions.LINK}>Open a link</MenuItem>
                                <MenuItem value={WhatsNewActions.START_STARTER_PLAN}>
                                    Start the Starter Plan
                                </MenuItem>
                            </TextField>
                            <TextField
                                label='Title'
                                required
                                value={draft.title}
                                onChange={(e) => update({ title: e.target.value })}
                                error={titleError}
                                helperText={`${draft.title.trim().length}/${WHATS_NEW_TITLE_MAX}`}
                            />
                            <TextField
                                label='Description'
                                multiline
                                minRows={2}
                                value={draft.description}
                                onChange={(e) => update({ description: e.target.value })}
                                error={descriptionError}
                                helperText={`${draft.description.trim().length}/${WHATS_NEW_DESCRIPTION_MAX} · cards show 2 lines`}
                            />
                            {!isStarter && (
                                <TextField
                                    label='Link'
                                    required
                                    placeholder='/puzzles/rush or https://…'
                                    value={draft.link}
                                    onChange={(e) => update({ link: e.target.value })}
                                    error={linkError}
                                    helperText={
                                        linkError
                                            ? 'Use a site path starting with / or a full http(s) URL'
                                            : 'Site paths open in the same tab, full URLs in a new tab'
                                    }
                                />
                            )}
                            <Stack spacing={1}>
                                <Stack direction='row' spacing={1} sx={{ alignItems: 'center' }}>
                                    <Button
                                        component='label'
                                        variant='outlined'
                                        startIcon={<UploadIcon />}
                                        loading={uploadRequest.isLoading()}
                                    >
                                        Upload image
                                        <input
                                            hidden
                                            type='file'
                                            accept='image/*'
                                            data-testid='whats-new-image-input'
                                            onChange={(e) => {
                                                void onUploadImage(e.target.files?.[0]);
                                                e.target.value = '';
                                            }}
                                        />
                                    </Button>
                                    {draft.imageUrl && (
                                        <Button
                                            color='error'
                                            onClick={() => update({ imageUrl: '' })}
                                        >
                                            Remove
                                        </Button>
                                    )}
                                </Stack>
                                <TextField
                                    label='Image URL (optional)'
                                    placeholder='Upload an image or paste https://…'
                                    value={draft.imageUrl}
                                    onChange={(e) => update({ imageUrl: e.target.value })}
                                    error={imageError}
                                    helperText={
                                        imageError
                                            ? 'Must be a full http(s) URL'
                                            : 'Shown as a small square thumbnail. Uploads are shrunk to 256px.'
                                    }
                                />
                            </Stack>
                            <FormControlLabel
                                control={
                                    <Switch
                                        checked={draft.active}
                                        onChange={(e) => update({ active: e.target.checked })}
                                    />
                                }
                                label={draft.active ? 'Visible to members' : 'Hidden'}
                            />
                            <Stack direction='row' spacing={1}>
                                <Button
                                    variant='contained'
                                    disabled={!canSave || uploadRequest.isLoading()}
                                    loading={saveRequest.isLoading()}
                                    onClick={() => void onSave()}
                                >
                                    {editingId ? 'Save changes' : 'Create card'}
                                </Button>
                                {(editingId || draft !== EMPTY_DRAFT) && (
                                    <Button onClick={resetForm}>
                                        {editingId ? 'Cancel' : 'Clear'}
                                    </Button>
                                )}
                            </Stack>
                        </Stack>

                        <Box sx={{ width: { xs: 1, md: 360 }, flexShrink: 0 }}>
                            <Typography variant='overline' color='text.secondary'>
                                Preview
                            </Typography>
                            <WhatsNewCardItem
                                card={{
                                    ...draft,
                                    title: draft.title || 'Card title',
                                    imageUrl: imageError ? undefined : draft.imageUrl || undefined,
                                }}
                                unread
                            />
                        </Box>
                    </Stack>
                </CardContent>
            </Card>

            <Typography variant='h6' sx={{ mb: 1 }}>
                All cards
            </Typography>
            {!cards ? (
                listRequest.isFailure() ? (
                    <Typography color='error'>Failed to load cards</Typography>
                ) : (
                    <LoadingPage />
                )
            ) : cards.length === 0 ? (
                <Typography color='text.secondary'>No cards yet.</Typography>
            ) : (
                <Stack spacing={1.5}>
                    {cards.map((card) => (
                        <Stack
                            key={card.id}
                            direction={{ xs: 'column', sm: 'row' }}
                            sx={{ gap: 1.5, alignItems: { sm: 'center' } }}
                        >
                            <Box sx={{ flex: 1, maxWidth: 480, opacity: card.active ? 1 : 0.5 }}>
                                <WhatsNewCardItem card={card} />
                            </Box>
                            <Stack direction='row' sx={{ alignItems: 'center', gap: 0.5 }}>
                                <Typography variant='caption' color='text.secondary'>
                                    {new Date(card.createdAt).toLocaleDateString()}
                                </Typography>
                                <Tooltip
                                    title={card.active ? 'Hide from members' : 'Show to members'}
                                >
                                    <Switch
                                        checked={card.active}
                                        onChange={() => void onToggleActive(card)}
                                        disabled={saveRequest.isLoading()}
                                    />
                                </Tooltip>
                                <Tooltip title='Edit'>
                                    <IconButton
                                        onClick={() => {
                                            setEditingId(card.id);
                                            setDraft(toDraft(card));
                                            window.scrollTo({ top: 0, behavior: 'smooth' });
                                        }}
                                    >
                                        <EditIcon />
                                    </IconButton>
                                </Tooltip>
                                <Tooltip title='Delete'>
                                    <IconButton color='error' onClick={() => setToDelete(card)}>
                                        <DeleteIcon />
                                    </IconButton>
                                </Tooltip>
                            </Stack>
                        </Stack>
                    ))}
                </Stack>
            )}

            <Dialog open={Boolean(toDelete)} onClose={() => setToDelete(undefined)}>
                <DialogTitle>Delete this card?</DialogTitle>
                <DialogContent>
                    <DialogContentText>
                        &quot;{toDelete?.title}&quot; will be removed for everyone. To take it down
                        only for now, hide it instead.
                    </DialogContentText>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setToDelete(undefined)}>Cancel</Button>
                    <Button color='error' onClick={() => void onDelete()}>
                        Delete
                    </Button>
                </DialogActions>
            </Dialog>
        </Container>
    );
}
