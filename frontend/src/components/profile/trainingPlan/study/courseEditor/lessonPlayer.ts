/**
 * The UI sends board events and timeouts to the reducer and applies the returned effects.
 *
 * A comment belongs to the position after its move, so it appears only while that position is on
 * the board. An opponent move waits for Next while a comment is showing. Without a comment, it
 * follows after a short delay.
 *
 * A comment on the game's first position gets a page of its own before the lesson starts. If the
 * first move is a question, the comment stays on screen as its prompt.
 *
 * A lesson that starts mid-game can first step through the earlier moves of both sides on Next.
 *
 * Guided moves allow only the indicated move and are never scored. After an accepted alternative,
 * Next restores the main move before play resumes.
 */
import { Move } from '@jackstenglein/chess';
import { Lesson, LessonStep } from './lesson';

const REPLY_MS = 300;
const TAKE_BACK_MS = 600;

export type Square = Move['from'];

export interface MoveInput {
    from: Square;
    to: Square;
    promotion?: string;
}

interface Shared {
    lesson: Lesson;
    /** Keep timer tokens unique across resets so old timeouts cannot advance a new run. */
    serial: number;
}

/**
 * `auto` follows the reader's "Always show hints" setting. `shown` and `hidden` override it for the
 * current turn. Showing the expected move also sets `hidden`.
 */
export type HintChoice = 'auto' | 'shown' | 'hidden';

/** `none` when the expected move has no hint. The text is `step.texts.hint`. */
export type Hint = 'none' | HintChoice;

interface Turn {
    step: LessonStep;
    /** The comment on the position, which serves as the prompt. */
    text: string;
    hint: Hint;
}

export type LessonState =
    /** Before the start. The UI skips this page if `readPreface` is empty. */
    | (Shared & { phase: 'intro'; text: string })
    /** The first `played` lead-in moves are on the board. `text` belongs to the last of them. */
    | (Shared & { phase: 'leadIn'; played: number; text: string })
    /** Showing the expected move hides the hint. */
    | (Shared & Turn & { phase: 'turn'; moveShown: boolean })
    /** The student plays the indicated move or continues. `text` belongs to the position before it. */
    | (Shared & { phase: 'guided'; step: LessonStep; text: string })
    /** A wrong move with feedback stays on the board until a retry. */
    | (Shared & Turn & { phase: 'wrong'; feedback: string })
    /** A wrong move without feedback, taken back when the timer fires. */
    | (Shared & Turn & { phase: 'takingBack'; timer: number })
    | (Shared & {
          phase: 'waiting';
          /** The last move on the board, null before the first. `text` is its comment. */
          after: Move | null;
          /** After an accepted alternative, Next resumes this step with its expected move. */
          resume?: LessonStep;
          /** The student found `after` as an answer, so the UI confirms it. */
          answered: boolean;
          text: string;
          /** A timer with this token advances the lesson. A null token requires Next. */
          timer: number | null;
      })
    | (Shared & { phase: 'complete'; text: string });

export type LessonEvent =
    | { type: 'start' }
    | { type: 'move'; move: MoveInput }
    /** Also applies while a wrong move is on the board, for the retry. */
    | { type: 'hint'; choice: HintChoice }
    | { type: 'showMove' }
    | { type: 'next' }
    | { type: 'retry' }
    | { type: 'timeout'; token: number }
    | { type: 'reset' };

export type LessonEffect =
    | { type: 'play'; move: Move }
    | { type: 'takeBack' }
    /** Send `{ type: 'timeout', token }` after `ms`. */
    | { type: 'timer'; ms: number; token: number }
    | { type: 'complete' };

export interface LessonResult {
    state: LessonState;
    effects: LessonEffect[];
}

/**
 * The comment on the game's first position. Empty if the lesson hides that position or has no
 * moves to start.
 */
export function readPreface(lesson: Lesson): string {
    if (lesson.leadIn) return lesson.leadIn.intro;
    return lesson.start || !lesson.after(null) ? '' : lesson.intro;
}

export function initialLessonState(lesson: Lesson): LessonState {
    return { phase: 'intro', lesson, text: (lesson.leadIn ?? lesson).intro, serial: 0 };
}

