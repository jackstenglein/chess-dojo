import { Box } from '@mui/material';
import { useEffect, useRef, useState } from 'react';
import { formatTime } from './dailyMixText';
import { DayStats } from './dayStats';
import { numberSx, RUBRIC } from './oldWorld';

/** How long the numbers take to run up. */
const COUNT_MS = 900;

const whole = (n: number) => Math.round(n).toLocaleString('en-US');
const plural = (n: number, noun: string) => (n === 1 ? noun : `${noun}s`);

/** How everyone did on a day, in a sentence. Its numbers run up, and on when they change. */
export function DayTally({ stats }: { stats: DayStats }) {
    const { solved, sets, players, score, ms } = stats;
    return (
        <Box component='p' sx={{ m: 0, fontSize: 'clamp(15px, 4.5vw, 17px)', lineHeight: 1.3 }}>
            <Count value={players} /> {plural(players, 'player')}, <Count value={sets} />{' '}
            {plural(sets, 'attempt')}, <Count value={solved} /> solved.
            <br />
            Average score <Count value={score} format={(n) => n.toFixed(1)} />, average time{' '}
            <Count value={ms} format={formatTime} />.
        </Box>
    );
}

function Count({ value, format = whole }: { value: number; format?: (n: number) => string }) {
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

    return (
        <Box
            component='span'
            sx={{ ...numberSx, fontSize: '1.15em', lineHeight: 1, color: RUBRIC }}
        >
            {format(shown)}
        </Box>
    );
}
