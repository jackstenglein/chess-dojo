import { listBanners } from '@/api/bannerApi';
import {
    Banner,
    BANNER_TYPE,
    bannersForMember,
} from '@jackstenglein/chess-dojo-common/src/banner/api';
import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import { Close, Edit } from '@mui/icons-material';
import { IconButton, Stack, Tooltip } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useLocalStorage } from 'usehooks-ts';
import { BannerEditor } from './BannerEditor';
import { BannerStrip } from './BannerStrip';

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
    color: 'orange',
    startsAt: '2026-11-24T00:00:00.000Z',
    endsAt: '2026-12-13T08:00:00.000Z',
    createdAt: '2026-11-24T00:00:00.000Z',
    updatedAt: '2026-11-24T00:00:00.000Z',
    updatedBy: '',
};

/**
 * The banners for the viewer's tier that are live now, stacked under the profile tabs
 * in different colors. Members can close those that allow it. Admins can't close them
 * but get a pencil to edit each one; they make new banners at /admin/banners.
 */
export function SiteBanners({ tier, isAdmin }: { tier: SubscriptionTier; isAdmin: boolean }) {
    const t = useTranslations('banner');
    // undefined while loading.
    const [banners, setBanners] = useState<Banner[]>();
    const [editing, setEditing] = useState<Banner>();
    const [dismissed, setDismissed] = useLocalStorage<string[]>('banners-dismissed', []);

    useEffect(() => {
        let cancelled = false;
        listBanners()
            .then((resp) => !cancelled && setBanners(resp.data.banners))
            .catch(
                () =>
                    !cancelled &&
                    setBanners([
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
    }, [t]);

    if (!banners) {
        return null;
    }

    const shown = bannersForMember(banners, tier).filter(
        (b) => isAdmin || !b.dismissible || !dismissed.includes(dismissKey(b)),
    );
    if (shown.length === 0) {
        return null;
    }

    return (
        <>
            <Stack data-testid='banners'>
                {shown.map((banner, i) => (
                    <BannerStrip
                        key={banner.id}
                        banner={banner}
                        corners={i === shown.length - 1 ? 'bottom' : 'none'}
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
                                                      banners.find((b) => b.id === banner.id),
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
                                          onClick={() =>
                                              setDismissed([...dismissed, dismissKey(banner)])
                                          }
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
