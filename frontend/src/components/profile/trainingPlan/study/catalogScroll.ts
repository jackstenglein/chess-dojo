/** Where the current row sits relative to the list's viewport, in pixels. */
export interface RowPlacement {
    /** The row's top edge measured from the viewport's top edge. */
    offset: number;
    rowHeight: number;
    listHeight: number;
}

/**
 * Keep a visible row under the pointer. Align nearby rows to the nearest edge.
 * Centre rows at least one viewport away. Align rows as tall as the viewport or taller at the top.
 */
export function scrollDelta({ offset, rowHeight, listHeight }: RowPlacement): number {
    if (rowHeight >= listHeight) {
        return offset;
    }
    const below = offset + rowHeight - listHeight;
    if (offset >= 0 && below <= 0) {
        return 0;
    }
    const centre = offset - (listHeight - rowHeight) / 2;
    if (offset < 0) {
        return -offset < listHeight ? offset : centre;
    }
    return below < listHeight ? below : centre;
}
