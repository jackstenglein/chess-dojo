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
    /** When true, show the same Shared / Drill / New repertoire actions as /openings. */
    isOwnProfile?: boolean;
}

/**
 * Public profile section listing the member's public opening repertoires.
 * Own profile also gets the openings home action buttons.
 */
export default function ProfileOpeningsSection({
    username,
    isOwnProfile = false,
}: ProfileOpeningsSectionProps) {
    const api = useApi();
    const request = useRequest<OpeningRepertoireSummary[]>();

    const refresh = useCallback(() => {
        request.onStart();
        api.listPublicOpenings(username)
            .then((resp) => request.onSuccess(resp.data.repertoires))
            .catch((err) => request.onFailure(err));
    }, [api, username, request]);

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
                <Typography variant='h6'>Public openings</Typography>
                {isOwnProfile && (
                    <OpeningsHomeActions
                        onCreated={() => {
                            // Public list only includes public repertoires; refresh either way.
                            refresh();
                        }}
                    />
                )}
            </Stack>
            {repertoires.length === 0 ? (
                <Typography color='text.secondary'>No public repertoires.</Typography>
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
                                secondary={`${rep.color} · ${rep.moveCount} moves`}
                            />
                        </ListItemButton>
                    ))}
                </List>
            )}
        </Stack>
    );
}
