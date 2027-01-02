'use client';

import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { Link } from '@/components/navigation/Link';
import { OpeningRepertoireSummary } from '@/database/openings';
import LoadingPage from '@/loading/LoadingPage';
import { List, ListItemButton, ListItemText, Stack, Typography } from '@mui/material';
import { useCallback, useEffect } from 'react';
import OpeningsHomeActions from './OpeningsHomeActions';

interface ProfileOpeningsSectionProps {
    username: string;
    /** When true, list every owned repertoire (including private) and show home actions. */
    isOwnProfile?: boolean;
}

/**
 * Profile openings tab. Own profile lists all owned repertoires, including private ones.
 */
export default function ProfileOpeningsSection({
    username,
    isOwnProfile = false,
}: ProfileOpeningsSectionProps) {
    const api = useApi();
    const request = useRequest<OpeningRepertoireSummary[]>();

    const refresh = useCallback(() => {
        request.onStart();
        const list = isOwnProfile ? api.listOpenings() : api.listPublicOpenings(username);
        list.then((resp) => request.onSuccess(resp.data.repertoires)).catch((err) =>
            request.onFailure(err),
        );
    }, [api, username, request, isOwnProfile]);

    useEffect(() => {
        if (!request.isSent()) {
            refresh();
        }
    }, [request, refresh]);

    if (request.isLoading() && !request.data) {
        return <LoadingPage />;
    }

    const repertoires = request.data ?? [];

    return (
        <Stack spacing={2}>
            <RequestSnackbar request={request} />
            <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={2}
                sx={{
                    justifyContent: 'space-between',
                    alignItems: { xs: 'stretch', sm: 'center' },
                }}
            >
                <Typography variant='h6'>
                    {isOwnProfile ? 'Openings' : 'Public openings'}
                </Typography>
                {isOwnProfile && (
                    <OpeningsHomeActions
                        onCreated={() => {
                            refresh();
                        }}
                    />
                )}
            </Stack>
            {repertoires.length === 0 ? (
                <Typography color='text.secondary'>
                    {isOwnProfile ? 'No repertoires yet.' : 'No public repertoires.'}
                </Typography>
            ) : (
                <List>
                    {repertoires.map((rep) => (
                        <ListItemButton
                            key={rep.id}
                            component={Link}
                            href={`/openings/${rep.owner}/${rep.id}`}
                        >
                            <ListItemText
                                primary={rep.name}
                                secondary={`${rep.color} · ${rep.visibility} · ${rep.moveCount} moves`}
                            />
                        </ListItemButton>
                    ))}
                </List>
            )}
        </Stack>
    );
}
