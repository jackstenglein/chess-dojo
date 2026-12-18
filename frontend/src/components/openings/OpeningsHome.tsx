'use client';

import { EventType, trackEvent } from '@/analytics/events';
import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { useAuth } from '@/auth/Auth';
import { Link } from '@/components/navigation/Link';
import {
    OpeningColor,
    OpeningRepertoireSummary,
    OpeningSuggestion,
    moveCapForUser,
} from '@/database/openings';
import { Requirement } from '@/database/requirement';
import { useRouter } from '@/i18n/navigation';
import LoadingPage from '@/loading/LoadingPage';
import UpsellDialog, { RestrictedAction } from '@/upsell/UpsellDialog';
import {
    Alert,
    Button,
    Container,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    MenuItem,
    Stack,
    TextField,
    Typography,
} from '@mui/material';
import { isAxiosError } from 'axios';
import { useCallback, useEffect, useMemo, useState } from 'react';
import MoveBudgetMeter from './MoveBudgetMeter';
import RepertoireListByColor from './RepertoireListByColor';
import SuggestedRepertoires from './SuggestedRepertoires';

/**
 * Openings home — repertoires grouped by White/Black with active toggles.
 * Move-budget meters only for free users (Core+ has no limit UI).
 */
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

export default function OpeningsHome() {
    const api = useApi();
    const router = useRouter();
    const { user } = useAuth();
    const listRequest = useRequest<OpeningRepertoireSummary[]>();
    const mutateRequest = useRequest();
    const [createOpen, setCreateOpen] = useState(false);
    const [name, setName] = useState('');
    const [color, setColor] = useState<OpeningColor>('white');
    const [visibility, setVisibility] = useState<'public' | 'private'>('public');
    const [upsellAction, setUpsellAction] = useState<string | null>(null);
    const entitlementsCap = moveCapForUser(user);
    const [colorCaps, setColorCaps] = useState<{
        white: number | null;
        black: number | null;
    }>({ white: entitlementsCap, black: entitlementsCap });

    useEffect(() => {
        const cap = moveCapForUser(user);
        setColorCaps({ white: cap, black: cap });
    }, [user]);

    const refresh = useCallback(() => {
        if (!user) {
            return;
        }
        listRequest.onStart();
        api.listOpenings()
            .then((resp) => {
                listRequest.onSuccess(resp.data.repertoires);
                // Infer cap from first repertoire response if we later fetch budget;
                // until then, free default — Core+ overrides after create/update.
            })
            .catch((err) => listRequest.onFailure(err));
    }, [api, user, listRequest]);

    useEffect(() => {
        refresh();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- mount / user change
    }, [user?.username]);

    const { white, black, whiteCount, blackCount } = useMemo(() => {
        const reps = listRequest.data ?? [];
        const w = reps.filter((r) => r.color === 'white');
        const b = reps.filter((r) => r.color === 'black');
        return {
            white: w,
            black: b,
            whiteCount: w.reduce((s, r) => s + r.moveCount, 0),
            blackCount: b.reduce((s, r) => s + r.moveCount, 0),
        };
    }, [listRequest.data]);

    const onToggleActive = (rep: OpeningRepertoireSummary, active: boolean) => {
        mutateRequest.onStart();
        api.updateOpening(rep.owner, rep.id, { active })
            .then((resp) => {
                setColorCaps((prev) => ({
                    ...prev,
                    [rep.color]: resp.data.colorCap,
                }));
                mutateRequest.onSuccess();
                refresh();
            })
            .catch((err) => mutateRequest.onFailure(err));
    };

    const onDelete = (rep: OpeningRepertoireSummary) => {
        if (!window.confirm(`Delete repertoire “${rep.name}”?`)) {
            return;
        }
        mutateRequest.onStart();
        api.deleteOpening(rep.owner, rep.id)
            .then(() => {
                mutateRequest.onSuccess();
                refresh();
            })
            .catch((err) => mutateRequest.onFailure(err));
    };

    const onCreate = () => {
        if (!name.trim()) {
            return;
        }
        if (visibility === 'private' && colorCaps[color] !== null) {
            setUpsellAction(RestrictedAction.OpeningsPrivate);
            return;
        }
        mutateRequest.onStart();
        api.createOpening({ name: name.trim(), color, active: true, visibility })
            .then((resp) => {
                trackEvent(EventType.CreateOpeningRepertoire, {
                    color,
                    visibility,
                });
                setColorCaps((prev) => ({
                    ...prev,
                    [color]: resp.data.colorCap,
                }));
                mutateRequest.onSuccess();
                setCreateOpen(false);
                setName('');
                setVisibility('public');
                refresh();
            })
            .catch(onCreateFailure);
    };

    const onCreateFailure = (err: unknown) => {
        const message = openingsApiPublicMessage(err);
        if (message.toLowerCase().includes('budget') || message.toLowerCase().includes('cap')) {
            setUpsellAction(RestrictedAction.OpeningsMoveCap);
        } else if (message.toLowerCase().includes('private')) {
            setUpsellAction(RestrictedAction.OpeningsPrivate);
        }
        mutateRequest.onFailure(err);
    };

    /** Public, so it works on the free tier; the server also applies the move cap. */
    const onCreateSuggestion = (suggestion: OpeningSuggestion, requirement: Requirement) => {
        mutateRequest.onStart();
        api.createOpening({
            name: suggestion.name,
            color: suggestion.color,
            active: true,
            visibility: 'public',
            trainingPlan: { task: suggestion.task, requirementId: requirement.id },
        })
            .then((resp) => {
                trackEvent(EventType.CreateOpeningRepertoire, {
                    color: suggestion.color,
                    visibility: 'public',
                    suggestion: suggestion.task,
                });
                mutateRequest.onSuccess();
                router.push(`/openings/${resp.data.repertoire.owner}/${resp.data.repertoire.id}`);
            })
            .catch((err) => {
                onCreateFailure(err);
                refresh();
            });
    };

    if (!user) {
        return (
            <Container maxWidth='md' sx={{ py: 4 }}>
                <Alert severity='info'>Sign in to build and drill your opening repertoires.</Alert>
            </Container>
        );
    }

    if (listRequest.isLoading() && !listRequest.data) {
        return <LoadingPage />;
    }

    return (
        <Container maxWidth='md' sx={{ py: 4 }}>
            <RequestSnackbar request={listRequest} />
            <RequestSnackbar request={mutateRequest} />

            <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={2}
                sx={{
                    mb: 3,
                    justifyContent: 'space-between',
                    alignItems: { xs: 'stretch', sm: 'center' },
                }}
            >
                <Typography variant='h4'>Openings</Typography>
                <Stack direction='row' spacing={1}>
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
            </Stack>

            {(colorCaps.white !== null || colorCaps.black !== null) && (
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3} sx={{ mb: 4 }}>
                    <MoveBudgetMeter
                        color='white'
                        colorMoveCount={whiteCount}
                        colorCap={colorCaps.white}
                    />
                    <MoveBudgetMeter
                        color='black'
                        colorMoveCount={blackCount}
                        colorCap={colorCaps.black}
                    />
                </Stack>
            )}

            <SuggestedRepertoires
                repertoires={listRequest.data ?? []}
                onCreate={onCreateSuggestion}
                disabled={mutateRequest.isLoading()}
            />

            <Stack spacing={4}>
                <RepertoireListByColor
                    color='white'
                    repertoires={white}
                    onToggleActive={onToggleActive}
                    onDelete={onDelete}
                    busyId={mutateRequest.isLoading() ? 'busy' : undefined}
                />
                <RepertoireListByColor
                    color='black'
                    repertoires={black}
                    onToggleActive={onToggleActive}
                    onDelete={onDelete}
                    busyId={mutateRequest.isLoading() ? 'busy' : undefined}
                />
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
                        disabled={!name.trim() || mutateRequest.isLoading()}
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
        </Container>
    );
}
