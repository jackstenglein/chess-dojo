import { Chess, Move } from '@jackstenglein/chess';
import {
    readDefaultStep,
    readGuidedArrows,
    readIntro,
    readLessonStart,
    readMoveTexts,
} from './itemPgn';
import { ItemPlan, MoveTexts } from './model';

/** The lesson stays on the main line even after an accepted alternative. */
export interface LessonStep {
    expected: Move;
    /** The player makes opponent moves automatically. */
    by: 'student' | 'opponent';
    /** Guided moves hide hints, feedback and alternatives but keep them in the PGN. */
    guided: boolean;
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
    /** The mainline move the lesson starts after. Null at the start of the game. */
    start: Move | null;
    /** The comment on the position where the lesson starts. */
    intro: string;
    /** The game's intro and the moves the student clicks through to reach a later start. */
    leadIn?: { intro: string; steps: LessonStep[] };
    /** Draw an arrow for each guided move. */
    arrows: boolean;
    /** Pass null for the lesson's first step. The last mainline move has no next step. */
    after(move: Move | null): LessonStep | undefined;

    /** Return the selected move's lesson step, or undefined for a variation. */
    step(move: Move): LessonStep | undefined;
}

/**
 * The student's move on a position. Undefined for the opponent's moves and for the earlier moves,
 * which the student clicks through. Null is the first position of the game.
 */
export function studentStep(lesson: Lesson, position: Move | null): LessonStep | undefined {
    const isEarlier =
        lesson.leadIn && (!position || lesson.leadIn.steps.some((s) => s.expected === position));
    if (isEarlier && position !== lesson.start) return undefined;
    if (position && !lesson.step(position)) return undefined;
    const step = lesson.after(position);
    return step?.by === 'student' ? step : undefined;
}

/** PGN can nest alternatives on the first move of a variation, as in `1. e4 (1. d4 (1. c4))`. */
function alternativesTo(move: Move): Move[] {
    return move.variations.flatMap(([first]) => [first, ...alternativesTo(first)]);
}

/** The student plays `plan.side`, or both sides in Memorize mode. */
export function readLesson(chess: Chess, plan: ItemPlan): Lesson {
    const first = chess.history()[0];
    const mark = plan.mode === 'lesson' ? readLessonStart(chess) : undefined;
    const start = mark?.move ?? null;
    const defaultStep = readDefaultStep(chess);

    // A variation's first move is never the game's first mainline move.
    const onMainLine = (move: Move) => !!first && move.variation[0] === first;

    function stepOf(expected: Move): LessonStep {
        const texts = readMoveTexts(expected);
        const by =
            plan.mode === 'memorize' || expected.color === plan.side[0] ? 'student' : 'opponent';
        return {
            expected,
            by,
            guided:
                plan.mode === 'lesson' &&
                by === 'student' &&
                (texts.step ?? defaultStep) === 'guided',
            texts,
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
        start,
        intro: start ? readMoveTexts(start).comment : readIntro(chess),
        ...(mark &&
            !mark.skipEarlier && {
                leadIn: {
                    intro: readIntro(chess),
                    steps: chess
                        .history()
                        .slice(0, chess.history().indexOf(mark.move) + 1)
                        .map(stepOf),
                },
            }),
        arrows: readGuidedArrows(chess),
        after(move) {
            const from = move ?? start;
            const expected = from ? from.next : (first ?? null);
            return expected ? stepOf(expected) : undefined;
        },
        step(move) {
            return onMainLine(move) ? stepOf(move) : undefined;
        },
    };
}
