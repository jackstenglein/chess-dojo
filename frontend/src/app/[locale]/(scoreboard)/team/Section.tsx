import { Box, Paper, Stack, Typography } from '@mui/material';
import { ReactNode } from 'react';

/** A heading and a card with what is under it. */
export function Section({
    name,
    hideName,
    isEmpty,
    empty,
    action,
    plain,
    children,
}: {
    name: string;
    /** Whether the page already shows the name, so only screen readers need it. */
    hideName?: boolean;
    isEmpty?: boolean;
    /** What to say when it is empty. */
    empty?: string;
    /** A button next to the heading. */
    action?: ReactNode;
    /** Whether what is under the heading has cards of its own. */
    plain?: boolean;
    children: ReactNode;
}) {
    return (
        <Box component='section' aria-label={name} sx={{ mb: 4 }}>
            {!hideName && (
                <Stack direction='row' sx={{ alignItems: 'center', mb: 1, minHeight: 34 }}>
                    <Typography
                        component='h3'
                        sx={{ flexGrow: 1, fontWeight: 600, overflowWrap: 'anywhere' }}
                    >
                        {name}
                    </Typography>
                    {action}
                </Stack>
            )}
            {plain ? (
                children
            ) : (
                <Paper variant='outlined' sx={{ overflow: 'hidden', borderRadius: 3 }}>
                    {children}
                    {isEmpty && (
                        <Typography variant='body2' sx={{ p: 2, color: 'text.secondary' }}>
                            {empty}
                        </Typography>
                    )}
                </Paper>
            )}
        </Box>
    );
}
