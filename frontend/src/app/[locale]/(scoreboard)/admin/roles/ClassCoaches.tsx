import { RequestSnackbar } from '@/api/Request';
import { Link } from '@/components/navigation/Link';
import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import { Box, CircularProgress, Stack, Typography } from '@mui/material';
import { LiveClassCoaches } from '../../learn/live-classes/LiveClassCoaches';
import { getLiveClassHref } from '../../learn/live-classes/liveClassUtils';
import { useLiveClasses } from '../../learn/live-classes/useLiveClasses';

/** Lists the workshops, with a button to choose who can post the homework of each. */
export function ClassCoaches() {
    const { classes, request } = useLiveClasses();
    const workshops = classes
        ?.filter((c) => c.type === SubscriptionTier.Lecture && c.id)
        .sort((a, b) => a.name.localeCompare(b.name));

    return (
        <Box sx={{ mt: 5 }} data-testid='class-coaches'>
            <RequestSnackbar request={request} />
            <Typography variant='h5' component='h2'>
                Class coaches
            </Typography>
            <Typography sx={{ color: 'text.secondary', mb: 2 }}>
                Coaches of a class can add and replace its homework. They do not need the Coach
                role.
            </Typography>
            {!workshops && !request.isFailure() && <CircularProgress />}
            <Stack>
                {workshops?.map((liveClass) => (
                    <Stack
                        key={liveClass.id}
                        direction='row'
                        spacing={2}
                        sx={{
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            borderBottom: 1,
                            borderColor: 'divider',
                            py: 1,
                            '& > button': { mb: 0, flexShrink: 0 },
                        }}
                    >
                        <Box>
                            <Link href={getLiveClassHref(liveClass)}>{liveClass.name}</Link>
                            <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                                {liveClass.teacher}
                            </Typography>
                        </Box>
                        <LiveClassCoaches liveClass={liveClass} />
                    </Stack>
                ))}
            </Stack>
        </Box>
    );
}
