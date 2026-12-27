import type { FirstDeviation } from '@jackstenglein/chess-dojo-common/src/openings/compare';

/**
 * Formats a ply + SAN the same way the PGN move list does (e.g. `5. Nf3`, `5... a6`).
 */
export function formatPlySan(ply: number, san: string): string {
    if (ply % 2 === 1) {
        return `${Math.floor(ply / 2) + 1}. ${san}`;
    }
    return `${Math.floor(ply / 2)}... ${san}`;
}

/**
 * Lines for the out-of-book move-list icon tooltip.
 */
export function outOfBookTooltipLines(deviation: FirstDeviation): string[] {
    const lines = [];

    if (deviation.bookSans.length === 0) {
        lines.push('Your repertoire ends on the previous move.');
    } else {
        lines.push('This was the first deviation from your repertoire.');

        const moves = deviation.bookSans.map((san) => formatPlySan(deviation.ply, san));
        const joined =
            moves.length === 1
                ? moves[0]
                : `${moves.slice(0, -1).join(', ')} or ${moves[moves.length - 1]}`;
        lines.push(`Your repertoire plays ${joined}.`);
    }

    lines.push('Right-click this move to add it to a repertoire.');
    return lines;
}
