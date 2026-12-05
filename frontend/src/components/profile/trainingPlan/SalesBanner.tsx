import { getSaleBanner } from '@/api/saleBannerApi';
import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import {
    isSaleBannerForTier,
    isSaleBannerLive,
    SaleBannerFields,
} from '@jackstenglein/chess-dojo-common/src/saleBanner/api';
import { Check, Close, ContentCopy, Edit } from '@mui/icons-material';
import { Alert, Box, Button, Chip, IconButton, Tooltip } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { useLocalStorage } from 'usehooks-ts';
import { SalesBannerEditor } from './SalesBannerEditor';

/**
 * The banner shown until an admin saves one: the World Championship sale. Game 1
 * of the match was on November 24, 2026 and the tiebreaks, if needed, are on
 * December 12, so it runs through the end of December 12 (US Pacific). Its message
 * and button text come from the translations (defaultMessage, viewPrices).
 */
export const DEFAULT_SALE_BANNER: Omit<SaleBannerFields, 'message' | 'linkLabel'> = {
    enabled: true,
    audience: 'free',
    paidTiers: [],
    code: 'WCC2026',
    linkUrl: 'https://www.chessdojo.club/prices',
    dismissible: true,
    startsAt: '2026-11-24T00:00:00.000Z',
    endsAt: '2026-12-13T08:00:00.000Z',
};

const COPIED_MS = 2000;

/**
 * A one-line banner: a message, with an optional discount code and link button.
 * Members in its audience see it between its start and end, until they close it
 * (if it lets them). Admins always see it, with a button to edit it and a note when
 * members don't see it.
 */
export function SalesBanner({
    tier,
    isAdmin,
}: {
    /** The viewer's subscription tier. */
    tier: SubscriptionTier;
    isAdmin: boolean;
}) {
    const t = useTranslations('profile.trainingPlan.saleBanner');
    // undefined while loading. If the banner can't be loaded, the default is shown.
    const [saved, setSaved] = useState<SaleBannerFields | null>();
    const [editing, setEditing] = useState(false);

    useEffect(() => {
        let cancelled = false;
        getSaleBanner()
            .then((resp) => !cancelled && setSaved(resp.data.banner))
            .catch(() => !cancelled && setSaved(null));
        return () => {
            cancelled = true;
        };
    }, []);

    const banner: SaleBannerFields = saved ?? {
        ...DEFAULT_SALE_BANNER,
        message: t('defaultMessage'),
        linkLabel: t('viewPrices'),
    };
    const live = isSaleBannerLive(banner);
    const [dismissed, setDismissed] = useLocalStorage(
        // A new message, code or start date shows the banner again to those who closed it.
        `sale-banner-dismissed-${hashString(banner.message + banner.code + banner.startsAt)}`,
        false,
    );

    const forViewer = live && isSaleBannerForTier(banner, tier);

    if (saved === undefined || (!isAdmin && (!forViewer || (banner.dismissible && dismissed)))) {
        return null;
    }

    return (
        <>
            <Alert
                data-testid='sale-banner'
                severity='warning'
                variant='filled'
                icon={false}
                sx={{
                    width: 1,
                    py: 0,
                    px: 2,
                    borderTopLeftRadius: 0,
                    borderTopRightRadius: 0,
                    '& .MuiAlert-message': { width: 1, py: 0.75, overflow: 'visible' },
                }}
            >
                {/*
                 * The sale sits between two columns that share the space left over, an
                 * empty one and the controls, so it is centered in the banner. On phones it
                 * goes left.
                 */}
                <Box sx={{ display: 'flex', alignItems: 'center', columnGap: 2 }}>
                    <Box sx={{ flex: '1 1 0', display: { xs: 'none', md: 'block' } }} />
                    <Box
                        sx={{
                            flex: { xs: '1 1 auto', md: '0 1 auto' },
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            justifyContent: { xs: 'flex-start', md: 'center' },
                            columnGap: 2,
                            rowGap: 0.75,
                            fontSize: '0.95rem',
                            fontWeight: 500,
                            letterSpacing: '0.01em',
                        }}
                    >
                        <BannerMessage message={banner.message} />
                        {banner.code && <CopyCode code={banner.code} />}
                        {banner.linkUrl && (
                            <Button
                                href={banner.linkUrl}
                                variant='contained'
                                size='small'
                                disableElevation
                                sx={{
                                    whiteSpace: 'nowrap',
                                    bgcolor: 'grey.900',
                                    color: 'common.white',
                                    fontWeight: 700,
                                    letterSpacing: '0.04em',
                                    px: 1.5,
                                    py: 0.25,
                                    '&:hover': { bgcolor: 'common.black' },
                                }}
                            >
                                {banner.linkLabel}
                            </Button>
                        )}
                    </Box>
                    <Box
                        sx={{
                            flex: { md: '1 1 0' },
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'flex-end',
                            whiteSpace: 'nowrap',
                            gap: 1,
                            mr: -0.5,
                        }}
                    >
                        {isAdmin && !live && (
                            <Chip
                                data-testid='sale-banner-status'
                                size='small'
                                variant='outlined'
                                label={
                                    !banner.enabled
                                        ? t('status.off')
                                        : Date.now() < Date.parse(banner.startsAt)
                                          ? t('status.scheduled')
                                          : t('status.ended')
                                }
                                sx={{ color: 'inherit', borderColor: 'currentColor' }}
                            />
                        )}
                        {isAdmin ? (
                            <Tooltip title={t('edit')}>
                                <IconButton
                                    data-testid='sale-banner-edit'
                                    aria-label={t('edit')}
                                    color='inherit'
                                    size='small'
                                    onClick={() => setEditing(true)}
                                >
                                    <Edit fontSize='small' />
                                </IconButton>
                            </Tooltip>
                        ) : (
                            banner.dismissible && (
                                <IconButton
                                    aria-label={t('dismiss')}
                                    color='inherit'
                                    size='small'
                                    onClick={() => setDismissed(true)}
                                >
                                    <Close fontSize='small' />
                                </IconButton>
                            )
                        )}
                    </Box>
                </Box>
            </Alert>

            {editing && (
                <SalesBannerEditor
                    banner={banner}
                    onClose={() => setEditing(false)}
                    onSaved={(b) => {
                        setSaved(b);
                        setEditing(false);
                    }}
                />
            )}
        </>
    );
}

