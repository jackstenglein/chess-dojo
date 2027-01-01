'use client';

import { WhatsNewCard } from '@jackstenglein/chess-dojo-common/src/whatsNew/api';
import CheckIcon from '@mui/icons-material/Check';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import {
    alpha,
    Box,
    Card,
    CardActionArea,
    IconButton,
    Stack,
    Tooltip,
    Typography,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { isExternalLink } from './useWhatsNewCardClick';
import { WhatsNewIconView } from './whatsNewIcons';

/** The size of the card's thumbnail, in px. */
const THUMBNAIL_SIZE = 56;

/** The two ends of each card's gradient. Cards in a list take them in turn. */
const TONES = [
    ['#f7971e', '#ef4a6b'],
    ['#7b5cff', '#3aa0ff'],
    ['#00a884', '#2bb8e4'],
    ['#e0409c', '#8e54e9'],
    ['#e9a01b', '#ee5a36'],
    ['#2f7bed', '#14b8a6'],
];

export interface WhatsNewCardItemProps {
    /** The card to show. Fields may be partial while an admin is drafting it. */
    card: Pick<WhatsNewCard, 'title' | 'description' | 'link' | 'icon'>;
    /** The card's place in its list, which picks its colors. */
    index?: number;
    /** Whether to highlight the card as new. */
    unread?: boolean;
    /** Called when the card is clicked. Omit for a static preview. */
    onClick?: () => void;
    /** Called when the member marks the card read. Unread cards show the icon only when set. */
    onMarkRead?: () => void;
}

/** A compact, clickable What's New card: thumbnail, title, short description and a call to action. */
export function WhatsNewCardItem({
    card,
    index = 0,
    unread,
    onClick,
    onMarkRead,
}: WhatsNewCardItemProps) {
    const t = useTranslations('whatsNew');
    const external = isExternalLink(card.link);
    const [from, to] = TONES[index % TONES.length];
    const gradient = `linear-gradient(135deg, ${from}, ${to})`;

    return (
        <Card
            variant='outlined'
            data-testid='whats-new-card'
            sx={{
                display: 'flex',
                alignItems: 'center',
                position: 'relative',
                borderRadius: 3,
                borderColor: alpha(from, unread ? 0.6 : 0.25),
                backgroundImage: `linear-gradient(115deg, ${alpha(from, unread ? 0.24 : 0.1)}, ${alpha(to, unread ? 0.1 : 0.03)} 75%)`,
                transition: 'transform 200ms ease, box-shadow 200ms ease, border-color 200ms ease',
                // A band of light that crosses the card on hover.
                '&::after': {
                    content: '""',
                    position: 'absolute',
                    inset: 0,
                    pointerEvents: 'none',
                    background:
                        'linear-gradient(105deg, transparent 40%, rgba(255, 255, 255, 0.14) 50%, transparent 60%)',
                    transform: 'translateX(-100%)',
                },
                ...(onClick && {
                    '&:hover': {
                        transform: 'translateY(-2px)',
                        borderColor: from,
                        boxShadow: `0 8px 24px -8px ${alpha(from, 0.55)}`,
                    },
                    '&:hover::after': {
                        transform: 'translateX(100%)',
                        transition: 'transform 700ms ease',
                    },
                    // The gray wash would stop short of the button beside it.
                    '&:hover .MuiCardActionArea-focusHighlight': { opacity: 0 },
                    '&:hover .whats-new-icon': { transform: 'scale(1.06) rotate(-4deg)' },
                    '&:hover .whats-new-arrow': { transform: 'translateX(3px)' },
                }),
                '@media (prefers-reduced-motion: reduce)': {
                    '&, & *, &::after': {
                        transition: 'none !important',
                        transform: 'none !important',
                    },
                    '&::after': { display: 'none' },
                },
            }}
        >
            <CardActionArea
                disabled={!onClick}
                onClick={onClick}
                sx={{ p: 1.25, minWidth: 0, '&.Mui-disabled': { opacity: 1 } }}
            >
                <Stack direction='row' spacing={1.5} sx={{ alignItems: 'center' }}>
                    <Box
                        className='whats-new-icon'
                        sx={{
                            width: THUMBNAIL_SIZE,
                            height: THUMBNAIL_SIZE,
                            flexShrink: 0,
                            borderRadius: 2.5,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            background: gradient,
                            color: 'white',
                            boxShadow: `inset 0 1px 0 rgba(255, 255, 255, 0.35), 0 4px 12px -4px ${alpha(to, 0.7)}`,
                            transition: 'transform 200ms ease',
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
                                        background: gradient,
                                        color: 'white',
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
                            sx={{ alignItems: 'center', mt: 0.25 }}
                        >
                            <Typography variant='caption' sx={{ fontWeight: 600 }}>
                                {t('open')}
                            </Typography>
                            {external ? (
                                <OpenInNewIcon
                                    className='whats-new-arrow'
                                    sx={{
                                        fontSize: 14,
                                        color: from,
                                        transition: 'transform 200ms ease',
                                    }}
                                />
                            ) : (
                                <ChevronRightIcon
                                    className='whats-new-arrow'
                                    sx={{
                                        fontSize: 16,
                                        color: from,
                                        transition: 'transform 200ms ease',
                                    }}
                                />
                            )}
                        </Stack>
                    </Stack>
                </Stack>
            </CardActionArea>
            {unread && onMarkRead && (
                <Tooltip title={t('markRead')}>
                    <IconButton
                        size='small'
                        aria-label={`${t('markRead')}: ${card.title}`}
                        onClick={onMarkRead}
                        data-testid='whats-new-mark-card-read'
                        sx={{ flexShrink: 0, mx: 0.75, color: from }}
                    >
                        <CheckIcon fontSize='small' />
                    </IconButton>
                </Tooltip>
            )}
        </Card>
    );
}
