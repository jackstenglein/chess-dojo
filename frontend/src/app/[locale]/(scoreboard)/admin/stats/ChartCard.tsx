import { Card, CardContent, Grid, Typography } from '@mui/material';
import { ReactNode } from 'react';

/** A titled card holding one chart, half the page wide on large screens. */
export function ChartCard({
    title,
    caption,
    children,
}: {
    title: string;
    caption?: string;
    children: ReactNode;
}) {
    return (
        <Grid size={{ xs: 12, lg: 6 }}>
            <Card variant='outlined' sx={{ height: 1 }}>
                <CardContent>
                    <Typography variant='subtitle2'>{title}</Typography>
                    {caption && (
                        <Typography variant='caption' sx={{ color: 'text.secondary' }}>
                            {caption}
                        </Typography>
                    )}
                    {children}
                </CardContent>
            </Card>
        </Grid>
    );
}
