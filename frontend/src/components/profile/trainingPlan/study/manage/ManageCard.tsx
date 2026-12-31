import { useLightMode } from '@/style/useLightMode';
import { Card, getOverlayAlpha, Stack, SxProps, Theme, Typography } from '@mui/material';
import { ReactNode } from 'react';

/** Match the Reader catalog's elevation in dark mode. */
const ELEVATION = 3;

/** The sticky header needs an opaque color that matches the elevated card in dark mode. */
export function cardColor(light: boolean): string {
    const overlay = getOverlayAlpha(ELEVATION) * 100;
    return light
        ? 'var(--mui-palette-background-paper)'
        : `color-mix(in srgb, #fff ${overlay}%, var(--mui-palette-background-paper))`;
}

export function ManageCard({
    title,
    subtitle,
    action,
    children,
    sx = {},
    'data-testid': testId,
}: {
    title: string;
    subtitle?: string;
    action?: ReactNode;
    children: ReactNode;
    sx?: Exclude<SxProps<Theme>, readonly unknown[]>;
    'data-testid'?: string;
}) {
    const light = useLightMode();
    return (
        <Card
            elevation={light ? undefined : ELEVATION}
            variant={light ? 'outlined' : 'elevation'}
            sx={[
                {
                    boxShadow: 'none',
                    border: 1,
                    borderColor: 'divider',
                    borderRadius: 3,
                    p: { xs: 2, sm: 3 },
                },
                sx,
            ]}
            data-testid={testId}
        >
            <Stack
                direction='row'
                sx={{
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1,
                    mb: subtitle ? 0.5 : 2.5,
                }}
            >
                <Typography component='h2' variant='h6' sx={{ fontWeight: 600 }}>
                    {title}
                </Typography>
                {action}
            </Stack>
            {subtitle && (
                <Typography variant='body2' color='text.secondary' sx={{ mb: 2.5 }}>
                    {subtitle}
                </Typography>
            )}
            {children}
        </Card>
    );
}