/** A short, stable hash of a string, for storage keys. */
function hashString(value: string): string {
    let hash = 0;
    for (let i = 0; i < value.length; i++) {
        hash = (Math.imul(31, hash) + value.charCodeAt(i)) | 0;
    }
    return (hash >>> 0).toString(36);
}

/**
 * The banner's message. A lead-in before the first colon ("World Championship sale:")
 * is set in bold.
 */
function BannerMessage({ message }: { message: string }) {
    const colon = message.indexOf(':');
    if (colon <= 0 || colon > 40) {
        return <span>{message}</span>;
    }
    return (
        <span>
            <Box component='strong' sx={{ fontWeight: 800 }}>
                {message.slice(0, colon + 1)}
            </Box>
            {message.slice(colon + 1)}
        </span>
    );
}

/** The discount code, which copies itself when clicked. */
function CopyCode({ code }: { code: string }) {
    const t = useTranslations('profile.trainingPlan.saleBanner');
    const [copied, setCopied] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

    useEffect(() => () => clearTimeout(timer.current), []);

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(code);
        } catch {
            // The code is on screen and selectable, so a blocked clipboard costs little.
            return;
        }
        setCopied(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), COPIED_MS);
    };

    return (
        <Tooltip title={copied ? t('copied') : t('copy')}>
            <Box
                component='button'
                type='button'
                onClick={() => void copy()}
                sx={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 0.5,
                    px: 0.75,
                    py: 0.125,
                    border: 1,
                    borderStyle: 'dashed',
                    borderColor: 'currentColor',
                    borderRadius: 1,
                    bgcolor: 'transparent',
                    color: 'inherit',
                    font: 'inherit',
                    fontFamily: 'monospace',
                    fontWeight: 'bold',
                    userSelect: 'all',
                    cursor: 'pointer',
                    verticalAlign: 'baseline',
                }}
            >
                {code}
                {copied ? (
                    <Check sx={{ fontSize: '0.9rem' }} />
                ) : (
                    <ContentCopy sx={{ fontSize: '0.9rem' }} />
                )}
            </Box>
        </Tooltip>
    );
}
