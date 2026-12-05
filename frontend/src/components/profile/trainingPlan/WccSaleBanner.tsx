import { Check, Close, ContentCopy } from '@mui/icons-material';
import { Alert, Box, Button, IconButton, Tooltip } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { useLocalStorage } from 'usehooks-ts';

/**
 * The World Championship sale. Change the code or the dates here; the banner shows
 * itself only between `start` and `end`.
 *
 * Game 1 of the match was on November 24, 2026 and the tiebreaks, if needed, are
 * on December 12, so the sale runs through the end of December 12 (US Pacific).
 */
export const WCC_SALE = {
    code: 'WCC2026',
    percentOff: 25,
    start: '2026-11-24T00:00:00Z',
    end: '2026-12-13T08:00:00Z',
} as const;

/** Whether the sale is running at the given moment. */
export function isWccSaleActive(now: Date = new Date()): boolean {
    const time = now.getTime();
    return time >= Date.parse(WCC_SALE.start) && time < Date.parse(WCC_SALE.end);
}

/** The upgrade page. */
const PRICES_URL = 'https://www.chessdojo.club/prices';

const COPIED_MS = 2000;

/**
 * A one-line banner offering free-tier members the World Championship discount. It
 * shows only while the sale runs, and stays hidden once dismissed.
 */
export function WccSaleBanner() {
    const t = useTranslations('profile.trainingPlan.wccSale');
    const [dismissed, setDismissed] = useLocalStorage(
        `sale-banner-dismissed-${WCC_SALE.code}`,
        false,
    );
    const [copied, setCopied] = useState(false);
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

    useEffect(() => () => clearTimeout(timer.current), []);

    if (dismissed || !isWccSaleActive()) {
        return null;
    }

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(WCC_SALE.code);
        } catch {
            // The code is on screen and selectable, so a blocked clipboard costs little.
            return;
        }
        setCopied(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), COPIED_MS);
    };

    return (
        <Alert
            data-testid='wcc-sale-banner'
            severity='warning'
            variant='filled'
            icon={false}
            sx={{
                width: 1,
                py: 0,
                borderTopLeftRadius: 0,
                borderTopRightRadius: 0,
                alignItems: 'center',
                '& .MuiAlert-message': { py: 0.75, overflow: 'visible' },
                '& .MuiAlert-action': { pt: 0, mr: -0.5 },
            }}
            action={
                <>
                    <Button
                        href={PRICES_URL}
                        color='inherit'
                        size='small'
                        sx={{ whiteSpace: 'nowrap' }}
                    >
                        {t('viewPrices')}
                    </Button>
                    <IconButton
                        aria-label={t('dismiss')}
                        color='inherit'
                        size='small'
                        onClick={() => setDismissed(true)}
                    >
                        <Close fontSize='small' />
                    </IconButton>
                </>
            }
        >
            {t.rich('message', {
                percent: WCC_SALE.percentOff,
                code: () => (
                    <Tooltip title={copied ? t('copied') : t('copy')}>
                        <Box
                            component='button'
                            type='button'
                            onClick={() => void copy()}
                            sx={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 0.5,
                                mx: 0.25,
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
                            {WCC_SALE.code}
                            {copied ? (
                                <Check sx={{ fontSize: '0.9rem' }} />
                            ) : (
                                <ContentCopy sx={{ fontSize: '0.9rem' }} />
                            )}
                        </Box>
                    </Tooltip>
                ),
            })}
        </Alert>
    );
}
