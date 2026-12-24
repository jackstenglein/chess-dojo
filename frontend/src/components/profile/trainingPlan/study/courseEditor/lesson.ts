import { Chess, Move } from '@jackstenglein/chess';
import { readIntro, readMoveTexts } from './itemPgn';
import { ItemPlan, MoveTexts } from './model';

/** The lesson stays on the main line even after an accepted alternative. */
export interface LessonStep {
    expected: Move;
    /** The player makes opponent moves automatically. */
    by: 'student' | 'opponent';
    /**
     * Show `hint` before the move and `comment` after the move. Use `wrong` when the
     * student misses the expected move and no variation supplies feedback.
     */
    texts: MoveTexts;
    /**
     * Each variation starts with an alternative move. Its comment supplies the feedback.
     * The same move can appear more than once. Only Lesson mode honors alternatives the
     * author marked as correct.
     */
    answered: { move: Move; feedback: string; accepted: boolean }[];
}

export interface Lesson {
    plan: ItemPlan;
    intro: string;
    /** Pass null for the first step. The last mainline move has no next step. */
    after(move: Move | null): LessonStep | undefined;

    /** Return the selected move's lesson step, or undefined for a variation. */
    step(move: Move): LessonStep | undefined;
}

/** PGN can nest alternatives on the first move of a variation, as in `1. e4 (1. d4 (1. c4))`. */
function alternativesTo(move: Move): Move[] {
    return move.variations.flatMap(([first]) => [first, ...alternativesTo(first)]);
}

/** The student plays `plan.side`, or both sides in Memorize mode. */
export function readLesson(chess: Chess, plan: ItemPlan): Lesson {
    const first = chess.history()[0];

    // A variation's first move is never the game's first mainline move.
    const onMainLine = (move: Move) => !!first && move.variation[0] === first;

    function stepOf(expected: Move): LessonStep {
        return {
            expected,
            by:
                plan.mode === 'memorize' || expected.color === plan.side[0]
                    ? 'student'
                    : 'opponent',
            texts: readMoveTexts(expected),
            answered: alternativesTo(expected).map((move) => {
                const { comment, accepted } = readMoveTexts(move);
                return {
                    move,
                    feedback: comment,
                    accepted: plan.mode === 'lesson' && accepted === true,
                };
            }),
        };
    }

    return {
        plan,
        intro: readIntro(chess),
        after(move) {
            const expected = move ? move.next : (first ?? null);
            return expected ? stepOf(expected) : undefined;
        },
        step(move) {
            return onMainLine(move) ? stepOf(move) : undefined;
        },
    };
}
