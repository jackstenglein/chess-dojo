'use client';

import type { FirstDeviation } from '@jackstenglein/chess-dojo-common/src/openings/compare';
import { createContext, useContext } from 'react';

/** First leave-book deviation for the game currently shown on GamePage. */
export const OpeningDeviationContext = createContext<FirstDeviation | null>(null);

export function useOpeningDeviationContext(): FirstDeviation | null {
    return useContext(OpeningDeviationContext);
}
