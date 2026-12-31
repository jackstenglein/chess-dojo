'use client';

import { RequestSnackbar, useRequest } from '@/api/Request';
import {
    createWhatsNewCard,
    deleteWhatsNewCard,
    listWhatsNewCards,
    updateWhatsNewCard,
} from '@/api/whatsNewApi';
import { Link } from '@/components/navigation/Link';
import { STARTER_PLAN_SWITCH_PATH } from '@/components/profile/trainingPlan/starter/starterLinks';
import { invalidateWhatsNew } from '@/components/whatsNew/useWhatsNew';
import { WhatsNewCardItem } from '@/components/whatsNew/WhatsNewCardItem';
import { WHATS_NEW_ICON_OPTIONS } from '@/components/whatsNew/whatsNewIcons';
import LoadingPage from '@/loading/LoadingPage';
import { dojoCohorts } from '@jackstenglein/chess-dojo-common/src/database/cohort';
import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import {
    getWhatsNewCardStatus,
    sortWhatsNewCards,
    WHATS_NEW_DESCRIPTION_MAX,
    WHATS_NEW_ICONS,
    WHATS_NEW_NEW_MEMBER_DAYS_MAX,
    WHATS_NEW_PAID_TIERS,
    WHATS_NEW_TITLE_MAX,
    WhatsNewAudience,
    WhatsNewCard,
    WhatsNewCardStats,
    WhatsNewCardStatus,
    WhatsNewIcon,
} from '@jackstenglein/chess-dojo-common/src/whatsNew/api';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import PushPinIcon from '@mui/icons-material/PushPin';
import {
    Box,
    Button,
    Card,
    CardContent,
    Checkbox,
    Chip,
    Container,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
    FormControlLabel,
    FormGroup,
    FormHelperText,
    IconButton,
    MenuItem,
    Stack,
    Switch,
    TextField,
    ToggleButton,
    ToggleButtonGroup,
    Tooltip,
    Typography,
} from '@mui/material';
import { useCallback, useEffect, useState } from 'react';

interface Draft {
    title: string;
    description: string;
    link: string;
    icon: WhatsNewIcon;
    active: boolean;
    audience: WhatsNewAudience;
    /** The paid tiers that see the card, when audience is paid. */
    paidTiers: SubscriptionTier[];
    pinned: boolean;
    /** When the card goes live, as a datetime-local value. Empty means right away. */
    publishAt: string;
    /** When the card stops showing, as a datetime-local value. Empty means never. */
    expiresAt: string;
    /** The lowest cohort that sees the card. Empty means no lower limit. */
    minCohort: string;
    /** The highest cohort that sees the card. Empty means no upper limit. */
    maxCohort: string;
    /** Only members who joined this many days ago or less see the card. Empty means everyone. */
    newMemberDays: string;
    hideAfterClick: boolean;
}

/** Converts an ISO time to the local time a datetime-local input shows. */
function toLocalInput(iso?: string): string {
    if (!iso) {
        return '';
    }
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Converts a datetime-local value to an ISO time, or null if it is empty or invalid. */
function fromLocalInput(value: string): string | null {
    if (!value) {
        return null;
    }
    const d = new Date(value);
    return isNaN(d.getTime()) ? null : d.toISOString();
}

/** Formats an ISO time briefly, e.g. Dec 10, 9:00 AM. */
function formatTime(iso: string): string {
    return new Date(iso).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    });
}

/** A short label for where a card is in its schedule, shown in the card list. */
function statusLabel(card: WhatsNewCard, status: WhatsNewCardStatus): string {
    switch (status) {
        case 'hidden':
            return 'Hidden';
        case 'scheduled':
            return `Goes live ${formatTime(card.publishAt ?? card.createdAt)}`;
        case 'expired':
            return `Expired ${formatTime(card.expiresAt ?? card.createdAt)}`;
        case 'live':
            return card.expiresAt ? `Live until ${formatTime(card.expiresAt)}` : 'Live';
    }
}

const STATUS_COLORS: Record<WhatsNewCardStatus, 'default' | 'info' | 'success' | 'warning'> = {
    hidden: 'default',
    scheduled: 'info',
    live: 'success',
    expired: 'warning',
};

