import { Box, Stack, Typography } from '@mui/material';
import { ReactNode } from 'react';

export function SettingRow({
    label,
    hint,
    hintId,
    inline,
    children,
}: {
    label: string;
    hint: ReactNode;
    hintId?: string;
    inline?: boolean;
    children: ReactNode;
}) {
    return (
        <Stack
            direction={inline ? 'row' : { xs: 'column', sm: 'row' }}
            sx={{
                alignItems: inline ? 'center' : { sm: 'center' },
                justifyContent: 'space-between',
                gap: { xs: 1.5, sm: 3 },
            }}
        >
            <Box sx={{ maxWidth: '62ch' }}>
                <Typography variant='subtitle1' sx={{ fontWeight: 500 }}>
                    {label}
                </Typography>
                <Typography id={hintId} variant='body2' color='text.secondary' sx={{ mt: 0.25 }}>
                    {hint}
                </Typography>
            </Box>
            <Stack sx={{ flexShrink: 0, width: inline ? undefined : { sm: 224 } }}>
                {children}
            </Stack>
        </Stack>
    );
}
