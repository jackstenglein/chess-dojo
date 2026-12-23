/**
 * Report each question once per board visit, including retries. The question ends when the
 * student answers, resets or leaves. An accepted alternative counts as the answer. Later
 * questions use the main line even when the student chose an alternative.
 *
 * A visit lasts until the board unmounts. Replaying a question after a reset would skew
 * first attempts, but the first completion still counts. Reports carry no reader identifier.
 */
import type { LessonReport, LessonTurnReport } from '@/api/lessonStatsApi';
import type { Move } from '@jackstenglein/chess';
import type { StudyItem } from './book';
import type { CourseRef, LessonEvent, LessonResult, LessonState, MoveInput } from './courseEditor';

/** The server rejects reports over these limits. */
const WRONG_LIMIT = 10;
const PATH_LIMIT = 600;

const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

/** The course item a lesson board plays. */
export interface LessonStatsSource {
    course: CourseRef;
    item: string;
}

/**
 * Only a course's own chapter counts. Skip the member's games and personal copies, including the
 * preview of a chapter saved over a copy.
 */
export function lessonStatsSource(
    course: CourseRef | undefined,
    item: StudyItem,
    hasCopy: boolean,
): LessonStatsSource | undefined {
    if (!course || item.kind !== 'canonical' || hasCopy) return undefined;
    return { course: { type: course.type, id: course.id }, item: item.id };
}

export interface LessonStats {
    observe: (
        previous: LessonState,
        event: LessonEvent,
        result: LessonResult,
        alwaysShowHints: boolean,
    ) => void;
    /** Report an open question as unanswered when the student leaves. */
    leave: (alwaysShowHints: boolean, unloading: boolean) => void;
}

export function createLessonStats(
    item: string,
    send: (report: LessonReport, unloading: boolean) => void,
): LessonStats {
    const asked = new Set<string>();
    let question: { expected: Move; turn: LessonTurnReport } | undefined;
    let current: LessonState | undefined;
    let completed = false;

    // Check hints at the end of a turn. The setting can load or change during the turn.
    function see(state: LessonState, alwaysShowHints: boolean) {
        if (state.phase !== 'turn') return;
        const { expected } = state.step;
        if (question?.expected !== expected) {
            question = undefined;
            const path = pathTo(expected);
            if (path === undefined || asked.has(path)) return;
            asked.add(path);
            question = { expected, turn: { path, wrong: [] } };
        }
        const { turn } = question;
        if (state.moveShown) turn.solutionShown = true;
        if (state.hint === 'shown') turn.hint ??= 'user';
        else if (state.hint === 'auto' && alwaysShowHints) turn.hint ??= 'auto';
    }

    function close(finished: boolean, unloading = false) {
        const report: LessonReport = { id: crypto.randomUUID(), item };
        if (question) report.turn = question.turn;
        if (finished && !completed) report.completed = true;
        question = undefined;
        completed ||= finished;
        if (report.turn || report.completed) send(report, unloading);
    }

    return {
        observe(previous, event, { state, effects }, alwaysShowHints) {
            // The player returns the same state for an event it ignores.
            if (state === previous) return;
            see(previous, alwaysShowHints);
            current = state;

            const finished = effects.some((effect) => effect.type === 'complete');
            let ended = finished || event.type === 'reset';
            if (event.type === 'move' && question) {
                const { expected, turn } = question;
                const move = uci(event.move);
                if (state.phase !== 'wrong' && state.phase !== 'takingBack') {
                    turn.answer = { move, kind: move === uci(expected) ? 'right' : 'accepted' };
                    ended = true;
                } else if (turn.wrong.length < WRONG_LIMIT && !turn.wrong.includes(move)) {
                    turn.wrong.push(move);
                }
            }
            if (ended) close(finished);
        },
        leave(alwaysShowHints, unloading) {
            if (current) see(current, alwaysShowHints);
            close(false, unloading);
        },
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
