/**
 * Anton, Barlow Condensed and Barlow have Latin letters only. The families after
 * the face cover Cyrillic (Segoe UI), Japanese (Yu Gothic), Chinese (Microsoft
 * YaHei), Korean (Malgun Gothic), and Indic (Nirmala UI) on this platform,
 * then the browser's generic sans-serif.
 */
export const CARD_FONT_FALLBACK =
    '"Segoe UI", "Yu Gothic", "Microsoft YaHei", "Malgun Gothic", "Nirmala UI", sans-serif';

/**
 * `family` is a CSS family list. next/font gives the face and its metric
 * fallback together, as in `'Anton', 'Anton Fallback'`, so each one is
 * unquoted and quoted again on its own.
 */
export function withCardFallback(family: string): string {
    const faces = family
        .split(',')
        .map((face) => face.trim().replace(/^["']|["']$/g, ''))
        .filter((face) => face.length > 0)
        .map((face) => (/\s/.test(face) ? `"${face}"` : face));
    return [...faces, CARD_FONT_FALLBACK].join(', ');
}
