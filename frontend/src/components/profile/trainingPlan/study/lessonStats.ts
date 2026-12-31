/**
 * Group retries in one report until the student answers or resets. Leaving the chapter pauses the
 * attempt, so an open question waits in the saved state instead of counting as unanswered.
 * An accepted alternative ends the question. The next question follows the main line.
 *
 * Report each question and the first completion once per saved state, even after a reset.
 * Reports omit the reader's identity.
 */
import type { LessonReport, LessonTurnReport } from '@/api/lessonStatsApi';
import type { Move } from '@jackstenglein/chess';
import type { StudyItem } from './book';
import type { CourseRef, LessonEvent, LessonResult, LessonState, MoveInput } from './courseEditor';

/** The server rejects reports over these limits. */
const WRONG_LIMIT = 10;
const PATH_LIMIT = 600;

const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

export interface LessonStatsSource {
    course: CourseRef;
    item: string;
}

/** Skip personal games and working copies, even when the member previews the saved chapter. */
export function lessonStatsSource(
    course: CourseRef | undefined,
    item: StudyItem,
    hasCopy: boolean,
): LessonStatsSource | undefined {
    if (!course || item.kind !== 'canonical' || hasCopy) return undefined;
    return { course: { type: course.type, id: course.id }, item: item.id };
}

/** Saved with the attempt so a restored lesson never repeats a report. */
export interface LessonStatsState {
    /** The plies of the questions seen so far. They all belong to the main line. */
    asked: number[];
    question?: { ply: number; turn: LessonTurnReport };
    completed?: boolean;
}

export type ObserveLesson = (
    previous: LessonState,
    event: LessonEvent,
    result: LessonResult,
    alwaysShowHints: boolean,
) => void;

/** @param stats Updated in place after each event. */
export function createLessonStats(
    item: string,
    stats: LessonStatsState,
    send: (report: LessonReport) => void,
): ObserveLesson {
    // Check hints at the end of a turn. The setting can load or change during the turn.
    function see(state: LessonState, alwaysShowHints: boolean) {
        if (state.phase !== 'turn') return;
        const { expected } = state.step;
        const { ply } = expected;
        if (stats.question?.ply !== ply) {
            stats.question = undefined;
            const path = pathTo(expected);
            if (path === undefined || stats.asked.includes(ply)) return;
            stats.asked.push(ply);
            stats.question = { ply, turn: { path, wrong: [] } };
        }
        const { turn } = stats.question;
        if (state.moveShown) turn.solutionShown = true;
        if (state.hint === 'shown') turn.hint ??= 'user';
        else if (state.hint === 'auto' && alwaysShowHints) turn.hint ??= 'auto';
    }

    function close(finished: boolean) {
        const report: LessonReport = { id: crypto.randomUUID(), item };
        if (stats.question) report.turn = stats.question.turn;
        if (finished && !stats.completed) report.completed = true;
        stats.question = undefined;
        stats.completed ||= finished;
        if (report.turn || report.completed) send(report);
    }

    return (previous, event, { state, effects }, alwaysShowHints) => {
        // The player returns the same state for an event it ignores.
        if (state === previous) return;
        see(previous, alwaysShowHints);

        const finished = effects.some((effect) => effect.type === 'complete');
        let ended = finished || event.type === 'reset';
        if (event.type === 'move' && previous.phase === 'turn' && stats.question) {
            const { turn } = stats.question;
            const move = uci(event.move);
            if (state.phase !== 'wrong' && state.phase !== 'takingBack') {
                const isExpected = move === uci(previous.step.expected);
                turn.answer = { move, kind: isExpected ? 'right' : 'accepted' };
                ended = true;
            } else if (turn.wrong.length < WRONG_LIMIT && !turn.wrong.includes(move)) {
                turn.wrong.push(move);
            }
        }
        if (ended) close(finished);
    };
}

function uci({ from, to, promotion }: MoveInput): string {
    return `${from}${to}${promotion ?? ''}`;
}

/** The main-line moves before `expected`. Undefined if the server cannot follow them. */
function pathTo(expected: Move): string | undefined {
    const path: string[] = [];
    for (let move = expected.previous; move; move = move.previous) path.push(uci(move));
    if (path.length > PATH_LIMIT || !path.every((move) => UCI.test(move))) return undefined;
    return path.reverse().join(' ');
}
