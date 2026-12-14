'use client';

import { useAuth } from '@/auth/Auth';
import { Link } from '@/components/navigation/Link';
import { Container, Divider, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { adminToolsFor } from './adminTools';

export default function Page() {
    const { user } = useAuth();
    const t = useTranslations('study.admin');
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
                {user?.isAdmin && <Link href='/admin/courses/study'>{t('title')}</Link>}
            </Stack>
        </Container>
    );
}
