import { Move } from '@jackstenglein/chess';
import { createContext, ReactNode } from 'react';

/** Replaces the selected move's comment, or the game comment at the starting position. */
export const MoveTextSlot = createContext<{ move: Move | null; field: ReactNode } | undefined>(
    undefined,
);
