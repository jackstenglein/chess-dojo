import { Chess } from '@jackstenglein/chess';
import { normalizeOpeningFen } from '@jackstenglein/chess-dojo-common/src/openings/pgnStats';

/** Opponent reply that links the board after our move to the next drill card. */
export interface OpponentReply {
    san: string;
    from: string;
    to: string;
}

/**
 * If `nextFen` is reachable from `afterOurMoveFen` by exactly one legal opponent
 * move, returns that move. Otherwise null (unrelated jump).
 */
export function findOpponentReplyToFen(
    afterOurMoveFen: string,
    nextFen: string,
): OpponentReply | null {
    const target = normalizeOpeningFen(nextFen);
    if (!afterOurMoveFen.trim() || !nextFen.trim()) {
        return null;
    }
    if (normalizeOpeningFen(afterOurMoveFen) === target) {
        return null;
    }

    let base: Chess;
    try {
        base = new Chess({ fen: afterOurMoveFen });
    } catch {
        return null;
    }

    const candidates = base.moves({ disableNullMoves: true });
    for (const candidate of candidates) {
        const probe = new Chess({ fen: afterOurMoveFen });
        const played = probe.move({
            from: candidate.from,
            to: candidate.to,
            promotion: candidate.promotion,
        });
        if (!played) {
            continue;
        }
        if (normalizeOpeningFen(probe.fen()) === target) {
            return { san: played.san, from: played.from, to: played.to };
        }
    }
    return null;
}

/**
 * True when the board already shows the next card's position (e.g. after an
 * animated opponent reply). Callers should reuse the board instance and skip
 * re-setting the FEN.
 */
export function isSameDrillBoardPosition(boardFen: string, cardFen: string): boolean {
    if (!boardFen.trim() || !cardFen.trim()) {
        return false;
    }
    return normalizeOpeningFen(boardFen) === normalizeOpeningFen(cardFen);
}

/** Brief pause before the opponent reply appears (thinking beat). */
export const OPPONENT_REPLY_DELAY_MS = 400;
/** Time to let chessground finish the reply animation before advancing. */
export const OPPONENT_REPLY_ANIM_MS = 350;