/** A short label for the targeting beyond tier, e.g. "Cohorts 1200-1300 to 2400+ · Joined in last 30 days". */
function targetingLabel(card: WhatsNewCard): string {
    const parts: string[] = [];
    if (card.minCohort || card.maxCohort) {
        if (card.minCohort && card.maxCohort) {
            parts.push(
                card.minCohort === card.maxCohort
                    ? `Cohort ${card.minCohort}`
                    : `Cohorts ${card.minCohort} to ${card.maxCohort}`,
            );
        } else if (card.minCohort) {
            parts.push(`Cohorts ${card.minCohort} and up`);
        } else {
            parts.push(`Cohorts up to ${card.maxCohort}`);
        }
    }
    if (card.newMemberDays) {
        parts.push(`Joined in last ${card.newMemberDays} days`);
    }
    if (card.hideAfterClick) {
        parts.push('Hides after click');
    }
    return parts.join(' · ');
}

/** A short label for a card's view and click counts, e.g. "Seen by 1,240 · 312 clicked (25%)". */
function statsLabel(stats?: WhatsNewCardStats): string {
    const views = stats?.views ?? 0;
    const clicks = stats?.clicks ?? 0;
    const rate = views > 0 ? ` (${Math.round((clicks / views) * 100)}%)` : '';
    return `Seen by ${views.toLocaleString()} · ${clicks.toLocaleString()} clicked${rate}`;
}

/** What admins call each paid tier. */
const TIER_LABELS: Record<(typeof WHATS_NEW_PAID_TIERS)[number], string> = {
    [SubscriptionTier.Basic]: 'Core',
    [SubscriptionTier.Lecture]: 'Workshop',
    [SubscriptionTier.GameReview]: 'Sensei Review',
};

/** The "Who sees it" choices. Hidden maps to active: false. */
type Visibility = WhatsNewAudience | 'hidden';

const VISIBILITY_LABELS: Record<Visibility, string> = {
    all: 'All members',
    free: 'Free members',
    paid: 'Paid members',
    hidden: 'Hidden (admins only)',
};

/** A short label for who sees a card, shown in the card list. */
function audienceLabel(card: Pick<WhatsNewCard, 'active' | 'audience' | 'paidTiers'>): string {
    if (!card.active) {
        return 'Hidden';
    }
    const audience = card.audience ?? 'all';
    if (audience !== 'paid') {
        return VISIBILITY_LABELS[audience];
    }
    const tiers = card.paidTiers ?? [];
    if (tiers.length === 0 || tiers.length === WHATS_NEW_PAID_TIERS.length) {
        return 'All paid members';
    }
    return `Paid: ${WHATS_NEW_PAID_TIERS.filter((t) => tiers.includes(t))
        .map((t) => TIER_LABELS[t])
        .join(', ')}`;
}

const EMPTY_DRAFT: Draft = {
    title: '',
    description: '',
    link: '',
    icon: 'sparkle',
    active: true,
    audience: 'all',
    paidTiers: [...WHATS_NEW_PAID_TIERS],
    pinned: false,
    publishAt: '',
    expiresAt: '',
    minCohort: '',
    maxCohort: '',
    newMemberDays: '',
    hideAfterClick: false,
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
            icon: 'puzzle',
        },
    },
    {
        label: 'Starter Plan',
        draft: {
            ...EMPTY_DRAFT,
            title: 'Try the Dojo Starter Plan',
            description:
                'A short guided plan that shows how Dojo training works. Everything you have already done stays completed.',
            link: STARTER_PLAN_SWITCH_PATH,
            icon: 'rocket',
            newMemberDays: '30',
            hideAfterClick: true,
        },
    },
];

function isValidLink(link: string) {
    return link.startsWith('/') || /^https?:\/\/\S+$/.test(link);
}

function toDraft(card: WhatsNewCard): Draft {
    return {
        title: card.title,
        description: card.description,
        link: card.link,
        icon: card.icon ?? 'sparkle',
        active: card.active,
        audience: card.audience ?? 'all',
        paidTiers: card.paidTiers?.length ? card.paidTiers : [...WHATS_NEW_PAID_TIERS],
        pinned: Boolean(card.pinned),
        publishAt: toLocalInput(card.publishAt),
        expiresAt: toLocalInput(card.expiresAt),
        minCohort: card.minCohort ?? '',
        maxCohort: card.maxCohort ?? '',
        newMemberDays: card.newMemberDays ? String(card.newMemberDays) : '',
        hideAfterClick: Boolean(card.hideAfterClick),
    };
}

