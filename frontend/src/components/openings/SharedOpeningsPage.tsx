'use client';

import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { useAuth } from '@/auth/Auth';
import { Link } from '@/components/navigation/Link';
import { OpeningRepertoireSummary } from '@/database/openings';
import LoadingPage from '@/loading/LoadingPage';
import {
    Alert,
    Container,
    List,
    ListItemButton,
    ListItemText,
    Stack,
    Typography,
} from '@mui/material';
import { useEffect } from 'react';

/**
 * Lists repertoires shared with the current user (Viewer/Editor).
 */
export default function SharedOpeningsPage() {
    const api = useApi();
    const { user } = useAuth();
    const request = useRequest<OpeningRepertoireSummary[]>();

    useEffect(() => {
        if (!user || request.isSent()) {
            return;
        }
        request.onStart();
        api.listSharedOpenings()
            .then((resp) => request.onSuccess(resp.data.repertoires))
            .catch((err) => request.onFailure(err));
    }, [api, user, request]);

    if (!user) {
        return (
            <Container maxWidth='md' sx={{ py: 4 }}>
                <Alert severity='info'>Sign in to see repertoires shared with you.</Alert>
            </Container>
        );
    }

    if (request.isLoading() && !request.data) {
        return <LoadingPage />;
    }

    const repertoires = request.data ?? [];

    return (
        <Container maxWidth='md' sx={{ py: 4 }}>
            <RequestSnackbar request={request} />
            <Stack spacing={2}>
                <Typography variant='h4'>Shared with me</Typography>
                <ButtonBack />
                {repertoires.length === 0 ? (
                    <Typography color='text.secondary'>
                        No repertoires have been shared with you yet.
                    </Typography>
                ) : (
                    <List>
                        {repertoires.map((rep) => (
                            <ListItemButton
                                key={`${rep.owner}/${rep.id}`}
                                component={Link}
                                href={`/openings/${rep.owner}/${rep.id}`}
                            >
                                <ListItemText
                                    primary={rep.name}
                                    secondary={`${rep.owner} · ${rep.color} · ${rep.moveCount} moves`}
                                />
                            </ListItemButton>
                        ))}
                    </List>
                )}
            </Stack>
        </Container>
    );
}

function ButtonBack() {
    return (
        <Typography variant='body2'>
            <Link href='/openings'>← Back to Openings</Link>
        </Typography>
    );
}
