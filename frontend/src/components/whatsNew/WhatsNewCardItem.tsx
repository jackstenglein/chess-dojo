'use client';

import { WhatsNewCard } from '@jackstenglein/chess-dojo-common/src/whatsNew/api';
import CheckIcon from '@mui/icons-material/Check';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { Box, Card, CardActionArea, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { isExternalLink } from './useWhatsNewCardClick';
import { WhatsNewIconView } from './whatsNewIcons';

/** The size of the card's thumbnail, in px. */
const THUMBNAIL_SIZE = 56;

export interface WhatsNewCardItemProps {
    /** The card to show. Fields may be partial while an admin is drafting it. */
    card: Pick<WhatsNewCard, 'title' | 'description' | 'link' | 'icon'>;
    /** Whether to highlight the card as new. */
    unread?: boolean;
    /** Called when the card is clicked. Omit for a static preview. */
    onClick?: () => void;
    /** Called when the member marks the card read. Unread cards show the icon only when set. */
    onMarkRead?: () => void;
}

/** A compact, clickable What's New card: thumbnail, title, short description and a call to action. */
export function WhatsNewCardItem({ card, unread, onClick, onMarkRead }: WhatsNewCardItemProps) {
    const t = useTranslations('whatsNew');
    const external = isExternalLink(card.link);

    return (
        <Card
            variant='outlined'
            data-testid='whats-new-card'
            sx={{
                display: 'flex',
                alignItems: 'center',
                borderRadius: 2,
                borderColor: unread ? 'primary.main' : undefined,
                bgcolor: unread ? 'action.hover' : undefined,
            }}
        >
            <CardActionArea
                disabled={!onClick}
                onClick={onClick}
                sx={{ p: 1.25, minWidth: 0, '&.Mui-disabled': { opacity: 1 } }}
            >
                <Stack direction='row' spacing={1.5} sx={{ alignItems: 'center' }}>
                    <Box
                        sx={{
                            width: THUMBNAIL_SIZE,
                            height: THUMBNAIL_SIZE,
                            flexShrink: 0,
                            borderRadius: 1.5,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            bgcolor: 'primary.main',
                            color: 'primary.contrastText',
                        }}
                    >
                        <WhatsNewIconView icon={card.icon} />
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
                                {t('open')}
                            </Typography>
                            {external ? (
                                <OpenInNewIcon sx={{ fontSize: 14 }} />
                            ) : (
                                <ChevronRightIcon sx={{ fontSize: 16 }} />
                            )}
                        </Stack>
                    </Stack>
                </Stack>
            </CardActionArea>
            {unread && onMarkRead && (
                <Tooltip title={t('markRead')}>
                    <IconButton
                        size='small'
                        color='primary'
                        aria-label={`${t('markRead')}: ${card.title}`}
                        onClick={onMarkRead}
                        data-testid='whats-new-mark-card-read'
                        sx={{ flexShrink: 0, mx: 0.75 }}
                    >
                        <CheckIcon fontSize='small' />
                    </IconButton>
                </Tooltip>
            )}
        </Card>
    );
}
