'use client';

import { useCallback, useLayoutEffect, useState } from 'react';

/** Space reserved below the board for Retry / Next controls. */
const UNDER_BOARD_RESERVE_PX = 96;
/** Bottom page padding so the board does not flush against the viewport. */
const BOTTOM_PAD_PX = 16;
const MIN_BOARD_PX = 200;

/**
 * Square board size that fills the drill board column: min(column width,
 * viewport height below the column top minus under-board controls).
 * Mirrors the game viewer’s height-from-container-top approach in
 * `board/pgn/resize.ts` (`getMaxBoardAreaHeight`).
 */
export function useDrillBoardSize(columnEl: HTMLElement | null): number {
    const [size, setSize] = useState(MIN_BOARD_PX);

    const measure = useCallback(() => {
        if (!columnEl || typeof window === 'undefined') {
            return;
        }
        const width = columnEl.clientWidth;
        const top = columnEl.getBoundingClientRect().top;
        const maxHeight = Math.max(
            MIN_BOARD_PX,
            window.innerHeight - top - UNDER_BOARD_RESERVE_PX - BOTTOM_PAD_PX,
        );
        const next = Math.max(MIN_BOARD_PX, Math.floor(Math.min(width, maxHeight)));
        setSize((prev) => (prev === next ? prev : next));
    }, [columnEl]);

    useLayoutEffect(() => {
        measure();
        if (!columnEl) {
            return;
        }
        const ro = new ResizeObserver(() => measure());
        ro.observe(columnEl);
        window.addEventListener('resize', measure);
        return () => {
            ro.disconnect();
            window.removeEventListener('resize', measure);
        };
    }, [columnEl, measure]);

    return size;
}
