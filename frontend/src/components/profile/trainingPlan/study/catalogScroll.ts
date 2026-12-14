/** Where the current row sits relative to the list's viewport, in pixels. */
export interface RowPlacement {
    /** The row's top edge measured from the viewport's top edge. */
    offset: number;
    rowHeight: number;
    listHeight: number;
}

/**
 * Returns the scroll distance in pixels. Selecting a visible row should keep it under the pointer.
 * Align nearby rows with the nearest edge for Prev and Next. Centre rows at least one viewport
 * away. If a row fills the viewport or exceeds it, align its top edge.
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
