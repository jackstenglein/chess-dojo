import { Box, SxProps, Theme } from '@mui/material';
import { ReactNode } from 'react';

/**
 * Device frames drawn in CSS around the Forger's screenshots: a laptop, a tablet and
 * a phone. The screen takes its child's shape, so the child sets the
 * aspect ratio.
 */

const BODY = 'linear-gradient(145deg, #3a3d45 0%, #1c1e24 45%, #2c2f36 100%)';
const EDGE = '1px solid rgba(255, 255, 255, 0.16)';
const DROP = '0 40px 90px -25px rgba(0, 0, 0, 0.9)';
/** A thin highlight inside the body's edge, like light on a metal rim. */
const RIM = 'inset 0 0 0 1px rgba(255, 255, 255, 0.06), inset 0 1px 0 rgba(255, 255, 255, 0.12)';

const screenSx: SxProps<Theme> = {
    position: 'relative',
    overflow: 'hidden',
    bgcolor: '#000',
    lineHeight: 0,
    '& img, & video': { display: 'block', width: '100%', height: 'auto' },
};

export function LaptopFrame({ children, sx }: { children: ReactNode; sx?: SxProps<Theme> }) {
    return (
        <Box sx={{ px: '4%', ...sx }}>
            <Box
                sx={{
                    position: 'relative',
                    p: { xs: '8px', md: '12px' },
                    pt: { xs: '14px', md: '20px' },
                    borderRadius: '18px 18px 0 0',
                    background: '#0b0c10',
                    border: EDGE,
                    borderBottom: 'none',
                    boxShadow: RIM,
                }}
            >
                {/* Camera */}
                <Box
                    aria-hidden
                    sx={{
                        position: 'absolute',
                        top: { xs: 5, md: 7 },
                        left: '50%',
                        width: 6,
                        height: 6,
                        ml: '-3px',
                        borderRadius: '50%',
                        bgcolor: '#1d2230',
                        boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.08)',
                    }}
                />
                <Box sx={{ ...screenSx, borderRadius: '4px' }}>{children}</Box>
            </Box>
            {/* Base */}
            <Box
                aria-hidden
                sx={{
                    position: 'relative',
                    mx: '-4.5%',
                    height: { xs: 10, md: 16 },
                    borderRadius: '2px 2px 14px 14px',
                    background: 'linear-gradient(180deg, #6b6f78 0%, #3c3f46 35%, #24262c 100%)',
                    boxShadow: DROP,
                    '&::after': {
                        content: '""',
                        position: 'absolute',
                        top: 0,
                        left: '50%',
                        width: '16%',
                        height: '45%',
                        transform: 'translateX(-50%)',
                        borderRadius: '0 0 10px 10px',
                        background: 'rgba(0, 0, 0, 0.35)',
                    },
                }}
            />
        </Box>
    );
}

export function TabletFrame({ children, sx }: { children: ReactNode; sx?: SxProps<Theme> }) {
    return (
        <Box
            sx={{
                p: { xs: '10px', md: '14px' },
                borderRadius: { xs: '24px', md: '32px' },
                background: BODY,
                border: EDGE,
                boxShadow: `${RIM}, ${DROP}`,
                ...sx,
            }}
        >
            <Box sx={{ ...screenSx, borderRadius: { xs: '14px', md: '18px' } }}>{children}</Box>
        </Box>
    );
}

export function PhoneFrame({ children, sx }: { children: ReactNode; sx?: SxProps<Theme> }) {
    const button = (top: string, height: string, side: 'left' | 'right') => ({
        content: '""',
        position: 'absolute' as const,
        top,
        [side]: -3,
        width: 3,
        height,
        borderRadius: 2,
        background: '#2a2d33',
    });
    return (
        <Box
            sx={{
                position: 'relative',
                p: '9px',
                borderRadius: '46px',
                background: BODY,
                border: EDGE,
                boxShadow: `${RIM}, ${DROP}`,
                '&::before': button('22%', '12%', 'left'),
                '&::after': button('26%', '16%', 'right'),
                ...sx,
            }}
        >
            <Box sx={{ ...screenSx, borderRadius: '38px' }}>{children}</Box>
        </Box>
    );
}
