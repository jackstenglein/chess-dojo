import { Chess, Move } from '@jackstenglein/chess';
import { Side } from '../courseEditor';

/** A position in which the student has to find a move, with its place in the PGN tree. */
export interface LessonQuestion {
    /** The opponent's move that leads to the position. Null at the start of the game. */
    before: Move | null;
    /** The move to find. Null until the author plays it. */
    expected: Move | null;
    /** Every other move the PGN has for this position, including those in nested variations. */
    alternatives: Move[];
    /** The first move of each variation around the question, outermost first. */
    lines: Move[];
    /** The moves to find in the innermost line, in order. */
    steps: Move[];
}

function nextMove(chess: Chess, move: Move | null): Move | null {
    return (move ? move.next : chess.history()[0]) ?? null;
}

/** A variation can hold further variations on its own first move. */
function siblings(move: Move): Move[] {
    return move.variations.flatMap(([first]) => [first, ...siblings(first)]);
}

function lineStart(move: Move): Move {
    let start = move;
    while (start.previous?.next === start) start = start.previous;
    return start;
}

function enclosingLines(chess: Chess, move: Move): Move[] {
    const start = lineStart(move);
    if (start === nextMove(chess, null)) return [];
    return [...(start.previous ? enclosingLines(chess, start.previous) : []), start];
}

/**
 * A student's move selects the question it answers. An opponent's move selects the next
 * question. The starting position selects the first question.
 *
 * @returns undefined if the opponent moves first and the game has no moves.
 */
export function findQuestion(
    chess: Chess,
    side: Side,
    selected: Move | null,
): LessonQuestion | undefined {
    const student = side[0];
    let before = selected;
    if (selected?.color === student) {
        before = selected.previous;
    } else if (!selected && chess.turn(null) !== student) {
        before = nextMove(chess, null);
        if (!before) return undefined;
    }

    const expected = nextMove(chess, before);
    const inLine = expected ?? before;
    const lines = inLine ? enclosingLines(chess, inLine) : [];
    const variation = lines.at(-1);
    const steps: Move[] = [];
    for (let move = variation ?? nextMove(chess, null); move; move = move.next) {
        // A student's variation starts with an answer to the question in the enclosing line.
        if (move.color === student && move !== variation) steps.push(move);
    }
    return {
        before,
        expected,
        alternatives: expected ? siblings(expected) : [],
        lines,
        steps,
    };
}

/** Count the moves that continue an answer, with their variations. Other answers don't count. */
export function movesAfter(answer: Move): number {
    let count = 0;
    for (let move = answer.next; move; move = move.next) {
        count += siblings(move).reduce((total, first) => total + 1 + movesAfter(first), 1);
    }
    return count;
}

/**
 * Delete the alternative and its continuation, then return to the question.
 * Keep variations on its first move because they answer the same question.
 *
 * @returns false if the move is not an alternative, for example because it became the main move.
 */
export function deleteAlternative(chess: Chess, expected: Move, alternative: Move): boolean {
    const holder = [expected, ...siblings(expected)].find((move) =>
        move.variations.some(([first]) => first === alternative),
    );
    const line = holder?.variations.find(([first]) => first === alternative);
    if (!holder || !line) return false;

    const before = expected.previous;
    if (chess.currentMove() !== before) chess.seek(before);
    holder.variations = holder.variations.flatMap((other) =>
        other === line ? alternative.variations : [other],
    );
    alternative.variations = [];
    // Attach the line to the main move so chess.delete removes only this alternative.
    expected.variations = [...expected.variations, line];
    chess.delete(alternative);
    if (chess.currentMove() !== before) chess.seek(before);
    return true;
}

/** Identify a position by the moves that lead to it. Undo replaces every `Move` object. */
export function movePath(move: Move | null): string {
    const path: string[] = [];
    for (let step = move; step; step = step.previous) path.push(step.san);
    return path.reverse().join(' ');
}
