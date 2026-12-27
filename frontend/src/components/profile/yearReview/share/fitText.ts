/** Smallest scale applied before a display name is cut with an ellipsis. */
export const NAME_MIN_SCALE = 0.6;

/** Each shrink step, as a fraction of the starting size. */
export const NAME_SCALE_STEP = 0.04;

const ELLIPSIS = '…';

/**
 * Shrinks `text` in steps down to 60% of `scale` 1, then cuts it with an ellipsis.
 * `measure` reports the rendered width at a given scale.
 */
export function fitDisplayName(
    text: string,
    maxWidth: number,
    measure: (text: string, scale: number) => number,
): { text: string; scale: number } {
    if (text.length === 0 || maxWidth <= 0) {
        return { text: '', scale: NAME_MIN_SCALE };
    }

    let scale = 1;
    while (measure(text, scale) > maxWidth && scale > NAME_MIN_SCALE) {
        const next = Math.round((scale - NAME_SCALE_STEP) * 100) / 100;
        scale = next < NAME_MIN_SCALE ? NAME_MIN_SCALE : next;
    }

    if (measure(text, scale) <= maxWidth) {
        return { text, scale };
    }

    const chars = Array.from(text);
    let low = 0;
    let high = chars.length;
    while (low < high) {
        const mid = Math.ceil((low + high) / 2);
        const candidate = chars.slice(0, mid).join('') + ELLIPSIS;
        if (measure(candidate, scale) <= maxWidth) {
            low = mid;
        } else {
            high = mid - 1;
        }
    }

    if (low === 0) {
        return { text: ELLIPSIS, scale };
    }
    return { text: chars.slice(0, low).join('') + ELLIPSIS, scale };
}
