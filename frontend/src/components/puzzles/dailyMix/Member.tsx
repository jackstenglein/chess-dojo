import { useAuth } from '@/auth/Auth';
import { Link } from '@/components/navigation/Link';
import Avatar from '@/profile/Avatar';
import CohortIcon from '@/scoreboard/CohortIcon';
import { DailyMixMember } from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { Stack, Typography } from '@mui/material';

/** Someone in a list of results. Only members have profiles, and only members can see them. */
export function Member({ member }: { member: DailyMixMember }) {
    const { user } = useAuth();
    const { username, displayName, cohort, visitor } = member;
    return (
        <Stack direction='row' sx={{ alignItems: 'center', gap: 1.25 }}>
            <Avatar
                username={username}
                displayName={displayName}
                size={28}
                url={visitor ? '' : undefined}
            />
            {user && !visitor ? (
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
