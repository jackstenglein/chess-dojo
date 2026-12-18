'use client';

import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { Link } from '@/components/navigation/Link';
import { OpeningRepertoire } from '@/database/openings';
import LoadingPage from '@/loading/LoadingPage';
import { Alert, Button, Container, Stack, Typography } from '@mui/material';
import { useEffect } from 'react';

interface OpeningsPracticePageProps {
    owner: string;
    id: string;
}

/**
 * Minimal practice entry into Play Bot with a repertoire-constrained bot path.
 */
export default function OpeningsPracticePage({ owner, id }: OpeningsPracticePageProps) {
    const api = useApi();
    const request = useRequest<OpeningRepertoire>();

    useEffect(() => {
        if (request.isSent()) {
            return;
        }
        request.onStart();
        api.getOpening(owner, id)
            .then((resp) => request.onSuccess(resp.data.repertoire))
            .catch((err) => request.onFailure(err));
    }, [api, owner, id, request]);

    if (request.isLoading() && !request.data) {
        return <LoadingPage />;
    }

    const repertoire = request.data;
    if (!repertoire) {
        return (
            <Container maxWidth='sm' sx={{ py: 4 }}>
                <RequestSnackbar request={request} />
                <Alert severity='error'>Could not load repertoire.</Alert>
            </Container>
        );
    }

    const href = `/play-bot?color=${repertoire.color}&openingsOwner=${encodeURIComponent(owner)}&openingsId=${encodeURIComponent(id)}`;

    return (
        <Container maxWidth='sm' sx={{ py: 4 }}>
            <RequestSnackbar request={request} />
            <Stack spacing={2}>
                <Typography variant='h5'>Practice vs bot</Typography>
                <Typography variant='body2' color='text.secondary'>
                    Practice “{repertoire.name}” as {repertoire.color}. While in book, the bot stays
                    on your repertoire moves.
                </Typography>
                <Button component={Link} href={href} variant='contained'>
                    Start in Play Bot
                </Button>
                <Button component={Link} href={`/openings/${owner}/${id}`} size='small'>
                    ← Back to repertoire
                </Button>
            </Stack>
        </Container>
    );
}
