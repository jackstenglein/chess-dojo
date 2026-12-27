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
                    <Typography noWrap sx={{ lineHeight: 1.3 }}>
                        {name}
                    </Typography>
                    <Typography
                        variant='caption'
                        component='div'
                        sx={{ color: 'text.secondary', lineHeight: 1.3 }}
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
