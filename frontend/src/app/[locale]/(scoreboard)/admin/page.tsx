import { Link } from '@/components/navigation/Link';
import { Container, Divider, Stack, Typography } from '@mui/material';

export default function Page() {
    return (
        <Container sx={{ py: 5 }}>
            <Typography variant='h5'>Admin Tools</Typography>
            <Divider />
            <Stack sx={{ mt: 2 }} spacing={1}>
                <Link href='/admin/stats'>Site Stats</Link>
                <Link href='/admin/landing-pages'>Landing pages</Link>
                <Link href='/admin/whats-new'>What's New cards</Link>
                <Link href='/admin/banners'>Banners</Link>
                <Link href='/admin/game-review'>Update Sensei Review Groups</Link>
                <Link href='/admin/blog'>Blog posts</Link>
                <Link href='/admin/courses'>Courses</Link>
            </Stack>
        </Container>
    );
}