/** A lesson the student finished earlier. Reaching it this way does not report completion. */
export function completedLessonState(lesson: Lesson): LessonState {
    let text = lesson.intro;
    for (let step = lesson.after(null); step; step = lesson.after(step.expected)) {
        text = step.texts.comment;
    }
    return { phase: 'complete', lesson, text, serial: 0 };
}

/** Inapplicable events preserve the state reference and produce no effects. */
export function reduceLesson(state: LessonState, event: LessonEvent): LessonResult {
    const ignored = { state, effects: [] };
    switch (event.type) {
        case 'start':
            return state.phase === 'intro' ? start(state) : ignored;
        case 'move':
            if (state.phase === 'guided') {
                return sameMove(event.move, state.step.expected)
                    ? arrive(state, state.step, false)
                    : ignored;
            }
            return state.phase === 'turn' ? judge(state, event.move) : ignored;
        case 'hint':
            if (!('hint' in state) || state.hint === 'none' || state.hint === event.choice) {
                return ignored;
            }
            if (state.phase !== 'turn') {
                return { state: { ...state, hint: event.choice }, effects: [] };
            }
            return {
                state: { ...state, hint: event.choice, moveShown: false },
                effects: [],
            };
        case 'showMove':
            if (state.phase !== 'turn') {
                return ignored;
            }
            return {
                state: {
                    ...state,
                    hint: state.hint === 'none' ? 'none' : 'hidden',
                    moveShown: !state.moveShown,
                },
                effects: [],
            };
        case 'next':
            if (state.phase === 'leadIn') return stepForward(state);
            if (state.phase === 'guided') {
                const { state: next, effects } = arrive(state, state.step, false);
                return {
                    state: next,
                    effects: [{ type: 'play', move: state.step.expected }, ...effects],
                };
            }
            return state.phase === 'waiting' ? stopWaiting(state) : ignored;
        case 'retry':
            return state.phase === 'wrong' || state.phase === 'takingBack'
                ? takeBack(state)
                : ignored;
        case 'timeout':
            if (state.phase === 'waiting' && state.timer === event.token) {
                return stopWaiting(state);
            }
            if (state.phase === 'takingBack' && state.timer === event.token) {
                return takeBack(state);
            }
            return ignored;
        case 'reset':
            if (state.phase === 'intro') return ignored;
            return readPreface(state.lesson)
                ? {
                      state: { ...initialLessonState(state.lesson), serial: state.serial },
                      effects: [],
                  }
                : start(state);
        default:
            return ignoreUnknown(event, ignored);
    }
}

function ignoreUnknown(_event: never, ignored: LessonResult): LessonResult {
    return ignored;
}

function shared({ lesson, serial }: Shared): Shared {
    return { lesson, serial };
}

function start(state: Shared): LessonResult {
    if (!state.lesson.leadIn) return begin(state);
    const opening = { ...shared(state), phase: 'leadIn', played: 0, text: '' } as const;
    // Start lesson is already the click for the first earlier move.
    return readPreface(state.lesson) ? stepForward(opening) : { state: opening, effects: [] };
}

/** Play the next earlier move. The last one reaches the start of the lesson. */
function stepForward(state: Extract<LessonState, { phase: 'leadIn' }>): LessonResult {
    const steps = state.lesson.leadIn?.steps ?? [];
    const { expected, texts } = steps[state.played];
    const played = state.played + 1;
    const { state: next, effects } =
        played === steps.length
            ? begin(state)
            : { state: { ...state, played, text: texts.comment }, effects: [] };
    return { state: next, effects: [{ type: 'play', move: expected }, ...effects] };
}

function begin(state: Shared): LessonResult {
    const { intro, leadIn, start: from } = state.lesson;
    const first = state.lesson.after(null);
    if (!first) {
        // Opening a chapter that only has text must not record progress by itself.
        return { state: { ...shared(state), phase: 'complete', text: intro }, effects: [] };
    }
    // The student has just read the preface, so only a question still needs it.
    const wasRead = !leadIn && readPreface(state.lesson) !== '';
    if (first.by === 'opponent' && !wasRead) {
        return waitForReply(state, { after: from, answered: false, text: intro });
    }
    return goOn(state, null, wasRead && first.guided ? '' : intro);
}

