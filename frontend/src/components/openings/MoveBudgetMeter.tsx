'use client';

import { FREE_MOVE_CAP_PER_COLOR, OpeningColor } from '@/database/openings';
import { LinearProgress, Stack, Typography } from '@mui/material';

interface MoveBudgetMeterProps {
    color: OpeningColor;
    colorMoveCount: number;
    /** `null` = unlimited (Core+). */
    colorCap: number | null;
}

/**
 * Per-color move budget meter for free users. Core+ shows unlimited.
 */
export default function MoveBudgetMeter({
    color,
    colorMoveCount,
    colorCap,
}: MoveBudgetMeterProps) {
    const label = color === 'white' ? 'White' : 'Black';

    if (colorCap === null) {
        return (
            <Typography variant='body2' color='text.secondary'>
                {label}: {colorMoveCount} moves · unlimited
            </Typography>
        );
    }

    const cap = colorCap || FREE_MOVE_CAP_PER_COLOR;
    const pct = Math.min(100, Math.round((colorMoveCount / cap) * 100));

    return (
        <Stack spacing={0.5} sx={{ minWidth: 180 }}>
            <Typography variant='body2' color='text.secondary'>
                {label}: {colorMoveCount} / {cap} moves
            </Typography>
            <LinearProgress
                variant='determinate'
                value={pct}
                color={pct >= 100 ? 'error' : pct >= 80 ? 'warning' : 'primary'}
                sx={{ height: 8, borderRadius: 1 }}
            />
        </Stack>
    );
}
