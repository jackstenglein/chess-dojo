import { Box } from '@mui/material';
import { useEffect, useRef, useState } from 'react';
import { formatTime } from './dailyMixText';
import { DayStats } from './dayStats';
import { CONDENSED, headingSx } from './LevelTile';

/** How long the numbers take to run up. */
const COUNT_MS = 900;

const whole = (n: number) => Math.round(n).toLocaleString('en-US');

const STATS: { key: keyof DayStats; label: string; format: (n: number) => string }[] = [
    { key: 'solved', label: 'Solved', format: whole },
    { key: 'sets', label: 'Attempts', format: whole },
    { key: 'players', label: 'Players', format: whole },
    { key: 'score', label: 'Avg score', format: (n) => n.toFixed(1) },
    { key: 'ms', label: 'Avg time', format: formatTime },
];

/** How everyone did on a day. The numbers run up to their value, and on when it changes. */
export function StatsStrip({ stats }: { stats?: DayStats }) {
    return (
        <Box
            component='dl'
            sx={{
                m: 0,
                mb: 1,
                display: 'grid',
                gridTemplateColumns: 'repeat(5, 1fr)',
                textAlign: 'center',
            }}
        >
            {STATS.map(({ key, label, format }) => (
                <Box
                    key={key}
                    sx={{
                        display: 'flex',
                        flexDirection: 'column-reverse',
                        '& + &': { borderLeft: 1, borderColor: 'divider' },
                    }}
                >
                    <Box
                        component='dt'
                        sx={{
                            fontFamily: CONDENSED,
                            fontWeight: 600,
                            fontSize: { xs: 12, sm: 14 },
                            letterSpacing: '0.03em',
                            textTransform: 'uppercase',
                            color: 'text.secondary',
                        }}
                    >
                        {label}
                    </Box>
                    <Box
                        component='dd'
                        sx={{
                            ...headingSx,
                            fontSize: { xs: 22, sm: 28 },
                            fontVariantNumeric: 'tabular-nums',
                        }}
                    >
                        {stats ? <Count value={stats[key]} format={format} /> : '–'}
                    </Box>
                </Box>
            ))}
        </Box>
    );
}

function Count({ value, format }: { value: number; format: (n: number) => string }) {
    const [shown, setShown] = useState(0);
    const last = useRef(0);

    useEffect(() => {
        const from = last.current;
        const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const start = performance.now();
        let frame = requestAnimationFrame(function step(now) {
            const t = still ? 1 : Math.min(1, Math.max(0, now - start) / COUNT_MS);
            last.current = t === 1 ? value : from + (value - from) * (1 - (1 - t) ** 3);
            setShown(last.current);
            if (t < 1) frame = requestAnimationFrame(step);
        });
        return () => cancelAnimationFrame(frame);
    }, [value]);

    return format(shown);
}
