'use client';

import { FirstDeviation } from '@jackstenglein/chess-dojo-common/src/openings/compare';
import { Alert, Button, Stack, Typography } from '@mui/material';

interface OpeningDeviationBannerProps {
    deviation: FirstDeviation | null;
    onAddToRepertoire?: () => void;
}

/**
 * Shows the first leave-book ply vs active repertoires for the color played.
 */
export default function OpeningDeviationBanner({
    deviation,
    onAddToRepertoire,
}: OpeningDeviationBannerProps) {
    if (!deviation) {
        return null;
    }

    return (
        <Alert
            severity='info'
            sx={{ mb: 2 }}
            action={
                onAddToRepertoire ? (
                    <Button color='inherit' size='small' onClick={onAddToRepertoire}>
                        Add to repertoire
                    </Button>
                ) : undefined
            }
        >
            <Stack spacing={0.5}>
                <Typography variant='subtitle2'>Left repertoire</Typography>
                <Typography variant='body2'>
                    First deviation at ply {deviation.ply}: {deviation.san}
                    {deviation.bookSans.length > 0
                        ? ` (book: ${deviation.bookSans.join(', ')})`
                        : ''}
                </Typography>
            </Stack>
        </Alert>
    );
}
