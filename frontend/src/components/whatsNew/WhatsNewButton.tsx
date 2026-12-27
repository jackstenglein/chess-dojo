'use client';

import { useAuth } from '@/auth/Auth';
import { Link } from '@/components/navigation/Link';
import { isSiteContentAdmin } from '@jackstenglein/chess-dojo-common/src/database/user';
import DoneAllIcon from '@mui/icons-material/DoneAll';
import EditIcon from '@mui/icons-material/Edit';
import InboxIcon from '@mui/icons-material/Inbox';
import {
    Badge,
    Box,
    Button,
    CircularProgress,
    Divider,
    IconButton,
    ListItemIcon,
    MenuItem,
    Popover,
    Stack,
    Tooltip,
    Typography,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useWhatsNew } from './useWhatsNew';
import { WhatsNewList } from './WhatsNewList';

/** How many cards the navbar popover shows before "See all". */
const POPOVER_LIMIT = 5;

/** The navbar button that opens the What's New cards. Sits next to the notifications button. */
export function WhatsNewButton() {
    const t = useTranslations('whatsNew');
    const { cards, loading, error, isUnread, unreadCount, markSeen, markAllSeen, retry } =
        useWhatsNew();
    // Admins get a shortcut to edit, hide and delete the cards.
    const isAdmin = isSiteContentAdmin(useAuth().user);
    const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);

    // Opening the box does not mark anything read: the badge stays until the member
    // marks one or all of the cards read. Cards stay listed either way.
    const handleOpen = (event: React.MouseEvent<HTMLElement>) => {
        setAnchorEl(event.currentTarget);
        if (error) {
            retry();
        }
    };
    const handleClose = () => setAnchorEl(null);

    const shown = (cards ?? []).slice(0, POPOVER_LIMIT);
    const hasMore = (cards?.length ?? 0) > POPOVER_LIMIT;

    return (
        <>
            <Tooltip title={t('title')}>
                <IconButton data-testid='whats-new' onClick={handleOpen} sx={{ color: 'white' }}>
                    <Badge badgeContent={unreadCount} color='secondary' overlap='circular'>
                        <InboxIcon />
                    </Badge>
                </IconButton>
            </Tooltip>
            <Popover
                open={Boolean(anchorEl)}
                anchorEl={anchorEl}
                onClose={handleClose}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
                transformOrigin={{ vertical: 'top', horizontal: 'center' }}
                slotProps={{ paper: { sx: { width: 360, maxWidth: 'calc(100vw - 16px)' } } }}
            >
                <Stack sx={{ p: 1.5 }} spacing={1.25}>
                    <Stack
                        direction='row'
                        sx={{ alignItems: 'center', justifyContent: 'space-between', px: 0.5 }}
                    >
                        <Typography variant='subtitle1' sx={{ fontWeight: 700 }}>
                            {t('title')}
                        </Typography>
                        {unreadCount > 0 && (
                            <Button
                                size='small'
                                startIcon={<DoneAllIcon />}
                                onClick={markAllSeen}
                                data-testid='whats-new-mark-read'
                            >
                                {t('markAllRead')}
                            </Button>
                        )}
                    </Stack>
                    {loading ? (
                        <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
                            <CircularProgress size={24} />
                        </Box>
                    ) : error ? (
                        <Typography color='error' variant='body2' sx={{ px: 0.5 }}>
                            {t('error')}
                        </Typography>
                    ) : shown.length === 0 ? (
                        <Typography color='text.secondary' variant='body2' sx={{ px: 0.5 }}>
                            {t('empty')}
                        </Typography>
                    ) : (
                        <WhatsNewList
                            cards={shown}
                            isUnread={isUnread}
                            onMarkRead={markSeen}
                            onDone={handleClose}
                        />
                    )}
                    {(hasMore || isAdmin) && (
                        <>
                            <Divider />
                            <Stack direction='row' sx={{ justifyContent: 'center', gap: 1 }}>
                                {hasMore && (
                                    <Button
                                        component={Link}
                                        href='/whats-new'
                                        size='small'
                                        onClick={handleClose}
                                    >
                                        {t('seeAll')}
                                    </Button>
                                )}
                                {isAdmin && (
                                    <Button
                                        component={Link}
                                        href='/admin/whats-new'
                                        size='small'
                                        startIcon={<EditIcon />}
                                        onClick={handleClose}
                                        data-testid='whats-new-manage'
                                    >
                                        {t('manage')}
                                    </Button>
                                )}
                            </Stack>
                        </>
                    )}
                </Stack>
            </Popover>
        </>
    );
}

/** The What's New entry of the navbar's overflow menu on narrow screens. */
export function WhatsNewMenuItem() {
    const t = useTranslations('whatsNew');
    const { unreadCount } = useWhatsNew();
    return (
        <MenuItem component={Link} href='/whats-new'>
            <ListItemIcon>
                <Badge badgeContent={unreadCount} color='secondary' overlap='circular'>
                    <InboxIcon />
                </Badge>
            </ListItemIcon>
            <Typography sx={{ textAlign: 'center' }}>{t('title')}</Typography>
        </MenuItem>
    );
}
