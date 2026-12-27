'use client';

import { Link } from '@/components/navigation/Link';
import { Box, Button, Container } from '@mui/material';
import { postmortemPageSx } from './PageParts';
import { bodySx, displaySx, mainButtonSx } from './wrapped/type';

/** A page with one thing to say and at most one thing to do. */
export function WrappedNotice({
    title,
    body,
    href,
    action,
    testId = 'wrapped-notice',
}: {
    title: string;
    body?: string;
    href?: string;
    action?: string;
    testId?: string;
}) {
    return (
        <Box
            className='dark'
            sx={{ ...postmortemPageSx, minHeight: 'calc(100vh - var(--navbar-height, 80px))' }}
        >
            <Container data-testid={testId} maxWidth='lg' sx={{ py: { xs: '72px', md: '120px' } }}>
                <Box
                    component='h1'
                    sx={{ ...displaySx, maxWidth: '14em', fontSize: { xs: 40, md: 72 } }}
                >
                    {title}
                </Box>
                {body ? (
                    <Box component='p' sx={{ ...bodySx, mt: 2, fontSize: { xs: 18, md: 21 } }}>
                        {body}
                    </Box>
                ) : null}
                {href && action ? (
                    <Button component={Link} href={href} sx={{ ...mainButtonSx, mt: 4 }}>
                        {action}
                    </Button>
                ) : null}
            </Container>
        </Box>
    );
}
