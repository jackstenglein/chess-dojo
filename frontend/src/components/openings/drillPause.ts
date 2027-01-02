import { Chess, Move } from '@jackstenglein/chess';
import {
    normalizeOpeningFen,
    siblingMoves,
} from '@jackstenglein/chess-dojo-common/src/openings/pgnStats';

/** How long to wait after a correct solve before advancing. */
export type DrillPauseMode = 'always' | 'never' | 'ifComments';

/** localStorage key (was a boolean; now stores DrillPauseMode). */
export const DRILL_PAUSE_AFTER_KEY = 'openingsDrill.pauseAfterEach';

export const DRILL_PAUSE_MODE_DEFAULT: DrillPauseMode = 'always';

export const DRILL_PAUSE_MODE_OPTIONS: readonly { value: DrillPauseMode; label: string }[] = [
    { value: 'always', label: 'Always' },
    { value: 'never', label: 'Never' },
    { value: 'ifComments', label: 'If Position Has Comments' },
];

/**
 * Migrates the legacy boolean toggle (true→Always, false→Never) and
 * validates stored string modes.
 */
export function migrateDrillPauseMode(raw: unknown): DrillPauseMode {
    if (raw === true || raw === 'true') {
        return 'always';
    }
    if (raw === false || raw === 'false') {
        return 'never';
    }
    if (raw === 'always' || raw === 'never' || raw === 'ifComments') {
        return raw;
    }
    return DRILL_PAUSE_MODE_DEFAULT;
}

/** Whether to pause after this solve given the mode and comment presence. */
export function shouldPauseAfterSolve(mode: DrillPauseMode, hasComments: boolean): boolean {
    if (mode === 'always') {
        return true;
    }
    if (mode === 'never') {
        return false;
    }
    return hasComments;
}

function trimComment(text: string | undefined): string {
    return text?.trim() ?? '';
}

/**
 * Finds the repertoire move at `fen` with SAN `san` and returns its text comments
 * (`commentMove` + `commentAfter`). Empty/whitespace-only → null.
 */
export function repertoireCommentsOnTree(chess: Chess, fen: string, san: string): string | null {
    if (!san.trim()) {
        return null;
    }

    const target = normalizeOpeningFen(fen);
    let found: Move | undefined;

    const walk = (parent: Move | null) => {
        if (found) {
            return;
        }
        const nodeFen =
            parent === null
                ? normalizeOpeningFen(chess.setUpFen())
                : normalizeOpeningFen(parent.fen);
        const siblings = siblingMoves(chess, parent);
        if (nodeFen === target) {
            found = siblings.find((move) => move.san === san);
            return;
        }
        for (const move of siblings) {
            walk(move);
        }
    };

    walk(null);
    if (!found) {
        return null;
    }

    const parts = [trimComment(found.commentMove), trimComment(found.commentAfter)].filter(Boolean);
    if (parts.length === 0) {
        return null;
    }
    return parts.join('\n\n');
}

/**
 * Finds the repertoire move at `fen` with SAN `san` and returns its text comments
 * (`commentMove` + `commentAfter`). Empty/whitespace-only → null.
 */
export function repertoireCommentsForMove(pgn: string, fen: string, san: string): string | null {
    const trimmed = pgn.trim();
    if (!trimmed || !san.trim()) {
        return null;
    }
    return repertoireCommentsOnTree(new Chess({ pgn: trimmed }), fen, san);
}
