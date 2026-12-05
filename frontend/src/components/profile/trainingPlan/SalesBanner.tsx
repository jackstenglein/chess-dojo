import { getSaleBanner } from '@/api/saleBannerApi';
import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import {
    isSaleBannerForTier,
    isSaleBannerLive,
    SALE_BANNER_PAID_TIERS,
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
 * comes from the translations (defaultMessage).
 */
export const DEFAULT_SALE_BANNER: Omit<SaleBannerFields, 'message'> = {
    enabled: true,
    audience: 'free',
    paidTiers: [],
    code: 'WCC2026',
    startsAt: '2026-11-24T00:00:00.000Z',
    endsAt: '2026-12-13T08:00:00.000Z',
};

/** The upgrade page. */
export const PRICES_URL = 'https://www.chessdojo.club/prices';

const COPIED_MS = 2000;

/**
 * A one-line sale banner. Members in its audience see it while the sale runs, until
 * they dismiss it. Admins always see it, with a button to edit it and a note on who
 * sees it.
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
    const audienceLabel = useAudienceLabel();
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
    };
    const live = isSaleBannerLive(banner);
    const [dismissed, setDismissed] = useLocalStorage(
        `sale-banner-dismissed-${banner.code}-${banner.startsAt}`,
        false,
    );

    const forViewer = live && isSaleBannerForTier(banner, tier);

    if (saved === undefined || (!isAdmin && (!forViewer || dismissed))) {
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
                    borderTopLeftRadius: 0,
                    borderTopRightRadius: 0,
                    alignItems: 'center',
                    px: 2,
                    '& .MuiAlert-message': { py: 0.75, overflow: 'visible' },
                    '& .MuiAlert-action': { pt: 0, mr: -0.5, pl: 2, alignItems: 'center', gap: 1 },
                }}
                action={
                    <>
                        {isAdmin && (
                            <Chip
                                data-testid='sale-banner-status'
                                size='small'
                                variant='outlined'
                                label={
                                    !banner.enabled
                                        ? t('status.off')
                                        : Date.now() < Date.parse(banner.startsAt)
                                          ? t('status.scheduled')
                                          : !live
                                            ? t('status.ended')
                                            : audienceLabel(banner)
                                }
                                sx={{
                                    color: 'inherit',
                                    borderColor: 'currentColor',
                                    // Who sees a live banner is also in the Edit tooltip, so on
                                    // narrower screens it gives way to keep the banner on one line.
                                    display: live ? { xs: 'none', lg: 'inline-flex' } : undefined,
                                }}
                            />
                        )}
                        {isAdmin ? (
                            <Tooltip
                                describeChild
                                title={t('shownTo', { audience: audienceLabel(banner) })}
                            >
                                <Button
                                    data-testid='sale-banner-edit'
                                    color='inherit'
                                    size='small'
                                    variant='outlined'
                                    startIcon={<Edit fontSize='small' />}
                                    onClick={() => setEditing(true)}
                                    sx={{ whiteSpace: 'nowrap' }}
                                >
                                    {t('edit')}
                                </Button>
                            </Tooltip>
                        ) : (
                            <IconButton
                                aria-label={t('dismiss')}
                                color='inherit'
                                size='small'
                                onClick={() => setDismissed(true)}
                            >
                                <Close fontSize='small' />
                            </IconButton>
                        )}
                    </>
                }
            >
                <Box
                    sx={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        columnGap: 1.5,
                        rowGap: 0.75,
                    }}
                >
                    <span>{banner.message}</span>
                    {banner.code && <CopyCode code={banner.code} />}
                    <Button
                        href={PRICES_URL}
                        variant='contained'
                        size='small'
                        disableElevation
                        sx={{
                            whiteSpace: 'nowrap',
                            bgcolor: 'common.white',
                            color: 'warning.dark',
                            fontWeight: 'bold',
                            py: 0.25,
                            '&:hover': { bgcolor: 'grey.100' },
                        }}
                    >
                        {t('viewPrices')}
                    </Button>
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

/** Returns a function giving a short label for who sees a banner, e.g. "Paid: Core". */
export function useAudienceLabel() {
    const t = useTranslations('profile.trainingPlan.saleBanner.audience');
    return (banner: Pick<SaleBannerFields, 'audience' | 'paidTiers'>) => {
        if (banner.audience !== 'paid') {
            return t(banner.audience);
        }
        const tiers = SALE_BANNER_PAID_TIERS.filter((tr) => banner.paidTiers.includes(tr));
        if (tiers.length === 0 || tiers.length === SALE_BANNER_PAID_TIERS.length) {
            return t('allPaid');
        }
        return t('somePaid', { tiers: tiers.map((tr) => t(`tiers.${tr}`)).join(', ') });
    };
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
