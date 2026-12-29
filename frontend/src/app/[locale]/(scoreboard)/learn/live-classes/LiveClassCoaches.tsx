import { setLiveClassCoaches } from '@/api/liveClassesApi';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { searchUsers } from '@/api/userApi';
import { useAuth } from '@/auth/Auth';
import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import { LiveClass, LiveClassCoach } from '@jackstenglein/chess-dojo-common/src/liveClasses/api';
import { Group } from '@mui/icons-material';
import {
    Autocomplete,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
    TextField,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

const SEARCH_DELAY_MS = 300;

/**
 * Renders a button for admins to choose the coaches of a workshop, who can then upload
 * its homework. Renders nothing for everyone else.
 */
export function LiveClassCoaches({ liveClass }: { liveClass: LiveClass }) {
    const t = useTranslations('learn.liveClasses.recordingsPage');
    const { user } = useAuth();
    const request = useRequest<string>();
    const [saved, setSaved] = useState(liveClass.coaches ?? []);
    const [coaches, setCoaches] = useState<LiveClassCoach[]>();
    const [query, setQuery] = useState('');
    const [options, setOptions] = useState<LiveClassCoach[]>([]);

    useEffect(() => {
        const typed = query.trim();
        if (!typed) {
            setOptions([]);
            return;
        }
        let canceled = false;
        const timer = setTimeout(() => {
            void searchUsers(typed, ['all'])
                .catch(() => [])
                .then((users) => {
                    if (!canceled) {
                        setOptions(
                            users.map((u) => ({
                                username: u.username,
                                displayName: u.displayName || u.username,
                            })),
                        );
                    }
                });
        }, SEARCH_DELAY_MS);
        return () => {
            canceled = true;
            clearTimeout(timer);
        };
    }, [query]);

    if (!user?.isAdmin || liveClass.type !== SubscriptionTier.Lecture || !liveClass.id) {
        return null;
    }

    const onSave = async () => {
        if (!coaches) {
            return;
        }
        request.onStart();
        try {
            const response = await setLiveClassCoaches({ classId: liveClass.id, coaches });
            setSaved(response.data.coaches);
            setCoaches(undefined);
            request.onSuccess(t('coachesSaved'));
        } catch (err) {
            request.onFailure(err);
        }
    };

    return (
        <>
            <RequestSnackbar request={request} showSuccess />
            <Button startIcon={<Group />} onClick={() => setCoaches(saved)} sx={{ mb: 2 }}>
                {t('coaches', { count: saved.length })}
            </Button>
            <Dialog open={!!coaches} onClose={() => setCoaches(undefined)} fullWidth maxWidth='sm'>
                <DialogTitle>{t('coachesTitle', { name: liveClass.name })}</DialogTitle>
                <DialogContent>
                    <DialogContentText sx={{ mb: 2 }}>{t('coachesDescription')}</DialogContentText>
                    <Autocomplete
                        multiple
                        value={coaches ?? []}
                        onChange={(_, value) => setCoaches(value)}
                        onInputChange={(_, value) => setQuery(value)}
                        options={options}
                        // The search already matched the members, also by their other usernames.
                        filterOptions={(o) => o}
                        filterSelectedOptions
                        getOptionLabel={(o) => o.displayName}
                        getOptionKey={(o) => o.username}
                        isOptionEqualToValue={(o, v) => o.username === v.username}
                        noOptionsText={t('coachesSearch')}
                        renderInput={(params) => (
                            <TextField {...params} label={t('coachesSearch')} />
                        )}
                    />
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setCoaches(undefined)}>{t('cancel')}</Button>
                    <Button onClick={onSave} loading={request.isLoading()}>
                        {t('save')}
                    </Button>
                </DialogActions>
            </Dialog>
        </>
    );
}