/** Lets admins create, edit, hide and delete the What's New cards shown in the navbar. */
export function AdminWhatsNewPage() {
    const listRequest = useRequest();
    const saveRequest = useRequest<string>();
    const [cards, setCards] = useState<WhatsNewCard[]>();
    const [stats, setStats] = useState<Record<string, WhatsNewCardStats>>({});
    const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
    const [editingId, setEditingId] = useState<string>();
    const [toDelete, setToDelete] = useState<WhatsNewCard>();

    const fetchCards = useCallback(() => {
        listRequest.onStart();
        listWhatsNewCards(true)
            .then((res) => {
                setCards(res.data.cards);
                setStats(res.data.stats ?? {});
                listRequest.onSuccess();
            })
            .catch((err) => listRequest.onFailure(err));
    }, [listRequest]);

    useEffect(() => {
        if (!listRequest.isSent()) {
            fetchCards();
        }
    }, [listRequest, fetchCards]);

    const titleError = draft.title.trim().length > WHATS_NEW_TITLE_MAX;
    const descriptionError = draft.description.trim().length > WHATS_NEW_DESCRIPTION_MAX;
    const linkError = draft.link.trim() !== '' && !isValidLink(draft.link.trim());
    const noTiers = draft.audience === 'paid' && draft.paidTiers.length === 0;
    const publishAt = fromLocalInput(draft.publishAt);
    const expiresAt = fromLocalInput(draft.expiresAt);
    const expiresError = Boolean(publishAt && expiresAt && expiresAt <= publishAt);
    const cohortError =
        draft.minCohort !== '' &&
        draft.maxCohort !== '' &&
        dojoCohorts.indexOf(draft.maxCohort) < dojoCohorts.indexOf(draft.minCohort);
    const newMemberDays = draft.newMemberDays.trim() === '' ? null : Number(draft.newMemberDays);
    const newMemberDaysError =
        newMemberDays !== null &&
        (!Number.isInteger(newMemberDays) ||
            newMemberDays < 1 ||
            newMemberDays > WHATS_NEW_NEW_MEMBER_DAYS_MAX);
    const visibility: Visibility = draft.active ? draft.audience : 'hidden';
    const canSave =
        draft.title.trim() !== '' &&
        draft.link.trim() !== '' &&
        !titleError &&
        !descriptionError &&
        !linkError &&
        !noTiers &&
        !expiresError &&
        !cohortError &&
        !newMemberDaysError;

    const update = (fields: Partial<Draft>) => setDraft((d) => ({ ...d, ...fields }));

    const resetForm = () => {
        setDraft(EMPTY_DRAFT);
        setEditingId(undefined);
    };

    const replaceCard = (card: WhatsNewCard) =>
        setCards((prev) => {
            const rest = (prev ?? []).filter((c) => c.id !== card.id);
            return sortWhatsNewCards([...rest, card]);
        });

    const onSave = async () => {
        const fields = {
            title: draft.title.trim(),
            description: draft.description.trim(),
            link: draft.link.trim(),
            icon: draft.icon,
            active: draft.active,
            audience: draft.audience,
            // Every paid tier is stored as none, so tiers added later see the card too.
            paidTiers:
                draft.audience === 'paid' && draft.paidTiers.length < WHATS_NEW_PAID_TIERS.length
                    ? WHATS_NEW_PAID_TIERS.filter((t) => draft.paidTiers.includes(t))
                    : [],
            pinned: draft.pinned,
            hideAfterClick: draft.hideAfterClick,
        };
        // Empty optional fields are sent as null on update, which clears them.
        const optional = {
            publishAt,
            expiresAt,
            minCohort: draft.minCohort || null,
            maxCohort: draft.maxCohort || null,
            newMemberDays,
        };

        saveRequest.onStart();
        try {
            if (editingId) {
                const res = await updateWhatsNewCard({ id: editingId, ...fields, ...optional });
                replaceCard(res.data);
                saveRequest.onSuccess('Card updated');
            } else {
                const res = await createWhatsNewCard({
                    ...fields,
                    publishAt: optional.publishAt ?? undefined,
                    expiresAt: optional.expiresAt ?? undefined,
                    minCohort: optional.minCohort ?? undefined,
                    maxCohort: optional.maxCohort ?? undefined,
                    newMemberDays: optional.newMemberDays ?? undefined,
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
            setStats(({ [card.id]: _, ...rest }) => rest);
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
                            <Stack spacing={0.5}>
                                <Typography variant='body2' color='text.secondary'>
                                    Icon
                                </Typography>
                                <ToggleButtonGroup
                                    exclusive
                                    size='small'
                                    value={draft.icon}
                                    onChange={(_, icon: WhatsNewIcon | null) =>
                                        icon && update({ icon })
                                    }
                                    sx={{ flexWrap: 'wrap' }}
                                >
                                    {WHATS_NEW_ICONS.map((icon) => {
                                        const { Icon, label } = WHATS_NEW_ICON_OPTIONS[icon];
                                        return (
                                            <Tooltip key={icon} title={label}>
                                                <ToggleButton value={icon} aria-label={label}>
                                                    <Icon />
                                                </ToggleButton>
                                            </Tooltip>
                                        );
                                    })}
                                </ToggleButtonGroup>
                            </Stack>
                            <TextField
                                select
                                label='Who sees it'
                                value={visibility}
                                onChange={(e) => {
                                    const v = e.target.value as Visibility;
                                    update(
                                        v === 'hidden'
                                            ? { active: false }
                                            : { active: true, audience: v },
                                    );
                                }}
                                helperText={
                                    visibility === 'hidden'
                                        ? 'Saved but not shown to members'
                                        : undefined
                                }
                            >
                                {(Object.keys(VISIBILITY_LABELS) as Visibility[]).map((v) => (
                                    <MenuItem key={v} value={v}>
                                        {VISIBILITY_LABELS[v]}
                                    </MenuItem>
                                ))}
                            </TextField>
                            {visibility === 'paid' && (
                                <Stack>
                                    <FormGroup row>
                                        {WHATS_NEW_PAID_TIERS.map((tier) => (
                                            <FormControlLabel
                                                key={tier}
                                                label={TIER_LABELS[tier]}
                                                control={
                                                    <Checkbox
                                                        checked={draft.paidTiers.includes(tier)}
                                                        onChange={(e) =>
                                                            update({
                                                                paidTiers: e.target.checked
                                                                    ? [...draft.paidTiers, tier]
                                                                    : draft.paidTiers.filter(
                                                                          (t) => t !== tier,
                                                                      ),
                                                            })
                                                        }
                                                    />
                                                }
                                            />
                                        ))}
                                    </FormGroup>
                                    {noTiers && (
                                        <FormHelperText error>
                                            Pick at least one paid tier
                                        </FormHelperText>
                                    )}
                                </Stack>
                            )}
                            <Typography variant='subtitle2' sx={{ pt: 1 }}>
                                Schedule
                            </Typography>
                            <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 2 }}>
                                <TextField
                                    label='Goes live'
                                    type='datetime-local'
                                    value={draft.publishAt}
                                    onChange={(e) => update({ publishAt: e.target.value })}
                                    slotProps={{ inputLabel: { shrink: true } }}
                                    helperText='Empty: right away'
                                    sx={{ flex: 1 }}
                                    data-testid='whats-new-publish-at'
                                />
                                <TextField
                                    label='Hide after'
                                    type='datetime-local'
                                    value={draft.expiresAt}
                                    onChange={(e) => update({ expiresAt: e.target.value })}
                                    slotProps={{ inputLabel: { shrink: true } }}
                                    error={expiresError}
                                    helperText={
                                        expiresError ? 'Must be after it goes live' : 'Empty: never'
                                    }
                                    sx={{ flex: 1 }}
                                    data-testid='whats-new-expires-at'
                                />
                            </Stack>
                            <FormControlLabel
                                label='Pin to top'
                                control={
                                    <Switch
                                        checked={draft.pinned}
                                        onChange={(e) => update({ pinned: e.target.checked })}
                                    />
                                }
                            />

                            <Typography variant='subtitle2' sx={{ pt: 1 }}>
                                Targeting
                            </Typography>
                            <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 2 }}>
                                <TextField
                                    select
                                    label='Lowest cohort'
                                    value={draft.minCohort}
                                    onChange={(e) => update({ minCohort: e.target.value })}
                                    sx={{ flex: 1 }}
                                >
                                    <MenuItem value=''>Any</MenuItem>
                                    {dojoCohorts.map((c) => (
                                        <MenuItem key={c} value={c}>
                                            {c}
                                        </MenuItem>
                                    ))}
                                </TextField>
                                <TextField
                                    select
                                    label='Highest cohort'
                                    value={draft.maxCohort}
                                    onChange={(e) => update({ maxCohort: e.target.value })}
                                    error={cohortError}
                                    helperText={cohortError ? 'Below the lowest cohort' : undefined}
                                    sx={{ flex: 1 }}
                                >
                                    <MenuItem value=''>Any</MenuItem>
                                    {dojoCohorts.map((c) => (
                                        <MenuItem key={c} value={c}>
                                            {c}
                                        </MenuItem>
                                    ))}
                                </TextField>
                            </Stack>
                            <TextField
                                label='Only members who joined in the last … days'
                                type='number'
                                value={draft.newMemberDays}
                                onChange={(e) => update({ newMemberDays: e.target.value })}
                                error={newMemberDaysError}
                                helperText={
                                    newMemberDaysError
                                        ? `A whole number from 1 to ${WHATS_NEW_NEW_MEMBER_DAYS_MAX}`
                                        : 'Empty: every member'
                                }
                                slotProps={{
                                    htmlInput: { min: 1, max: WHATS_NEW_NEW_MEMBER_DAYS_MAX },
                                }}
                                data-testid='whats-new-new-member-days'
                            />
                            <FormControlLabel
                                label="Hide from a member once they've clicked it"
                                control={
                                    <Checkbox
                                        checked={draft.hideAfterClick}
                                        onChange={(e) =>
                                            update({ hideAfterClick: e.target.checked })
                                        }
                                    />
                                }
                            />

                            <Stack direction='row' spacing={1}>
                                <Button
                                    variant='contained'
                                    disabled={!canSave}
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
                    {cards.map((card, index) => {
                        const status = getWhatsNewCardStatus(card);
                        const targeting = targetingLabel(card);
                        return (
                            <Stack
                                key={card.id}
                                direction={{ xs: 'column', sm: 'row' }}
                                sx={{ gap: 1.5, alignItems: { sm: 'center' } }}
                            >
                                <Box
                                    sx={{
                                        flex: 1,
                                        maxWidth: 480,
                                        opacity: status === 'live' ? 1 : 0.5,
                                    }}
                                >
                                    <WhatsNewCardItem card={card} index={index} />
                                </Box>
                                <Stack direction='row' sx={{ alignItems: 'center', gap: 0.5 }}>
                                    <Stack sx={{ alignItems: 'flex-end', mr: 0.5, gap: 0.25 }}>
                                        <Stack
                                            direction='row'
                                            sx={{ alignItems: 'center', gap: 0.5 }}
                                        >
                                            {card.pinned && (
                                                <Tooltip title='Pinned to top'>
                                                    <PushPinIcon
                                                        fontSize='small'
                                                        color='action'
                                                        data-testid='whats-new-pinned'
                                                    />
                                                </Tooltip>
                                            )}
                                            <Chip
                                                size='small'
                                                label={statusLabel(card, status)}
                                                color={STATUS_COLORS[status]}
                                                variant='outlined'
                                                data-testid='whats-new-status'
                                            />
                                        </Stack>
                                        <Typography
                                            variant='caption'
                                            color='text.secondary'
                                            data-testid='whats-new-audience'
                                        >
                                            {audienceLabel(card)}
                                        </Typography>
                                        {targeting && (
                                            <Typography
                                                variant='caption'
                                                color='text.secondary'
                                                data-testid='whats-new-targeting'
                                            >
                                                {targeting}
                                            </Typography>
                                        )}
                                        <Typography
                                            variant='caption'
                                            color='text.secondary'
                                            data-testid='whats-new-stats'
                                        >
                                            {statsLabel(stats[card.id])}
                                        </Typography>
                                    </Stack>
                                    <Tooltip
                                        title={
                                            card.active ? 'Hide from members' : 'Show to members'
                                        }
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
                        );
                    })}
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
