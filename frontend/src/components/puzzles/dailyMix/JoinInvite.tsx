import { Link } from '@/components/navigation/Link';
import { Box, Button } from '@mui/material';
import { BOOK, headingSx, IVORY, RUBRIC, vellumSx } from './oldWorld';

/** Invites someone who played without an account to get one and go on in the Tactics Forger. */
export function JoinInvite({ name }: { name: string }) {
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
                fontSize: 18,
                lineHeight: 1.3,
            }}
        >
            <Box component='h2' sx={{ ...headingSx, fontSize: 21, overflowWrap: 'anywhere' }}>
                {name ? `Well played, ${name}` : 'Well played'}
            </Box>
            <Box component='p' sx={{ mt: 0.75, mb: 1.75 }}>
                Get a free Dojo account and solve more tactics in the Tactics Forger.
            </Box>
            <Button
                component={Link}
                href={`/signup?redirectUri=${encodeURIComponent('/tactics-forger')}`}
                sx={{
                    px: 3,
                    minHeight: 46,
                    borderRadius: '2px',
                    fontFamily: BOOK,
                    fontWeight: 700,
                    fontSize: 19,
                    textTransform: 'none',
                    color: IVORY,
                    bgcolor: RUBRIC,
                    '&:hover': { bgcolor: RUBRIC, filter: 'brightness(1.15)' },
                }}
            >
                Sign up free
            </Button>
        </Box>
    );
}
