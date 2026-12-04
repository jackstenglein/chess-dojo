'use client';

import { useAuth } from '@/auth/Auth';
import { Link } from '@/components/navigation/Link';
import EditIcon from '@mui/icons-material/Edit';
import NewReleasesIcon from '@mui/icons-material/NewReleases';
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
import { useEffect, useState } from 'react';
import { useWhatsNew } from './useWhatsNew';
import { WhatsNewList } from './WhatsNewList';

/** How many cards the navbar popover shows before "See all". */
const POPOVER_LIMIT = 5;

/** The navbar button that opens the What's New cards. Sits next to the notifications button. */
export function WhatsNewButton() {
    const t = useTranslations('whatsNew');
    const { cards, loading, error, lastSeen, unreadCount, markAllSeen, retry } = useWhatsNew();
    // Admins get a shortcut to edit, hide and delete the cards.
    const isAdmin = !!useAuth().user?.isAdmin;
    const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
    // The lastSeen value when the popover opened, so new cards stay highlighted while it is open.
    const [openedLastSeen, setOpenedLastSeen] = useState(lastSeen);

    const handleOpen = (event: React.MouseEvent<HTMLElement>) => {
        setOpenedLastSeen(lastSeen);
        setAnchorEl(event.currentTarget);
        if (error) {
            retry();
        }
    };
    const handleClose = () => setAnchorEl(null);

    // Cards that load while the box is open (e.g. after a retry) count as seen too.
    useEffect(() => {
        if (anchorEl && cards) {
            markAllSeen();
        }
    }, [anchorEl, cards, markAllSeen]);

    const shown = (cards ?? []).slice(0, POPOVER_LIMIT);
    const hasMore = (cards?.length ?? 0) > POPOVER_LIMIT;

    return (
        <>
            <Tooltip title={t('title')}>
                <IconButton data-testid='whats-new' onClick={handleOpen} sx={{ color: 'white' }}>
                    <Badge badgeContent={unreadCount} color='secondary' overlap='circular'>
                        <NewReleasesIcon />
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
                    <Typography variant='subtitle1' sx={{ fontWeight: 700, px: 0.5 }}>
                        {t('title')}
                    </Typography>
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
                            lastSeen={openedLastSeen}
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
                    <NewReleasesIcon />
                </Badge>
            </ListItemIcon>
            <Typography sx={{ textAlign: 'center' }}>{t('title')}</Typography>
        </MenuItem>
    );
}
