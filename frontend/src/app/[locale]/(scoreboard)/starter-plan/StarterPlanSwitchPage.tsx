'use client';

import { useApi } from '@/api/Api';
import { RequestSnackbar, RequestStatus, useRequest } from '@/api/Request';
import { AuthStatus, useAuth } from '@/auth/Auth';
import {
    STARTER_PLAN_SWITCH_PATH,
    TRAINING_PLAN_PATH,
} from '@/components/profile/trainingPlan/starter/starterLinks';
import { isStarterPlanActive } from '@/components/profile/trainingPlan/starter/starterPlan';
import { withStarterPlanStarted } from '@/components/profile/trainingPlan/starter/starterProgress';
import { useRouter } from '@/hooks/useRouter';
import LoadingPage from '@/loading/LoadingPage';
import {
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';

/**
 * Asks the member whether to switch to the Starter Plan. Yes switches them and opens
 * their training plan. Switching only adds the StarterPlanStarted flag to
 * user.tutorials, so their task progress, and any Starter Plan progress from before,
 * is kept. Members already on the Starter Plan go straight to it, and signed-out
 * visitors sign in first.
 */
export function StarterPlanSwitchPage() {
    const t = useTranslations('starterPlanSwitch');
    const { status, user, updateUser } = useAuth();
    const api = useApi();
    const router = useRouter();
    const request = useRequest();

    const alreadyOn = !!user && isStarterPlanActive(user);

    useEffect(() => {
        if (status === AuthStatus.Unauthenticated) {
            router.replace(`/signin?redirectUri=${encodeURIComponent(STARTER_PLAN_SWITCH_PATH)}`);
        } else if (alreadyOn && !request.isSent()) {
            router.replace(TRAINING_PLAN_PATH);
        }
    }, [status, alreadyOn, router, request]);

    if (!user || (alreadyOn && !request.isSent())) {
        return <LoadingPage />;
    }

    const onSwitch = async () => {
        const tutorials = withStarterPlanStarted(user.tutorials);
        request.onStart();
        try {
            await api.updateUser({ tutorials });
            updateUser({ tutorials });
            request.onSuccess();
            router.replace(TRAINING_PLAN_PATH);
        } catch (err) {
            request.onFailure(err);
        }
    };

    return (
        <>
            <RequestSnackbar request={request} />
            <Dialog open={request.status !== RequestStatus.Success} maxWidth='xs' fullWidth>
                <DialogTitle>{t('title')}</DialogTitle>
                <DialogContent>
                    <DialogContentText>{t('description')}</DialogContentText>
                </DialogContent>
                <DialogActions>
                    <Button
                        disabled={request.isLoading()}
                        onClick={() => router.replace('/profile')}
                    >
                        {t('cancel')}
                    </Button>
                    <Button
                        variant='contained'
                        loading={request.isLoading()}
                        onClick={() => void onSwitch()}
                    >
                        {t('confirm')}
                    </Button>
                </DialogActions>
            </Dialog>
        </>
    );
}
