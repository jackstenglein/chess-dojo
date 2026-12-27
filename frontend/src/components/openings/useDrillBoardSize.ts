'use client';

import { useCallback, useLayoutEffect, useState } from 'react';

/** Space reserved below the board for Retry / Next controls. */
const UNDER_BOARD_RESERVE_PX = 72;
/** Bottom page padding so the board does not flush against the viewport. */
const BOTTOM_PAD_PX = 16;
const MIN_BOARD_PX = 200;

/** Narrowest left comment column at lg+. */
export const DRILL_MIN_LEFT_PX = 160;
/** Narrowest right session panel at md+. */
export const DRILL_MIN_RIGHT_PX = 280;

export interface DrillBoardSizeOptions {
    /** Left comment column is in the row (lg+). */
    hasLeftColumn: boolean;
    /** Right panel is beside the board (md+), not stacked below. */
    hasRightColumn: boolean;
    /** Horizontal gap between grid columns in px. */
    gapPx: number;
}

/**
 * Square board size: min(width left after min panel reservations, viewport height
 * below the layout top minus under-board controls). Extra horizontal space beyond
 * this size is meant for the side panels (see grid `1fr` columns in DrillSession).
 * Height-from-top mirrors `board/pgn/resize.ts` `getMaxBoardAreaHeight`.
 */
export function useDrillBoardSize(
    layoutEl: HTMLElement | null,
    options: DrillBoardSizeOptions,
): number {
    const [size, setSize] = useState(MIN_BOARD_PX);
    const { hasLeftColumn, hasRightColumn, gapPx } = options;

    const measure = useCallback(() => {
        if (!layoutEl || typeof window === 'undefined') {
            return;
        }
        const layoutWidth = layoutEl.clientWidth;
        const top = layoutEl.getBoundingClientRect().top;
        const maxHeight = Math.max(
            MIN_BOARD_PX,
            window.innerHeight - top - UNDER_BOARD_RESERVE_PX - BOTTOM_PAD_PX,
        );

        const minLeft = hasLeftColumn ? DRILL_MIN_LEFT_PX : 0;
        const minRight = hasRightColumn ? DRILL_MIN_RIGHT_PX : 0;
        const gapCount = Number(hasLeftColumn) + Number(hasRightColumn);
        const maxWidth = Math.max(
            MIN_BOARD_PX,
            layoutWidth - minLeft - minRight - gapCount * gapPx,
        );

        const next = Math.max(MIN_BOARD_PX, Math.floor(Math.min(maxWidth, maxHeight)));
        setSize((prev) => (prev === next ? prev : next));
    }, [layoutEl, hasLeftColumn, hasRightColumn, gapPx]);

    useLayoutEffect(() => {
        measure();
        if (!layoutEl) {
            return;
        }
        const ro = new ResizeObserver(() => measure());
        ro.observe(layoutEl);
        window.addEventListener('resize', measure);
        return () => {
            ro.disconnect();
            window.removeEventListener('resize', measure);
        };
    }, [layoutEl, measure]);

    return size;
}