/** Pause for a comment. Otherwise leave the position on the board for a moment. */
function waitForReply(
    state: Shared,
    shown: Pick<Extract<LessonState, { phase: 'waiting' }>, 'after' | 'answered' | 'text'>,
): LessonResult {
    if (shown.text) {
        return {
            state: { ...shared(state), ...shown, phase: 'waiting', timer: null },
            effects: [],
        };
    }
    const token = state.serial + 1;
    return {
        state: { ...shared(state), ...shown, serial: token, phase: 'waiting', timer: token },
        effects: [{ type: 'timer', ms: REPLY_MS, token }],
    };
}

/** Leave the comment on the student's move. After an accepted alternative, restore the main move. */
function stopWaiting(state: Extract<LessonState, { phase: 'waiting' }>): LessonResult {
    if (!state.resume) return goOn(state, state.after, '');
    const { state: next, effects } = arrive(state, state.resume, false);
    return { state: next, effects: [{ type: 'play', move: state.resume.expected }, ...effects] };
}

/** Show the comment on the student's move, which is on the board. */
function arrive(state: Shared, { expected, texts }: LessonStep, answered: boolean): LessonResult {
    return state.lesson.after(expected)
        ? waitForReply(state, { after: expected, answered, text: texts.comment })
        : complete(state, texts.comment);
}

/**
 * Advance past `after`, through an automatic opponent move, to the student's turn or completion.
 *
 * @param text The comment on the position after `after`, if it should stay on screen.
 */
function goOn(state: Shared, after: Move | null, text: string): LessonResult {
    const step = state.lesson.after(after);
    if (!step) {
        return complete(state, text);
    }
    if (step.guided) {
        return { state: { ...shared(state), phase: 'guided', step, text }, effects: [] };
    }
    if (step.by === 'student') {
        return { state: turn(state, step, text), effects: [] };
    }
    const { state: next, effects } = goOn(state, step.expected, step.texts.comment);
    return { state: next, effects: [{ type: 'play', move: step.expected }, ...effects] };
}

function turn(state: Shared, step: LessonStep, text: string): LessonState {
    return {
        ...shared(state),
        phase: 'turn',
        step,
        text,
        hint: step.texts.hint ? 'auto' : 'none',
        moveShown: false,
    };
}

function judge(state: Extract<LessonState, { phase: 'turn' }>, move: MoveInput): LessonResult {
    const { step } = state;
    const base = shared(state);
    const token = state.serial + 1;
    if (!sameMove(move, step.expected)) {
        // The UI and nested variations can add duplicate moves to the same game.
        // Check all matches for an accepted answer or feedback.
        const answers = step.answered.filter((answer) => sameMove(move, answer.move));
        const accepted = answers.find((answer) => answer.accepted);
        if (accepted) {
            return {
                state: {
                    ...base,
                    phase: 'waiting',
                    after: accepted.move,
                    resume: step,
                    answered: true,
                    text: accepted.feedback,
                    timer: null,
                },
                effects: [],
            };
        }
        const feedback = answers.find((answer) => answer.feedback)?.feedback ?? step.texts.wrong;
        const keep = { step, text: state.text, hint: state.hint };
        if (feedback) {
            return { state: { ...base, ...keep, phase: 'wrong', feedback }, effects: [] };
        }
        return {
            state: { ...base, ...keep, serial: token, phase: 'takingBack', timer: token },
            effects: [{ type: 'timer', ms: TAKE_BACK_MS, token }],
        };
    }
    return arrive(base, step, true);
}

function takeBack(state: Extract<LessonState, { phase: 'wrong' | 'takingBack' }>): LessonResult {
    return {
        state: {
            ...shared(state),
            phase: 'turn',
            step: state.step,
            text: state.text,
            hint: state.hint,
            moveShown: false,
        },
        effects: [{ type: 'takeBack' }],
    };
}

/** Report completion once when entering `complete`. */
function complete(state: Shared, text: string): LessonResult {
    return {
        state: { ...shared(state), phase: 'complete', text },
        effects: [{ type: 'complete' }],
    };
}

export function sameMove(move: MoveInput, expected: MoveInput): boolean {
    return (
        move.from === expected.from &&
        move.to === expected.to &&
        (move.promotion ?? '') === (expected.promotion ?? '')
    );
}
