'use client';

import { FREE_MOVE_CAP_PER_COLOR, OpeningColor } from '@/database/openings';
import { LinearProgress, Stack, Typography } from '@mui/material';

interface MoveBudgetMeterProps {
    color: OpeningColor;
    colorMoveCount: number;
    /**
     * Cap for this color. `null` = unlimited (Core+) — meter is hidden.
     * Matches `moveCapForUser` / API `colorCap`.
     */
    colorCap: number | null;
}

/**
 * Per-color move budget meter for free users. Hidden for Core+ (unlimited).
 */
export default function MoveBudgetMeter({
    color,
    colorMoveCount,
    colorCap,
}: MoveBudgetMeterProps) {
    if (colorCap === null) {
        return null;
    }

    const label = color === 'white' ? 'White' : 'Black';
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
