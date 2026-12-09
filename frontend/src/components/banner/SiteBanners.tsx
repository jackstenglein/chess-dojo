import { listBanners, listPublicBanners } from '@/api/bannerApi';
import {
    Banner,
    BANNER_REAPPEAR_MS,
    BANNER_TYPE,
    bannersForMember,
    bannersForVisitors,
} from '@jackstenglein/chess-dojo-common/src/banner/api';
import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import { Close, Edit } from '@mui/icons-material';
import { IconButton, Stack, Tooltip } from '@mui/material';
import { useTranslations } from 'next-intl';
import { MouseEvent, useEffect, useState } from 'react';
import { useLocalStorage } from 'usehooks-ts';
import { BannerEditor } from './BannerEditor';
import { BannerStrip } from './BannerStrip';
import { trackBannerEvent } from './trackBanners';

/** The id of the built-in banner, shown when banners can't be loaded. */
export const DEFAULT_BANNER_ID = 'default-wcc-2026';

/**
 * The banner shown when banners can't be loaded (e.g. before the banner service is
 * deployed): the World Championship sale. Game 1 of the match was on November 24,
 * 2026 and the tiebreaks, if needed, are on December 12, so it runs through the end of
 * December 12 (US Pacific). Its message and button text come from the translations.
 */
export const DEFAULT_BANNER: Omit<Banner, 'message' | 'linkLabel'> = {
    type: BANNER_TYPE,
    id: DEFAULT_BANNER_ID,
    enabled: true,
    audience: 'free',
    paidTiers: [],
    code: 'WCC2026',
    linkUrl: 'https://www.chessdojo.club/prices',
    dismissible: true,
    reappearsDaily: false,
    showToVisitors: false,
    color: 'orange',
    startsAt: '2026-11-24T00:00:00.000Z',
    endsAt: '2026-12-13T08:00:00.000Z',
    createdAt: '2026-11-24T00:00:00.000Z',
    updatedAt: '2026-11-24T00:00:00.000Z',
    updatedBy: '',
};

/** How long a click on a banner's button waits for the click to be recorded. */
const CLICK_WAIT_MS = 500;

/** Who is looking: a member on a tier (maybe an admin), or a visitor not signed in. */
export type BannerViewer = { tier: SubscriptionTier; isAdmin: boolean } | { visitor: true };

/**
 * The banners live now for the viewer, stacked in different colors, for TopBanners to
 * show under the navbar on every page: a member's, or those for visitors not signed in.
 * Members and visitors can close those that allow it. Admins can't close them but get a
 * pencil to edit each one; they make new banners at /admin/banners.
 */
