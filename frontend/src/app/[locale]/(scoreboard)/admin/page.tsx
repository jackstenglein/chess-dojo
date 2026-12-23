'use client';

import { useAuth } from '@/auth/Auth';
import { Link } from '@/components/navigation/Link';
import { Container, Divider, Stack, Typography } from '@mui/material';
import { adminToolsFor } from './adminTools';

export default function Page() {
    const { user } = useAuth();
    return (
        <Container sx={{ py: 5 }}>
            <Typography variant='h5'>Admin Tools</Typography>
            <Divider />
            <Stack sx={{ mt: 2 }} spacing={1}>
                {adminToolsFor(user).map(({ href, label }) => (
                    <Link key={href} href={href}>
                        {label}
                    </Link>
                ))}
            </Stack>
        </Container>
    );
}
