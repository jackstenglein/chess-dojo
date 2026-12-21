'use client';

import { Box } from '@mui/material';
import { useIsJanuaryPreview, useJanuaryNow } from './useJanuaryNow';

/** On a dev server, says which date the page is being shown for. Never renders in production. */
export function JanuaryPreviewBadge() {
    const preview = useIsJanuaryPreview();
    const now = useJanuaryNow();

    if (!preview || !now) {
        return null;
    }

    return (
        <Box
            data-testid='january-preview-badge'
            sx={{
                position: 'fixed',
                left: 12,
                bottom: 12,
                zIndex: 20,
                px: 1.5,
                py: 0.75,
                borderRadius: 2,
                fontSize: '0.8rem',
                color: '#0b0b12',
                bgcolor: '#E8C06A',
                '& a': { color: 'inherit', fontWeight: 700 },
            }}
        >
            Dev preview:{' '}
            {now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} ·{' '}
            <a href='?at=now'>back to today</a>
        </Box>
    );
}
