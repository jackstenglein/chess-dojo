'use client';

import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { Link } from '@/components/navigation/Link';
import { OpeningRepertoireSummary } from '@/database/openings';
import LoadingPage from '@/loading/LoadingPage';
import {
    List,
    ListItemButton,
    ListItemText,
    Stack,
    Typography,
} from '@mui/material';
import { useEffect } from 'react';

interface ProfileOpeningsSectionProps {
    username: string;
}

/**
 * Public profile section listing the member's public opening repertoires.
 */
export default function ProfileOpeningsSection({ username }: ProfileOpeningsSectionProps) {
    const api = useApi();
    const request = useRequest<OpeningRepertoireSummary[]>();

    useEffect(() => {
        if (!request.isSent()) {
            request.onStart();
            api.listPublicOpenings(username)
                .then((resp) => request.onSuccess(resp.data.repertoires))
                .catch((err) => request.onFailure(err));
        }
    }, [api, username, request]);

    if (request.isLoading() && !request.data) {
        return <LoadingPage />;
    }

    const repertoires = request.data ?? [];

    return (
        <Stack spacing={2}>
            <RequestSnackbar request={request} />
            <Typography variant='h6'>Public openings</Typography>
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
