import { Box, Stack } from '@mui/material';
import { useEffect, useState } from 'react';
import { WRONG } from './shareCard';
import { MoveLoss } from './useMoveLoss';

/** White's share of the bar in percent. It is the chance to win that Lichess works out. */
const share = (cp: number) => 100 / (1 + Math.exp(-0.00368208 * cp));

const format = (cp: number) => {
    const pawns = (Math.abs(cp) / 100).toFixed(1);
    return pawns === '0.0' ? pawns : `${cp > 0 ? '+' : '−'}${pawns}`;
};

/** An eval bar that drops from the evaluation before a wrong move to the one after it. */
export function EvalDrop({ loss }: { loss?: MoveLoss }) {
    // It starts where the evaluation was, and moves from there.
    const [dropped, setDropped] = useState(false);
    useEffect(() => {
        if (!loss) return;
        const timer = setTimeout(() => setDropped(true), 150);
        return () => clearTimeout(timer);
    }, [loss]);

    const before = share(loss?.before ?? 0);
    const after = loss && dropped ? share(loss.after) : before;
    const move = 'left 0.6s ease-out, width 0.6s ease-out';
    return (
        <Stack
            direction='row'
            sx={{
                width: 1,
                maxWidth: 320,
                height: 36,
                alignItems: 'center',
                gap: 1.25,
                fontVariantNumeric: 'tabular-nums',
            }}
        >
            <Box sx={{ minWidth: 38, textAlign: 'right' }}>{loss && format(loss.before)}</Box>
            <Box
                sx={{
                    position: 'relative',
                    flexGrow: 1,
                    height: 14,
                    overflow: 'hidden',
                    bgcolor: '#3a3633',
                    border: '1px solid',
                    borderColor: 'text.secondary',
                    opacity: loss ? 1 : 0.4,
                    transition: 'opacity 0.2s',
                    '@media (prefers-reduced-motion: reduce)': { '& *': { transition: 'none' } },
                }}
            >
                <Box
                    sx={{
                        position: 'absolute',
                        inset: 0,
                        right: 'auto',
                        width: `${Math.min(before, after)}%`,
                        bgcolor: '#f4efe4',
                        transition: move,
                    }}
                />
                <Box
                    sx={{
                        position: 'absolute',
                        top: 0,
                        bottom: 0,
                        left: `${Math.min(before, after)}%`,
                        width: `${Math.abs(before - after)}%`,
                        bgcolor: WRONG,
                        transition: move,
                    }}
                />
            </Box>
            <Box sx={{ minWidth: 38, fontWeight: 700, color: 'error.main' }}>
                {loss && format(loss.after)}
            </Box>
        </Stack>
    );
}
