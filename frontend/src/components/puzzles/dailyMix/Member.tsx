import { useAuth } from '@/auth/Auth';
import { Link } from '@/components/navigation/Link';
import Avatar from '@/profile/Avatar';
import CohortIcon from '@/scoreboard/CohortIcon';
import { DailyMixMember } from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { Box, Stack, Typography } from '@mui/material';

/**
 * A member in a list of results. Profiles are for members, so visitors get no link.
 * @param detail A second line under the name, which then stays on one line itself.
 */
export function Member({ member, detail }: { member: DailyMixMember; detail?: string }) {
    const { user } = useAuth();
    const { username, displayName, cohort } = member;
    const wrapSx = { overflowWrap: 'anywhere' };
    // Rows of two lines read as a list of players, so their names do not look like links.
    const name = user ? (
        <Link
            href={`/profile/${username}`}
            {...(detail ? { color: 'inherit', underline: 'hover' } : { sx: wrapSx })}
        >
            {displayName}
        </Link>
    ) : detail ? (
        displayName
    ) : (
        <Typography variant='body2' sx={wrapSx}>
            {displayName}
        </Typography>
    );
    return (
        <Stack direction='row' sx={{ alignItems: 'center', gap: 1.25, minWidth: 0 }}>
            <Avatar username={username} displayName={displayName} size={detail ? 32 : 28} />
            {detail ? (
                <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                    <Stack direction='row' sx={{ alignItems: 'baseline', gap: 0.75 }}>
                        <Typography noWrap sx={{ lineHeight: 1.2 }}>
                            {name}
                        </Typography>
                        {/* Dots lead the eye to the score, as in an old table of contents. */}
                        <Box sx={{ flex: '1 0 0', borderBottom: '2px dotted', opacity: 0.45 }} />
                    </Stack>
                    <Typography
                        variant='caption'
                        component='div'
                        sx={{ opacity: 0.8, lineHeight: 1.2 }}
                    >
                        {detail}
                    </Typography>
                </Box>
            ) : (
                name
            )}
            <CohortIcon cohort={cohort} size={22} />
        </Stack>
    );
}
