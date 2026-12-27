'use client';

import { useWhatsNew } from '@/components/whatsNew/useWhatsNew';
import { WhatsNewList } from '@/components/whatsNew/WhatsNewList';
import LoadingPage from '@/loading/LoadingPage';
import DoneAllIcon from '@mui/icons-material/DoneAll';
import { Button, Container, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';

/** Lists every active What's New card. */
export function WhatsNewPage() {
    const t = useTranslations('whatsNew');
    const { cards, loading, error, isUnread, unreadCount, markSeen, markAllSeen } = useWhatsNew();

    if (loading) {
        return <LoadingPage />;
    }

    return (
        <Container maxWidth='sm' sx={{ py: 4 }}>
            <Stack
                direction='row'
                sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 2 }}
            >
                <Typography variant='h5'>{t('title')}</Typography>
                {unreadCount > 0 && (
                    <Button startIcon={<DoneAllIcon />} onClick={markAllSeen}>
                        {t('markAllRead')}
                    </Button>
                )}
            </Stack>
            {error ? (
                <Typography color='error'>{t('error')}</Typography>
            ) : !cards?.length ? (
                <Typography color='text.secondary'>{t('empty')}</Typography>
            ) : (
                <WhatsNewList cards={cards} isUnread={isUnread} onMarkRead={markSeen} />
            )}
        </Container>
    );
}
