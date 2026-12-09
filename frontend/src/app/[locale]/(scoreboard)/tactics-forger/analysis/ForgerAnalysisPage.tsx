'use client';

import { Container, Typography } from '@mui/material';
import { useSearchParams } from 'next/navigation';
import { useMemo } from 'react';
import { ForgerAnalysisBoard, parseForgerAnalysis } from '../ForgerAnalysisDialog';

export function ForgerAnalysisPage() {
    const searchParams = useSearchParams();
    const analysis = useMemo(
        () => parseForgerAnalysis(new URLSearchParams(searchParams.toString())),
        [searchParams],
    );
    if (!analysis) {
        return (
            <Container sx={{ py: 4 }}>
                <Typography>No puzzle to analyze.</Typography>
            </Container>
        );
    }
    return (
        <Container maxWidth={false} sx={{ py: 2 }}>
            <Typography variant='h6' sx={{ mb: 1 }}>
                {analysis.title ?? 'Puzzle analysis'}
            </Typography>
            <ForgerAnalysisBoard analysis={analysis} />
        </Container>
    );
}
