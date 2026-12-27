import { Chess, DiagramComment, Move } from '@jackstenglein/chess';
import { PgnMergeTypes, type PgnMergeType } from '../pgn/merge';

export class OpeningPgnMergeError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'OpeningPgnMergeError';
    }
}

export interface OpeningPgnMergeOptions {
    commentMergeType?: PgnMergeType;
    nagMergeType?: PgnMergeType;
    drawableMergeType?: PgnMergeType;
}

/**
 * Merges comments from `source` into `target` (append with a blank line when both exist).
 */
export function mergeMoveComments(
    source: Move,
    target: Move,
    mergeType: PgnMergeType = PgnMergeTypes.MERGE,
): void {
    if (mergeType === PgnMergeTypes.DISCARD) {
        return;
    }

    if (source.commentAfter) {
        if (mergeType === PgnMergeTypes.OVERWRITE || !target.commentAfter) {
            target.commentAfter = source.commentAfter;
        } else if (!target.commentAfter.includes(source.commentAfter)) {
            target.commentAfter += `\n\n${source.commentAfter}`;
        }
    }

    if (source.commentMove) {
        if (mergeType === PgnMergeTypes.OVERWRITE || !target.commentMove) {
            target.commentMove = source.commentMove;
        } else if (!target.commentMove.includes(source.commentMove)) {
            target.commentMove += `\n\n${source.commentMove}`;
        }
    }
}

/**
 * Merges NAGs from `source` into `target` (union, deduped).
 */
export function mergeMoveNags(
    source: Move,
    target: Move,
    mergeType: PgnMergeType = PgnMergeTypes.MERGE,
): void {
    if (mergeType === PgnMergeTypes.DISCARD || !source.nags?.length) {
        return;
    }

    if (mergeType === PgnMergeTypes.OVERWRITE || !target.nags) {
        target.nags = [...source.nags];
        return;
    }

    target.nags.push(...source.nags);
    target.nags = target.nags.filter((nag, index) => target.nags?.indexOf(nag) === index);
}

/**
 * Merges diagram arrows/fields from `source` into `target` (union, deduped).
 */
export function mergeMoveDrawables(
    source: Move,
    target: Move,
    mergeType: PgnMergeType = PgnMergeTypes.MERGE,
): void {
    if (mergeType === PgnMergeTypes.DISCARD) {
        return;
    }

    if (source.commentDiag?.colorArrows) {
        if (mergeType === PgnMergeTypes.OVERWRITE || !target.commentDiag?.colorArrows) {
            target.commentDiag = {
                ...target.commentDiag,
                colorArrows: [...source.commentDiag.colorArrows],
            } as DiagramComment;
        } else {
            target.commentDiag.colorArrows.push(...source.commentDiag.colorArrows);
            target.commentDiag.colorArrows = target.commentDiag.colorArrows.filter(
                (arrow, index) => target.commentDiag?.colorArrows?.indexOf(arrow) === index,
            );
        }
    }

    if (source.commentDiag?.colorFields) {
        if (mergeType === PgnMergeTypes.OVERWRITE || !target.commentDiag?.colorFields) {
            target.commentDiag = {
                ...target.commentDiag,
                colorFields: [...source.commentDiag.colorFields],
            } as DiagramComment;
        } else {
            target.commentDiag.colorFields.push(...source.commentDiag.colorFields);
            target.commentDiag.colorFields = target.commentDiag.colorFields.filter(
                (field, index) => target.commentDiag?.colorFields?.indexOf(field) === index,
            );
        }
    }
}

/**
 * Recursively merges a source line (and nested variations) into `target`.
 * Existing moves are reused; new SANs become variations. Comments/NAGs merge.
 */
export function recursiveMergeOpeningLine(
    line: Move[],
    target: Chess,
    currentTargetMove: Move | null,
    options: Required<OpeningPgnMergeOptions>,
): void {
    for (const move of line) {
        const newTargetMove = target.move(move.san, {
            previousMove: currentTargetMove,
            skipSeek: true,
        });
        if (!newTargetMove) {
            throw new OpeningPgnMergeError(
                `Unable to merge: invalid move ${move.san} at ply ${move.ply}`,
            );
        }

        mergeMoveComments(move, newTargetMove, options.commentMergeType);
        mergeMoveNags(move, newTargetMove, options.nagMergeType);
        mergeMoveDrawables(move, newTargetMove, options.drawableMergeType);

        for (const variation of move.variations) {
            recursiveMergeOpeningLine(variation, target, currentTargetMove, options);
        }

        currentTargetMove = newTargetMove;
    }
}

/**
 * Merges `source` into `target` in place. Both must start from the same position.
 */
export function mergeOpeningChessTrees(
    source: Chess,
    target: Chess,
    options: OpeningPgnMergeOptions = {},
): void {
    source.seek(null);
    target.seek(null);

    if (source.normalizedFen() !== target.normalizedFen()) {
        throw new OpeningPgnMergeError(
            'Unable to merge: the PGNs do not start from the same position',
        );
    }

    const resolved: Required<OpeningPgnMergeOptions> = {
        commentMergeType: options.commentMergeType ?? PgnMergeTypes.MERGE,
        nagMergeType: options.nagMergeType ?? PgnMergeTypes.MERGE,
        drawableMergeType: options.drawableMergeType ?? PgnMergeTypes.MERGE,
    };

    recursiveMergeOpeningLine(source.history(), target, null, resolved);
}

/**
 * Merges one or more incoming opening PGNs into a base repertoire PGN.
 * Keeps existing moves/comments/NAGs; adds new branches; appends comments when both exist.
 */
export function mergeOpeningPgns(
    basePgn: string,
    incomingPgns: string | string[],
    options: OpeningPgnMergeOptions = {},
): string {
    const parts = (Array.isArray(incomingPgns) ? incomingPgns : [incomingPgns])
        .map((p) => p.trim())
        .filter(Boolean);

    const target = basePgn.trim() ? new Chess({ pgn: basePgn.trim() }) : new Chess();

    for (const part of parts) {
        let source: Chess;
        try {
            source = new Chess({ pgn: part });
        } catch (cause) {
            throw new OpeningPgnMergeError(
                `Unable to merge: incoming PGN could not be parsed${
                    cause instanceof Error ? ` (${cause.message})` : ''
                }`,
            );
        }
        mergeOpeningChessTrees(source, target, options);
    }

    return target.renderPgn();
}
