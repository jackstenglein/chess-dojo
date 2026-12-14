import { createContext, ReactNode, RefObject, useContext, useRef } from 'react';
import { AreaSizes, BoardLayoutOptions, getNewSizes } from './resize';

const ManualSizesContext = createContext<RefObject<AreaSizes | undefined> | undefined>(undefined);

/**
 * Keeps manual board and panel sizes across layout changes.
 * Without this provider, each board starts at its default size.
 */
export function ManualSizesProvider({ children }: { children: ReactNode }) {
    const manualSizes = useRef<AreaSizes | undefined>(undefined);
    return (
        <ManualSizesContext.Provider value={manualSizes}>{children}</ManualSizesContext.Provider>
    );
}

export function useManualSizesRef() {
    return useContext(ManualSizesContext);
}

/**
 * Restores the board and right panel widths if the available width still matches
 * and the saved board fits.
 */
export function restoreManualSizes(
    measured: AreaSizes,
    saved: AreaSizes | undefined,
    hidePlayerHeaders?: boolean,
    options?: BoardLayoutOptions,
): AreaSizes {
    if (
        !saved ||
        measured.breakpoint === 'xs' ||
        saved.breakpoint !== measured.breakpoint ||
        Math.abs(saved.availableWidth - measured.availableWidth) >= 1
    ) {
        return measured;
    }
    const restored = getNewSizes(
        {
            ...measured,
            board: { ...measured.board, width: saved.board.width, height: saved.board.height },
            pgn: { ...measured.pgn, width: saved.pgn.width },
        },
        hidePlayerHeaders,
        options,
    );
    // Allow for subpixel differences between measurements.
    return restored.board.width < restored.board.maxWidth + 1 ? restored : measured;
}
