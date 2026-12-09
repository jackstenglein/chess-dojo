import { Box, Card, CardContent, Grid, Stack, Typography } from '@mui/material';
import { ReactNode } from 'react';

export const number = (n: number) => n.toLocaleString('en-US');

export function Section({
    title,
    subtitle,
    action,
    children,
}: {
    title: string;
    subtitle?: string;
    action?: ReactNode;
    children: ReactNode;
}) {
    return (
        <Stack spacing={1.5}>
            <Stack direction='row' sx={{ alignItems: 'end', flexWrap: 'wrap', gap: 2 }}>
                <Box>
                    <Typography variant='h6' sx={{ fontWeight: 'bold' }}>
                        {title}
                    </Typography>
                    {subtitle && (
                        <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                            {subtitle}
                        </Typography>
                    )}
                </Box>
                {action && <Box sx={{ ml: 'auto' }}>{action}</Box>}
            </Stack>
            {children}
        </Stack>
    );
}

export function Tile({
    label,
    value,
    detail,
    change,
}: {
    label: string;
    value: string;
    detail?: string;
    /** The change against last week, e.g. "+12 vs last week". */
    change?: string;
}) {
    return (
        <Grid size={{ xs: 6, sm: 4, md: 'grow' }}>
            <Card variant='outlined' sx={{ height: 1 }}>
                <CardContent>
                    <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                        {label}
                    </Typography>
                    <Typography variant='h5' sx={{ fontWeight: 'bold' }}>
                        {value}
                    </Typography>
                    {change && (
                        <Typography
                            variant='caption'
                            component='div'
                            sx={{
                                fontWeight: 'bold',
                                color: change.startsWith('+')
                                    ? 'success.main'
                                    : change.startsWith('-')
                                      ? 'error.main'
                                      : 'text.secondary',
                            }}
                        >
                            {change}
                        </Typography>
                    )}
                    {detail && (
                        <Typography variant='caption' sx={{ color: 'text.secondary' }}>
                            {detail}
                        </Typography>
                    )}
                </CardContent>
            </Card>
        </Grid>
    );
}
