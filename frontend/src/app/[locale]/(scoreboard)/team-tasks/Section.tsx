import { Box, Paper, Stack, Typography } from '@mui/material';
import { ReactNode } from 'react';

/** A heading and a card with what is under it. */
export function Section({
    name,
    count,
    tone,
    empty,
    action,
    plain,
    children,
}: {
    name: string;
    /** How many things there are, if that is worth showing. */
    count?: number;
    /** The color of the heading, for tasks that need attention. */
    tone?: 'error' | 'warning';
    /** What to say when there are none. */
    empty?: string;
    /** A button next to the heading. */
    action?: ReactNode;
    /** Whether what is under the heading has cards of its own. */
    plain?: boolean;
    children: ReactNode;
}) {
    return (
        <Box component='section' aria-label={name} sx={{ mb: 3 }}>
            <Stack direction='row' sx={{ alignItems: 'center', gap: 1, mb: 1, minHeight: 30 }}>
                <Typography
                    component='h3'
                    sx={{
                        fontWeight: 600,
                        overflowWrap: 'anywhere',
                        color: tone && `${tone}.main`,
                    }}
                >
                    {name}
                </Typography>
                {!!count && (
                    <Typography variant='body2' sx={{ color: 'text.secondary', flexGrow: 1 }}>
                        {count}
                    </Typography>
                )}
                {action && <Box sx={{ ml: 'auto' }}>{action}</Box>}
            </Stack>
            {plain ? (
                children
            ) : (
                <Paper variant='outlined' sx={{ overflow: 'hidden', borderRadius: 3 }}>
                    {children}
                    {count === 0 && empty && (
                        <Typography sx={{ p: 2, color: 'text.secondary' }}>{empty}</Typography>
                    )}
                </Paper>
            )}
        </Box>
    );
}
