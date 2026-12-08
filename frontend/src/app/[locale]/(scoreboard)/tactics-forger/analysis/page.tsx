import { Suspense } from 'react';
import { ForgerAnalysisPage } from './ForgerAnalysisPage';

/** A Tactics Forger puzzle on the analysis board (Stockfish), opened in its own tab from the Forger. */
export default function TacticsForgerAnalysisPage() {
    return (
        <Suspense>
            <ForgerAnalysisPage />
        </Suspense>
    );
}
