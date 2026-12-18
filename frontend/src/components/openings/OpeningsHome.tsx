'use client';

import { EventType, trackEvent } from '@/analytics/events';
import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { useAuth } from '@/auth/Auth';
import { OpeningRepertoireSummary, OpeningSuggestion, moveCapForUser } from '@/database/openings';
import { Requirement } from '@/database/requirement';
import { useRouter } from '@/i18n/navigation';
import LoadingPage from '@/loading/LoadingPage';
import UpsellDialog, { RestrictedAction } from '@/upsell/UpsellDialog';
import { Alert, Container, Stack, Typography } from '@mui/material';
import { isAxiosError } from 'axios';
import { useCallback, useEffect, useMemo, useState } from 'react';
import MoveBudgetMeter from './MoveBudgetMeter';
import {
    removeCachedOpeningRepertoire,
    upsertCachedOpeningRepertoire,
} from './openingRepertoireCache';
import OpeningsHomeActions from './OpeningsHomeActions';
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
                if (user) {
                    upsertCachedOpeningRepertoire(user.username, resp.data.repertoire);
                }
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
                if (user) {
                    removeCachedOpeningRepertoire(user.username, rep.owner, rep.id);
                }
                mutateRequest.onSuccess();
                refresh();
            })
            .catch((err) => mutateRequest.onFailure(err));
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
                if (user) {
                    upsertCachedOpeningRepertoire(user.username, resp.data.repertoire);
                }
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
                <OpeningsHomeActions
                    colorCaps={colorCaps}
                    onCreated={(resp) => {
                        upsertCachedOpeningRepertoire(user.username, resp.repertoire);
                        setColorCaps((prev) => ({
                            ...prev,
                            [resp.repertoire.color]: resp.colorCap,
                        }));
                        refresh();
                    }}
                />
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

            <UpsellDialog
                open={!!upsellAction}
                onClose={() => setUpsellAction(null)}
                currentAction={upsellAction ?? undefined}
            />
        </Container>
    );
}
