import { useAuth } from '@/auth/Auth';
import { Link } from '@/components/navigation/Link';
import Avatar from '@/profile/Avatar';
import CohortIcon from '@/scoreboard/CohortIcon';
import { DailyMixMember } from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { Stack, Typography } from '@mui/material';

/** A member in a list of results. Profiles are for members, so visitors get no link. */
export function Member({ member }: { member: DailyMixMember }) {
    const { user } = useAuth();
    const { username, displayName, cohort } = member;
    return (
        <Stack direction='row' sx={{ alignItems: 'center', gap: 1.25 }}>
            <Avatar username={username} displayName={displayName} size={28} />
            {user ? (
                <Link href={`/profile/${username}`} sx={{ overflowWrap: 'anywhere' }}>
                    {displayName}
                </Link>
            ) : (
                <Typography variant='body2' sx={{ overflowWrap: 'anywhere' }}>
                    {displayName}
                </Typography>
            )}
            <CohortIcon cohort={cohort} size={22} />
        </Stack>
    );
}
