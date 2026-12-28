import { Link } from '@/components/navigation/Link';
import {
    dailyMixStreak,
    openStreakDays,
    streakDueDay,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMixStreak';
import { Box, Stack } from '@mui/material';
import { formatTimeLeft, streakDeadline } from './dailyMixText';
import { numberSx, RUBRIC, vellumSx } from './oldWorld';
import { useTimeLeft } from './useToday';

/**
 * The member's streak, and what is left to do for it today.
 * @param days The days that count. Without them, the player is not signed in.
 */
export function Streak({ days, today }: { days?: string[]; today: string }) {
    const { current, longest } = dailyMixStreak(days ?? [], today);
    const missing = openStreakDays(today).filter((day) => !days?.includes(day));
    const due = missing.length ? streakDueDay(today) : today;
    const left = formatTimeLeft(useTimeLeft(due));

    return (
        <Box
            component='section'
            aria-label='Streak'
            sx={{
                ...vellumSx,
                display: 'flex',
                flexDirection: { xs: 'column', sm: 'row' },
                alignItems: { sm: 'center' },
                justifyContent: 'space-between',
                gap: { xs: 0.5, sm: 3 },
                px: { xs: 1.25, sm: 2 },
                py: 1,
                fontSize: 'clamp(15px, 4.5vw, 18px)',
                lineHeight: 1.25,
            }}
        >
            {days ? (
                <Stack direction='row' sx={{ gap: 3, flexShrink: 0 }}>
                    <Count label='Current streak' value={current} />
                    <Count label='Longest streak' value={longest} />
                </Stack>
            ) : (
                <Link href='/signup?redirectUri=%2Fdaily' sx={{ color: RUBRIC, fontWeight: 700 }}>
                    Sign up free to start a streak
                </Link>
            )}
            <Box sx={{ textAlign: { sm: 'right' }, textWrap: 'balance' }}>
                {missing.length
                    ? `${streakDeadline(missing, due, today)} · ${left} left`
                    : `Done for today · next sets in ${left}`}
            </Box>
        </Box>
    );
}

function Count({ label, value }: { label: string; value: number }) {
    return (
        <Stack direction='row' sx={{ alignItems: 'center', gap: 1 }}>
            <Box sx={{ ...numberSx, color: RUBRIC, fontSize: 44, lineHeight: 1 }}>{value}</Box>
            <Box sx={{ maxWidth: '4.5em', lineHeight: 1.05 }}>{label}</Box>
        </Stack>
    );
}
