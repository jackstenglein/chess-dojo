'use client';

import { deleteBanner, listBanners } from '@/api/bannerApi';
import { BannerEditor, newBannerFields } from '@/components/banner/BannerEditor';
import { BannerStrip } from '@/components/banner/BannerStrip';
import { DEFAULT_BANNER } from '@/components/banner/SiteBanners';
import { Link } from '@/components/navigation/Link';
import LoadingPage from '@/loading/LoadingPage';
import {
    Banner,
    BANNER_COLORS,
    BANNER_PAID_TIERS,
    BannerFields,
    BannerStats,
    EMPTY_BANNER_STATS,
    isBannerLive,
} from '@jackstenglein/chess-dojo-common/src/banner/api';
import { Add, ArrowBack, Delete, Edit, EmojiEvents, NoteAdd } from '@mui/icons-material';
import {
    Alert,
    Box,
    Button,
    Chip,
    Container,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
    IconButton,
    ListItemIcon,
    ListItemText,
    Menu,
    MenuItem,
    Stack,
    Tooltip,
    Typography,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

type Status = 'live' | 'scheduled' | 'ended' | 'hidden';

/** Where a banner stands now. */
function bannerStatus(banner: Banner, now = Date.now()): Status {
    if (!banner.enabled) {
        return 'hidden';
    }
    if (now < Date.parse(banner.startsAt)) {
        return 'scheduled';
    }
    return isBannerLive(banner, new Date(now)) ? 'live' : 'ended';
}

const STATUS_COLORS: Record<Status, 'success' | 'info' | 'default'> = {
    live: 'success',
    scheduled: 'info',
    ended: 'default',
    hidden: 'default',
};

/**
 * Lets admins make, edit and delete the banners shown under the profile tabs. Each
 * banner has its own audience, dates and color; members see every live one for them.
 */
export function AdminBannersPage() {
    const t = useTranslations('banner.admin');
    const tBanner = useTranslations('banner');
    const tAudience = useTranslations('banner.audience');
    const [banners, setBanners] = useState<Banner[]>();
    const [stats, setStats] = useState<Record<string, BannerStats>>({});
    const [editing, setEditing] = useState<Banner | BannerFields>();
    const [newMenu, setNewMenu] = useState<HTMLElement | null>(null);
    const [toDelete, setToDelete] = useState<Banner>();
    const [deleteError, setDeleteError] = useState(false);

    useEffect(() => {
        listBanners(true)
            .then((resp) => {
                setBanners(resp.data.banners);
                setStats(resp.data.stats ?? {});
            })
            // Before the banner service is deployed there is nothing to list.
            .catch(() => setBanners([]));
    }, []);

    const audienceLabel = (banner: Banner) => {
        if (banner.audience !== 'paid') {
            return tAudience(banner.audience);
        }
        const tiers = BANNER_PAID_TIERS.filter((tr) => banner.paidTiers.includes(tr));
        if (tiers.length === 0 || tiers.length === BANNER_PAID_TIERS.length) {
            return tAudience('allPaid');
        }
        return tAudience('somePaid', {
            tiers: tiers.map((tr) => tAudience(`tiers.${tr}`)).join(', '),
        });
    };

    // One line of counts, e.g. "Members: seen by 1,240 · 312 clicked (25%) · 80 closed".
    const statsLine = (
        label: 'statsMembers' | 'statsVisitors',
        views: number,
        clicks: number,
        closes: number,
        dismissible: boolean,
    ) =>
        [
            t(label, { views }),
            views > 0
                ? t('statsClickedRate', { clicks, rate: clicks / views })
                : t('statsClicked', { clicks }),
            ...(dismissible || closes > 0 ? [t('statsClosed', { closes })] : []),
        ].join(' · ');

    const onNew = () => {
        // A color no live banner uses yet, so a new banner stands apart from them.
        const used = new Set(
            (banners ?? []).filter((b) => bannerStatus(b) === 'live').map((b) => b.color),
        );
        setEditing(newBannerFields(BANNER_COLORS.find((c) => !used.has(c)) ?? 'orange'));
    };

    // The World Championship sale, ready to save as a new banner.
    const onWccTemplate = () => {
        const { type, id, createdAt, updatedAt, updatedBy, ...fields } = DEFAULT_BANNER;
        setEditing({
            ...fields,
            message: tBanner('defaultMessage'),
            linkLabel: tBanner('viewPrices'),
        });
    };

    const onSaved = (saved: Banner) => {
        setBanners((prev) =>
            [...(prev ?? []).filter((b) => b.id !== saved.id), saved].sort(
                (a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt),
            ),
        );
        setEditing(undefined);
    };

    const onDelete = async () => {
        if (!toDelete) {
            return;
        }
        setDeleteError(false);
        try {
            await deleteBanner(toDelete.id);
            setBanners((prev) => prev?.filter((b) => b.id !== toDelete.id));
            setStats(({ [toDelete.id]: _, ...rest }) => rest);
            setToDelete(undefined);
        } catch {
            setDeleteError(true);
        }
    };

    return (
        <Container maxWidth='md' sx={{ py: 5 }}>
            <Stack direction='row' sx={{ alignItems: 'center', gap: 1, mb: 1 }}>
                <IconButton component={Link} href='/admin' aria-label={t('back')}>
                    <ArrowBack />
                </IconButton>
                <Typography variant='h5' sx={{ flex: 1 }}>
                    {t('title')}
                </Typography>
                <Button
                    variant='contained'
                    startIcon={<Add />}
                    onClick={(e) => setNewMenu(e.currentTarget)}
                >
                    {t('newBanner')}
                </Button>
                <Menu
                    anchorEl={newMenu}
                    open={!!newMenu}
                    onClose={() => setNewMenu(null)}
                    anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                    transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                >
                    <MenuItem
                        onClick={() => {
                            setNewMenu(null);
                            onNew();
                        }}
                    >
                        <ListItemIcon>
                            <NoteAdd fontSize='small' />
                        </ListItemIcon>
                        <ListItemText>{t('blankBanner')}</ListItemText>
                    </MenuItem>
                    <MenuItem
                        onClick={() => {
                            setNewMenu(null);
                            onWccTemplate();
                        }}
                    >
                        <ListItemIcon>
                            <EmojiEvents fontSize='small' />
                        </ListItemIcon>
                        <ListItemText>{t('wccTemplate')}</ListItemText>
                    </MenuItem>
                </Menu>
            </Stack>
            <Typography color='text.secondary' sx={{ mb: 3 }}>
                {t('description')}
            </Typography>

            {!banners ? (
                <LoadingPage />
            ) : banners.length === 0 ? (
                <Typography color='text.secondary'>{t('empty')}</Typography>
            ) : (
                <Stack spacing={3}>
                    {banners.map((banner) => {
                        const status = bannerStatus(banner);
                        const counts = stats[banner.id] ?? EMPTY_BANNER_STATS;
                        return (
                            <Box key={banner.id} data-testid='admin-banner'>
                                <Box sx={{ opacity: status === 'live' ? 1 : 0.6 }}>
                                    <BannerStrip
                                        banner={banner}
                                        corners='all'
                                        actions={
                                            <>
                                                <Tooltip title={t('edit')}>
                                                    <IconButton
                                                        aria-label={t('edit')}
                                                        color='inherit'
                                                        size='small'
                                                        onClick={() => setEditing(banner)}
                                                    >
                                                        <Edit fontSize='small' />
                                                    </IconButton>
                                                </Tooltip>
                                                <Tooltip title={t('delete')}>
                                                    <IconButton
                                                        aria-label={t('delete')}
                                                        color='inherit'
                                                        size='small'
                                                        onClick={() => setToDelete(banner)}
                                                    >
                                                        <Delete fontSize='small' />
                                                    </IconButton>
                                                </Tooltip>
                                            </>
                                        }
                                    />
                                </Box>
                                <Stack
                                    direction='row'
                                    sx={{
                                        mt: 1,
                                        gap: 1,
                                        flexWrap: 'wrap',
                                        alignItems: 'center',
                                    }}
                                >
                                    <Chip
                                        size='small'
                                        color={STATUS_COLORS[status]}
                                        label={t(`status.${status}`)}
                                    />
                                    <Typography variant='body2' color='text.secondary'>
                                        {audienceLabel(banner)}
                                        {banner.showToVisitors && ` + ${t('visitors')}`}
                                        {' · '}
                                        {t('dates', {
                                            start: new Date(banner.startsAt),
                                            end: new Date(banner.endsAt),
                                        })}
                                        {' · '}
                                        {!banner.dismissible
                                            ? t('notClosable')
                                            : banner.reappearsDaily
                                              ? t('closableDaily')
                                              : t('closable')}
                                    </Typography>
                                </Stack>
                                <Typography
                                    variant='body2'
                                    color='text.secondary'
                                    data-testid='admin-banner-stats'
                                    sx={{ mt: 0.5 }}
                                >
                                    {statsLine(
                                        'statsMembers',
                                        counts.views,
                                        counts.clicks,
                                        counts.closes,
                                        banner.dismissible,
                                    )}
                                    {(banner.showToVisitors || counts.visitorViews > 0) && (
                                        <>
                                            <br />
                                            {statsLine(
                                                'statsVisitors',
                                                counts.visitorViews,
                                                counts.visitorClicks,
                                                counts.visitorCloses,
                                                banner.dismissible,
                                            )}
                                        </>
                                    )}
                                </Typography>
                            </Box>
                        );
                    })}
                </Stack>
            )}

            {editing && (
                <BannerEditor
                    banner={editing}
                    onClose={() => setEditing(undefined)}
                    onSaved={onSaved}
                />
            )}

            <Dialog open={Boolean(toDelete)} onClose={() => setToDelete(undefined)}>
                <DialogTitle>{t('deleteTitle')}</DialogTitle>
                <DialogContent>
                    <DialogContentText>{t('deleteBody')}</DialogContentText>
                    {deleteError && (
                        <Alert severity='error' sx={{ mt: 2 }}>
                            {t('deleteError')}
                        </Alert>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setToDelete(undefined)}>{t('cancel')}</Button>
                    <Button color='error' onClick={() => void onDelete()}>
                        {t('delete')}
                    </Button>
                </DialogActions>
            </Dialog>
        </Container>
    );
}
