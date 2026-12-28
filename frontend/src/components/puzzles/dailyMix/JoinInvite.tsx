import { Link } from '@/components/navigation/Link';
import {
    LAUNCH_END,
    openStreakDays,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMixStreak';
import { Box, Button } from '@mui/material';
import { formatDay } from './dailyMixText';
import { BOOK, headingSx, IVORY, RUBRIC, vellumSx } from './oldWorld';
import { useToday } from './useToday';

/** Leads to the sign-up and back to the Daily Mix, where the sets played so far are saved. */
export function JoinButton({ children }: { children: string }) {
    return (
        <Button
            component={Link}
            href='/signup?redirectUri=%2Fdaily'
            sx={{
                px: 2.5,
                minHeight: 46,
                borderRadius: '2px',
                fontFamily: BOOK,
                fontWeight: 700,
                fontSize: 'clamp(16px, 4.7vw, 19px)',
                lineHeight: 1.2,
                letterSpacing: 0,
                textTransform: 'none',
                color: IVORY,
                bgcolor: RUBRIC,
                '&:hover': { bgcolor: RUBRIC, filter: 'brightness(1.15)' },
            }}
        >
            {children}
        </Button>
    );
}

/**
 * Invites someone who has finished a set without an account to get one.
 * @param date The day of the set.
 */
export function JoinInvite({ name, date }: { name: string; date: string }) {
    const today = useToday();
    const counts = openStreakDays(today).includes(date);
    return (
        <Box
            sx={{
                ...vellumSx,
                width: 1,
                maxWidth: 460,
                p: 2.5,
                textAlign: 'center',
                fontFamily: BOOK,
                fontWeight: 500,
                fontVariantNumeric: 'lining-nums',
                fontSize: 18,
                lineHeight: 1.3,
            }}
        >
            <Box component='h2' sx={{ ...headingSx, fontSize: 21, overflowWrap: 'anywhere' }}>
                {name ? `Well played, ${name}` : 'Well played'}
            </Box>
            <Box component='p' sx={{ mt: 0.75, mb: 1.75, textWrap: 'balance' }}>
                {!counts
                    ? 'Save your result with a free Dojo account, and solve more tactics in the Tactics Forger.'
                    : today <= LAUNCH_END
                      ? `Your streak has begun. You have until the end of ${formatDay(LAUNCH_END)} to sign up and get all 7 days of the first week.`
                      : 'This counts for your streak if you sign up by midnight your time.'}
            </Box>
            <JoinButton>
                {counts ? 'Sign up free to keep your streak' : 'Sign up free'}
            </JoinButton>
        </Box>
    );
}
