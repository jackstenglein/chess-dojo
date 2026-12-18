'use client';

import type { FirstDeviation } from '@jackstenglein/chess-dojo-common/src/openings/compare';
import { MenuBook } from '@mui/icons-material';
import { Stack, Tooltip, Typography } from '@mui/material';
import { outOfBookTooltipLines } from './outOfBookTooltip';

interface OutOfBookMoveIconProps {
    deviation: FirstDeviation;
    /** When true, keep the tooltip open (for screenshots / demos). */
    forceOpen?: boolean;
}

/**
 * Icon shown next to the first move that leaves the player's repertoire.
 */
export default function OutOfBookMoveIcon({ deviation, forceOpen }: OutOfBookMoveIconProps) {
    const lines = outOfBookTooltipLines(deviation);
    return (
        <Tooltip
            title={
                <Stack spacing={0.5} sx={{ maxWidth: 280 }}>
                    {lines.map((line) => (
                        <Typography key={line} variant='body2'>
                            {line}
                        </Typography>
                    ))}
                </Stack>
            }
            open={forceOpen ? true : undefined}
            describeChild
        >
            <MenuBook
                data-testid='out-of-book-icon'
                fontSize='small'
                color='warning'
                sx={{ ml: 0.5, verticalAlign: 'middle' }}
                aria-label='Out of book'
            />
        </Tooltip>
    );
}