export function SiteBanners(props: BannerViewer) {
    const visitor = 'visitor' in props;
    const isAdmin = !visitor && props.isAdmin;
    const tier = visitor ? undefined : props.tier;
    const t = useTranslations('banner');
    // undefined while loading.
    const [banners, setBanners] = useState<Banner[]>();
    const [editing, setEditing] = useState<Banner>();
    // When the banners were loaded; closed banners that reappear daily are checked against it.
    const [loadedAt, setLoadedAt] = useState(0);
    // When each banner was closed (ms since the epoch), by dismissKey.
    const [closed, setClosed] = useLocalStorage<Record<string, number>>('banners-closed', {});

    useEffect(() => {
        let cancelled = false;
        const show = (list: Banner[]) => {
            if (!cancelled) {
                setLoadedAt(Date.now());
                setBanners(list);
            }
        };
        if (visitor) {
            listPublicBanners()
                .then((resp) => show(resp.data.banners))
                .catch(() => show([]));
            return () => {
                cancelled = true;
            };
        }
        listBanners()
            .then((resp) => show(resp.data.banners))
            .catch(() =>
                show([
                    {
                        ...DEFAULT_BANNER,
                        message: t('defaultMessage'),
                        linkLabel: t('viewPrices'),
                    },
                ]),
            );
        return () => {
            cancelled = true;
        };
    }, [t, visitor]);

    const live = !banners
        ? []
        : tier === undefined
          ? bannersForVisitors(banners, new Date(loadedAt))
          : bannersForMember(banners, tier, new Date(loadedAt));
    const shown = live.filter((b) => isAdmin || !isClosed(b, closed[dismissKey(b)], loadedAt));
    // Admins' own looks are left out of the counts, as is the built-in banner.
    const counted = isAdmin ? [] : shown.filter((b) => b.id !== DEFAULT_BANNER_ID);
    const countedIds = counted.map((b) => b.id).join(',');

    useEffect(() => {
        if (countedIds) {
            void trackBannerEvent('view', countedIds.split(','), visitor);
        }
    }, [countedIds, visitor]);

    if (shown.length === 0) {
        return null;
    }

    const isCounted = (banner: Banner) => !isAdmin && banner.id !== DEFAULT_BANNER_ID;

    // The button leaves the page, which would cut off the request recording the click,
    // so a plain click waits for it a moment before going. Clicks that open a new tab
    // leave this page be.
    const onLinkClick = (event: MouseEvent<HTMLAnchorElement>, banner: Banner) => {
        if (!isCounted(banner)) {
            return;
        }
        const sent = trackBannerEvent('click', [banner.id], visitor);
        if (
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
        ) {
            return;
        }
        event.preventDefault();
        const href = event.currentTarget.href;
        void Promise.race([sent, new Promise((r) => setTimeout(r, CLICK_WAIT_MS))]).then(() =>
            window.location.assign(href),
        );
    };

    return (
        <>
            <Stack data-testid='banners'>
                {shown.map((banner) => (
                    <BannerStrip
                        key={banner.id}
                        banner={banner}
                        // They span the page under the navbar, so they stay square.
                        corners='none'
                        onLinkClick={(e) => onLinkClick(e, banner)}
                        actions={
                            isAdmin
                                ? banner.id !== DEFAULT_BANNER_ID && (
                                      <Tooltip title={t('edit')}>
                                          <IconButton
                                              data-testid='banner-edit'
                                              aria-label={t('edit')}
                                              color='inherit'
                                              size='small'
                                              onClick={() =>
                                                  setEditing(
                                                      banners?.find((b) => b.id === banner.id),
                                                  )
                                              }
                                          >
                                              <Edit fontSize='small' />
                                          </IconButton>
                                      </Tooltip>
                                  )
                                : banner.dismissible && (
                                      <IconButton
                                          aria-label={t('dismiss')}
                                          color='inherit'
                                          size='small'
                                          onClick={() => {
                                              if (isCounted(banner)) {
                                                  void trackBannerEvent(
                                                      'close',
                                                      [banner.id],
                                                      visitor,
                                                  );
                                              }
                                              setClosed({
                                                  ...closed,
                                                  [dismissKey(banner)]: Date.now(),
                                              });
                                          }}
                                      >
                                          <Close fontSize='small' />
                                      </IconButton>
                                  )
                        }
                    />
                ))}
            </Stack>

            {editing && (
                <BannerEditor
                    banner={editing}
                    onClose={() => setEditing(undefined)}
                    onSaved={(saved) => {
                        setBanners((prev) => prev?.map((b) => (b.id === saved.id ? saved : b)));
                        setEditing(undefined);
                    }}
                />
            )}
        </>
    );
}

/**
 * Whether the member closed the banner and it should stay closed: for good, or for a
 * day when the banner reappears daily.
 */
function isClosed(banner: Banner, closedAt: number | undefined, now: number): boolean {
    if (!banner.dismissible || closedAt === undefined) {
        return false;
    }
    return !banner.reappearsDaily || now - closedAt < BANNER_REAPPEAR_MS;
}

/**
 * The key under which a closed banner is remembered. A new message, code or start date
 * shows the banner again to those who closed it.
 */
function dismissKey(banner: Banner): string {
    return `${banner.id}:${hashString(banner.message + banner.code + banner.startsAt)}`;
}

/** A short, stable hash of a string. */
function hashString(value: string): string {
    let hash = 0;
    for (let i = 0; i < value.length; i++) {
        hash = (Math.imul(31, hash) + value.charCodeAt(i)) | 0;
    }
    return (hash >>> 0).toString(36);
}
