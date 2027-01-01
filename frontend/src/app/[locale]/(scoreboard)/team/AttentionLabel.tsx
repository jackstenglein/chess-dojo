import { alpha, Box } from '@mui/material';

/** Marks what is urgent or important, in a color of its own, as red is for overdue. */
export function AttentionLabel({ text }: { text: 'Urgent' | 'Important' }) {
    return (
        <Box
            component='span'
            sx={{
                px: 1,
                borderRadius: 5,
                fontSize: '0.75rem',
                fontWeight: 600,
                lineHeight: '20px',
                color: 'warning.main',
                bgcolor: (theme) => alpha(theme.palette.warning.main, 0.16),
            }}
        >
            {text}
        </Box>
    );
}
