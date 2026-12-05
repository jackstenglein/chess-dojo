import { getConfig } from '@/config';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { ForgerAnalysisPage } from './ForgerAnalysisPage';

/** A Tactics Forger puzzle on the analysis board (Stockfish), opened in its own tab from the Forger. */
export default function TacticsForgerAnalysisPage() {
    if (!getConfig().isBeta) {
        notFound();
    }
    return (
        <Suspense>
            <ForgerAnalysisPage />
        </Suspense>
    );
}
