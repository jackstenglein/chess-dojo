import { Link } from '@/components/navigation/Link';
import {
    dailyMixStreak,
    openStreakDays,
    STREAK_WEEK,
    streakDueDay,
    streakWeekDay,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMixStreak';
import { Box, Stack } from '@mui/material';
import { formatTimeLeft, streakDeadline } from './dailyMixText';
import { headingSx, numberSx, RUBRIC, vellumSx } from './oldWorld';
import { useTimeLeft } from './useToday';

/**
 * The member's streak, and what is left to do for it.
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
                px: { xs: 1.25, sm: 2 },
                py: 1.25,
                fontSize: 'clamp(15px, 4.5vw, 18px)',
                lineHeight: 1.25,
            }}
        >
            {days ? (
                <Stack
                    direction={{ xs: 'column', sm: 'row' }}
                    sx={{
                        alignItems: { sm: 'center' },
                        justifyContent: 'space-between',
                        columnGap: 3,
                        rowGap: 0.5,
                        mb: 0.75,
                    }}
                >
                    <Week day={streakWeekDay(current)} />
                    <Stack direction='row' sx={{ gap: 3 }}>
                        <Count label='Total days in a row' value={current} />
                        <Count label='Longest streak' value={longest} />
                    </Stack>
                </Stack>
            ) : (
                <Link href='/signup?redirectUri=%2Fdaily' sx={{ color: RUBRIC, fontWeight: 700 }}>
                    Sign up free to start a streak
                </Link>
            )}
            <Box sx={{ textWrap: 'balance' }}>
                {missing.length
                    ? `${streakDeadline(missing, due, today)} · ${left} left`
                    : `Done for today · next sets in ${left}`}
            </Box>
        </Box>
    );
}

/** The day of the week that the streak is on, with a diamond for each day. */
function Week({ day }: { day: number }) {
    return (
        <Stack direction='row' sx={{ alignItems: 'center', gap: 1.5, whiteSpace: 'nowrap' }}>
            <Box sx={{ ...headingSx, fontSize: 'clamp(20px, 6.2vw, 24px)' }}>
                Day {day} of {STREAK_WEEK}
            </Box>
            <Stack direction='row' sx={{ gap: 1 }} aria-hidden>
                {Array.from({ length: STREAK_WEEK }, (_, i) => (
                    <Box
                        key={i}
                        sx={{
                            width: 11,
                            height: 11,
                            transform: 'rotate(45deg)',
                            border: `1.5px solid ${RUBRIC}`,
                            bgcolor: i < day ? RUBRIC : 'transparent',
                        }}
                    />
                ))}
            </Stack>
        </Stack>
    );
}

function Count({ label, value }: { label: string; value: number }) {
    return (
        <Stack direction='row' sx={{ alignItems: 'center', gap: 1 }}>
            <Box sx={{ ...numberSx, color: RUBRIC, fontSize: 44, lineHeight: 1 }}>{value}</Box>
            <Box sx={{ width: 'min-content', minWidth: '4.6em', lineHeight: 1.05 }}>{label}</Box>
        </Stack>
    );
}
