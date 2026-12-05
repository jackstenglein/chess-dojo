import { Link } from '@/components/navigation/Link';
import { Container, Divider, Stack, Typography } from '@mui/material';

export default function Page() {
    return (
        <Container sx={{ py: 5 }}>
            <Typography variant='h5'>Admin Tools</Typography>
            <Divider />
            <Stack sx={{ mt: 2 }} spacing={1}>
                <Link href='/admin/stats'>Site Stats</Link>
                <Link href='/admin/game-review'>Update Game Review Cohorts</Link>
                <Link href='/admin/whats-new'>What's New cards</Link>
                <Link href='/admin/banners'>Banners</Link>
                <Link href='/admin/blog'>Blog posts</Link>
                <Link href='/admin/blog/new'>Create Blog Post</Link>
                <Link href='/admin/courses'>Courses</Link>
                <Link href='/admin/courses/new'>Create Course</Link>
            </Stack>
        </Container>
    );
}
