'use client';

import { useWhatsNew } from '@/components/whatsNew/useWhatsNew';
import { WhatsNewList } from '@/components/whatsNew/WhatsNewList';
import LoadingPage from '@/loading/LoadingPage';
import { Container, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

/** Lists every active What's New card. */
export function WhatsNewPage() {
    const t = useTranslations('whatsNew');
    const { cards, loading, error, lastSeen, markAllSeen } = useWhatsNew();
    const [initialLastSeen] = useState(lastSeen);

    useEffect(() => {
        markAllSeen();
    }, [markAllSeen]);

    if (loading) {
        return <LoadingPage />;
    }

    return (
        <Container maxWidth='sm' sx={{ py: 4 }}>
            <Typography variant='h5' sx={{ mb: 2 }}>
                {t('title')}
            </Typography>
            {error ? (
                <Typography color='error'>{t('error')}</Typography>
            ) : !cards?.length ? (
                <Typography color='text.secondary'>{t('empty')}</Typography>
            ) : (
                <WhatsNewList cards={cards} lastSeen={initialLastSeen} />
            )}
        </Container>
    );
}
