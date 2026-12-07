import { BannerColor, BannerFields } from '@jackstenglein/chess-dojo-common/src/banner/api';
import { Check, ContentCopy } from '@mui/icons-material';
import { Box, Button, Tooltip } from '@mui/material';
import { useTranslations } from 'next-intl';
import { MouseEvent, ReactNode, useEffect, useRef, useState } from 'react';

/** Each banner color's background and text. */
export const BANNER_PALETTE: Record<BannerColor, { bg: string; text: string }> = {
    orange: { bg: '#f57c00', text: 'rgba(0, 0, 0, 0.87)' },
    blue: { bg: '#1976d2', text: '#fff' },
    green: { bg: '#2e7d32', text: '#fff' },
    purple: { bg: '#7b1fa2', text: '#fff' },
};

const COPIED_MS = 2000;

/**
 * One banner: its message, centered, with its code and link button, and any controls
 * (close, edit) at the right. Banners stack under the profile tabs, so there only the
 * bottom one has rounded corners.
 */
export function BannerStrip({
    banner,
    corners = 'bottom',
    actions,
    onLinkClick,
    'data-testid': testId = 'banner',
}: {
    banner: Pick<BannerFields, 'message' | 'code' | 'linkUrl' | 'linkLabel' | 'color'>;
    /**
     * Which corners are rounded: the bottom ones for the last banner hanging from the
     * tabs, none for the others above it, all when it stands alone (admin pages).
     */
    corners?: 'bottom' | 'none' | 'all';
    /** Controls shown at the right, such as close or edit. */
    actions?: ReactNode;
    /** Called when the link button is clicked. It may hold off the navigation. */
    onLinkClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
    'data-testid'?: string;
}) {
    const t = useTranslations('banner');
    const palette = BANNER_PALETTE[banner.color];

    return (
        <Box
            component='section'
            aria-label={t('label')}
            data-testid={testId}
            sx={{
                width: 1,
                px: 2,
                py: 0.75,
                bgcolor: palette.bg,
                color: palette.text,
                borderRadius: { bottom: '0 0 4px 4px', none: 0, all: '4px' }[corners],
            }}
        >
            {/*
             * The message sits between two columns that share the space left over, an
             * empty one and the controls, so it is centered in the banner. On phones it
             * goes left.
             */}
            <Box sx={{ display: 'flex', alignItems: 'center', columnGap: 2, minHeight: 28 }}>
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
                        lineHeight: 1.43,
                    }}
                >
                    <BannerMessage message={banner.message} />
                    {banner.code && <CopyCode code={banner.code} />}
                    {banner.linkUrl && (
                        <Button
                            href={banner.linkUrl}
                            onClick={onLinkClick}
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
                    {actions}
                </Box>
            </Box>
        </Box>
    );
}

/** The banner's message. A lead-in before the first colon ("Heads up:") is set in bold. */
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
    const t = useTranslations('banner');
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
