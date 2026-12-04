'use client';

import { WhatsNewActions, WhatsNewCard } from '@jackstenglein/chess-dojo-common/src/whatsNew/api';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import SchoolIcon from '@mui/icons-material/School';
import { Box, Card, CardActionArea, CircularProgress, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { isExternalLink } from './useWhatsNewCardClick';

/** The size of the card's thumbnail, in px. */
const THUMBNAIL_SIZE = 56;

export interface WhatsNewCardItemProps {
    /** The card to show. Fields may be partial while an admin is drafting it. */
    card: Pick<WhatsNewCard, 'title' | 'description' | 'link' | 'imageUrl' | 'action'>;
    /** Whether to highlight the card as new. */
    unread?: boolean;
    /** Whether the member is already on the Starter Plan, for a Starter Plan card's label. */
    onStarterPlan?: boolean;
    /** Whether the card's click is in progress. */
    loading?: boolean;
    /** Called when the card is clicked. Omit for a static preview. */
    onClick?: () => void;
}

/** A compact, clickable What's New card: thumbnail, title, short description and a call to action. */
export function WhatsNewCardItem({
    card,
    unread,
    onStarterPlan,
    loading,
    onClick,
}: WhatsNewCardItemProps) {
    const t = useTranslations('whatsNew');
    const isStarter = card.action === WhatsNewActions.START_STARTER_PLAN;
    const external = !isStarter && isExternalLink(card.link);

    const cta = isStarter
        ? onStarterPlan
            ? t('continueStarterPlan')
            : t('startStarterPlan')
        : t('open');

    return (
        <Card
            variant='outlined'
            data-testid='whats-new-card'
            sx={{
                borderRadius: 2,
                borderColor: unread ? 'primary.main' : undefined,
                bgcolor: unread ? 'action.hover' : undefined,
            }}
        >
            <CardActionArea
                disabled={!onClick || loading}
                onClick={onClick}
                sx={{ p: 1.25, '&.Mui-disabled': { opacity: 1 } }}
            >
                <Stack direction='row' spacing={1.5} sx={{ alignItems: 'center' }}>
                    <Box
                        sx={{
                            width: THUMBNAIL_SIZE,
                            height: THUMBNAIL_SIZE,
                            flexShrink: 0,
                            borderRadius: 1.5,
                            overflow: 'hidden',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            bgcolor: 'primary.main',
                            color: 'primary.contrastText',
                        }}
                    >
                        {card.imageUrl ? (
                            <Box
                                component='img'
                                src={card.imageUrl}
                                alt=''
                                sx={{ width: 1, height: 1, objectFit: 'cover' }}
                            />
                        ) : isStarter ? (
                            <SchoolIcon />
                        ) : (
                            <AutoAwesomeIcon />
                        )}
                    </Box>

                    <Stack sx={{ minWidth: 0, flexGrow: 1 }}>
                        <Stack direction='row' spacing={1} sx={{ alignItems: 'center' }}>
                            <Typography
                                variant='subtitle2'
                                noWrap
                                sx={{ fontWeight: 700, minWidth: 0 }}
                            >
                                {card.title}
                            </Typography>
                            {unread && (
                                <Typography
                                    variant='caption'
                                    sx={{
                                        flexShrink: 0,
                                        px: 0.75,
                                        borderRadius: 1,
                                        bgcolor: 'primary.main',
                                        color: 'primary.contrastText',
                                        fontWeight: 700,
                                        lineHeight: 1.6,
                                    }}
                                >
                                    {t('new')}
                                </Typography>
                            )}
                        </Stack>
                        {card.description && (
                            <Typography
                                variant='body2'
                                color='text.secondary'
                                sx={{
                                    display: '-webkit-box',
                                    WebkitLineClamp: 2,
                                    WebkitBoxOrient: 'vertical',
                                    overflow: 'hidden',
                                    lineHeight: 1.35,
                                }}
                            >
                                {card.description}
                            </Typography>
                        )}
                        <Stack
                            direction='row'
                            spacing={0.25}
                            sx={{ alignItems: 'center', color: 'primary.main', mt: 0.25 }}
                        >
                            <Typography variant='caption' sx={{ fontWeight: 600 }}>
                                {cta}
                            </Typography>
                            {loading ? (
                                <CircularProgress size={12} sx={{ ml: 0.5 }} />
                            ) : external ? (
                                <OpenInNewIcon sx={{ fontSize: 14 }} />
                            ) : (
                                <ChevronRightIcon sx={{ fontSize: 16 }} />
                            )}
                        </Stack>
                    </Stack>
                </Stack>
            </CardActionArea>
        </Card>
    );
}
