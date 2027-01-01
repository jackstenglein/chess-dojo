import { Box, Paper, Stack, Typography } from '@mui/material';
import { ReactNode } from 'react';

/** A heading and a card with what is under it. */
export function Section({
    name,
    count,
    alert,
    empty,
    action,
    children,
}: {
    name: string;
    /** How many things there are, if that is worth showing. */
    count?: number;
    /** Whether the tasks need attention, which makes the heading red. */
    alert?: boolean;
    /** What to say when there are none. */
    empty?: string;
    /** A button next to the heading. */
    action?: ReactNode;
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
                        color: alert ? 'error.main' : undefined,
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
            <Paper variant='outlined' sx={{ overflow: 'hidden', borderRadius: 2 }}>
                {children}
                {count === 0 && empty && (
                    <Typography sx={{ p: 2, color: 'text.secondary' }}>{empty}</Typography>
                )}
            </Paper>
        </Box>
    );
}
