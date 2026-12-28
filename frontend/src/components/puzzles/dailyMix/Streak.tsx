import {
    dailyMixStreak,
    LAUNCH_END,
    openStreakDays,
    STREAK_WEEK,
    streakDueDay,
    streakWeekDay,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMixStreak';
import { Box, Stack } from '@mui/material';
import { formatDay, formatTimeLeft, listDays } from './dailyMixText';
import { JoinButton } from './JoinInvite';
import { headingSx, numberSx, RUBRIC, vellumSx } from './oldWorld';
import { useTimeLeft } from './useToday';

/**
 * The player's streak, and until when they can add to it.
 * @param days The days that count.
 * @param guest Whether the player is not signed in, and so has to sign up to keep the streak.
 */
export function Streak({ days, today, guest }: { days: string[]; today: string; guest: boolean }) {
    const { current, longest } = dailyMixStreak(days, today);
    const missing = openStreakDays(today).filter((day) => !days.includes(day));
    const launch = today <= LAUNCH_END;
    const due = missing.length || guest ? streakDueDay(today) : today;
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
                {!guest && (
                    <Stack direction='row' sx={{ gap: 3 }}>
                        <Count label='Total days in a row' value={current} />
                        <Count label='Longest streak' value={longest} />
                    </Stack>
                )}
            </Stack>
            <Box sx={{ textWrap: 'balance' }}>
                {!missing.length && !guest
                    ? `Done for today · next sets in ${left}`
                    : launch
                      ? `Get all 7 days of the first week by the end of ${formatDay(LAUNCH_END)}, your time · ${left} left`
                      : missing.length
                        ? `Finish a set by midnight your time · ${left} left`
                        : `Sign up by midnight your time to keep it · ${left} left`}
            </Box>
            {launch && missing.length > 0 && <Box>Still open: {listDays(missing)}</Box>}
            {guest && (
                <Box sx={{ mt: 1.25 }}>
                    <JoinButton>Sign up free to keep your streak</JoinButton>
                </Box>
            )}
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
