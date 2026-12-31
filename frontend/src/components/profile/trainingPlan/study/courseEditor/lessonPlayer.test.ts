import { Chess, Move } from '@jackstenglein/chess';
import { describe, expect, it } from 'vitest';
import { itemTagPatch, writeIntro, writeLessonStart, writeMoveTexts, writeTags } from './itemPgn';
import { Lesson, readLesson } from './lesson';
import {
    LessonEffect,
    LessonEvent,
    LessonResult,
    LessonState,
    initialLessonState,
    reduceLesson,
} from './lessonPlayer';
import { ItemPlan, MoveTexts, StepKind } from './model';

const WHITE: ItemPlan = { mode: 'lesson', side: 'white' };
const BLACK: ItemPlan = { mode: 'lesson', side: 'black' };
const FEN_BLACK = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 b - - 0 1';
const FEN_PROMOTION = '8/P6k/8/8/8/8/8/K7 w - - 0 1';

const showHint: LessonEvent = { type: 'hint', choice: 'shown' };
const hideHint: LessonEvent = { type: 'hint', choice: 'hidden' };
const followSetting: LessonEvent = { type: 'hint', choice: 'auto' };

interface Written {
    fen?: string;
    intro?: string;
    /** Texts per mainline ply, counted from 0. */
    texts?: Record<number, Partial<MoveTexts>>;
    defaultStep?: StepKind;
    /** The ply of the move the lesson starts after, counted from 0. */
    start?: number;
    skipEarlier?: boolean;
}

function withFen(pgn: string, fen?: string): string {
    return fen ? `[SetUp "1"]\n[FEN "${fen}"]\n\n${pgn}` : pgn;
}

function lessonOf(pgn: string, plan: ItemPlan, written: Written = {}): Lesson {
    const chess = new Chess({ pgn: withFen(pgn, written.fen) });
    const history = chess.history();
    if (written.intro) {
        writeIntro(chess, written.intro);
    }
    for (const [ply, texts] of Object.entries(written.texts ?? {})) {
        writeMoveTexts(chess, history[Number(ply)], texts);
    }
    if (written.start !== undefined) {
        writeLessonStart(chess, history[written.start], written.skipEarlier);
    }
    const saved = writeTags(chess.renderPgn(), itemTagPatch({ defaultStep: written.defaultStep }));
    return readLesson(new Chess({ pgn: saved }), plan);
}

function unreachable(value: never): never {
    throw new Error(`Unexpected value: ${JSON.stringify(value)}`);
}

/** Show the UI state with moves in chess notation. */
function view(state: LessonState) {
    switch (state.phase) {
        case 'intro':
        case 'complete':
            return { phase: state.phase, text: state.text };
        case 'turn':
            return {
                phase: state.phase,
                expected: state.step.expected.san,
                text: state.text,
                hint: state.hint,
                // Listed only when shown, so every other expectation rejects a revealed move.
                ...(state.moveShown && { moveShown: true }),
            };
        case 'leadIn':
            return { phase: state.phase, played: state.played, text: state.text };
        case 'guided':
            return {
                phase: state.phase,
                expected: state.step.expected.san,
                text: state.text,
            };
        case 'wrong':
            return {
                phase: state.phase,
                expected: state.step.expected.san,
                text: state.text,
                hint: state.hint,
                feedback: state.feedback,
            };
        case 'takingBack':
            return {
                phase: state.phase,
                expected: state.step.expected.san,
                text: state.text,
                hint: state.hint,
                timer: state.timer,
            };
        case 'waiting':
            return {
                phase: state.phase,
                text: state.text,
                timer: state.timer,
                // Listed only for an accepted alternative, so other waits must not resume.
                ...(state.resume && {
                    accepted: state.after?.san,
                    main: state.resume.expected.san,
                }),
            };
        default:
            return unreachable(state);
    }
}

function viewEffect(effect: LessonEffect) {
    return effect.type === 'play' ? { type: 'play', san: effect.move.san } : effect;
}

function see({ state, effects }: LessonResult) {
    return { state: view(state), effects: effects.map(viewEffect) };
}

function drive(lesson: Lesson) {
    let state = initialLessonState(lesson);
    return {
        get state() {
            return state;
        },
        send(event: LessonEvent) {
            const result = reduceLesson(state, event);
            state = result.state;
            return see(result);
        },
    };
}

function play(lesson: Lesson, san: string, after: Move | null = null): LessonEvent {
    const position = new Chess();
    const before = (after ? after.after : lesson.after(null)?.expected.before) ?? '';
    position.load(before);
    const move = position.move(san);
    if (!move) {
        throw new Error(`${san} is illegal at ${before}`);
    }
    return { type: 'move', move: { from: move.from, to: move.to, promotion: move.promotion } };
}

function moveAt(state: LessonState, san: string): LessonEvent {
    if (state.phase !== 'turn') {
        throw new Error(`no student turn in ${state.phase}`);
    }
    const position = new Chess();
    position.load(state.step.expected.before);
    const move = position.move(san);
    if (!move) {
        throw new Error(`${san} is illegal at ${state.step.expected.before}`);
    }
    return { type: 'move', move: { from: move.from, to: move.to, promotion: move.promotion } };
}

describe('a full lesson as White', () => {
    const lesson = lessonOf('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 *', WHITE, {
        intro: 'The Ruy Lopez',
        texts: {
            0: { comment: 'Best by test', hint: 'Take the centre' },
            1: { comment: 'Black mirrors' },
            4: { comment: 'The Spanish' },
            5: { comment: 'Morphy defence' },
        },
    });

    it('shows the intro and pauses for comments on student moves before continuing', () => {
        const p = drive(lesson);
        expect(see({ state: p.state, effects: [] })).toEqual({
            state: { phase: 'intro', text: 'The Ruy Lopez' },
            effects: [],
        });
        expect(p.send({ type: 'start' })).toEqual({
            state: { phase: 'turn', expected: 'e4', text: 'The Ruy Lopez', hint: 'auto' },
            effects: [],
        });
        expect(p.send(showHint)).toEqual({
            state: { phase: 'turn', expected: 'e4', text: 'The Ruy Lopez', hint: 'shown' },
            effects: [],
        });
        expect(p.send(moveAt(p.state, 'e4'))).toEqual({
            state: { phase: 'waiting', text: 'Best by test', timer: null },
            effects: [],
        });
        expect(p.send({ type: 'next' })).toEqual({
            state: { phase: 'turn', expected: 'Nf3', text: 'Black mirrors', hint: 'none' },
            effects: [{ type: 'play', san: 'e5' }],
        });
        expect(p.send(moveAt(p.state, 'Nf3'))).toEqual({
            state: { phase: 'waiting', text: '', timer: 1 },
            effects: [{ type: 'timer', ms: 300, token: 1 }],
        });
        expect(p.send({ type: 'timeout', token: 1 })).toEqual({
            state: { phase: 'turn', expected: 'Bb5', text: '', hint: 'none' },
            effects: [{ type: 'play', san: 'Nc6' }],
        });
        expect(p.send(moveAt(p.state, 'Bb5'))).toEqual({
            state: { phase: 'waiting', text: 'The Spanish', timer: null },
            effects: [],
        });
        expect(p.send({ type: 'next' })).toEqual({
            state: { phase: 'complete', text: 'Morphy defence' },
            effects: [{ type: 'play', san: 'a6' }, { type: 'complete' }],
        });
    });
});

describe('a full lesson as Black', () => {
    it("shows only the comment on the opponent's move once that move is on the board", () => {
        const p = drive(
            lessonOf('1. e4 c5 2. Nf3 d6 *', BLACK, {
                intro: 'The Sicilian',
                texts: { 0: { comment: 'White takes the centre' }, 2: { comment: 'Developing' } },
            }),
        );
        expect(p.send({ type: 'start' }).state).toMatchObject({
            phase: 'turn',
            text: 'White takes the centre',
        });
        p.send(moveAt(p.state, 'c5'));
        expect(p.send({ type: 'timeout', token: 1 }).state).toMatchObject({
            phase: 'turn',
            text: 'Developing',
        });
    });

    it('plays the first move when the student leaves the intro', () => {
        const lesson = lessonOf('1. e4 c5 2. Nf3 d6 *', BLACK, {
            intro: 'The Sicilian',
            texts: {
                1: { hint: 'Fight for d4' },
                2: { comment: 'The main line' },
                3: { comment: 'Najdorf soon' },
            },
        });
        const p = drive(lesson);
        expect(p.send({ type: 'start' })).toEqual({
            state: { phase: 'turn', expected: 'c5', text: '', hint: 'auto' },
            effects: [{ type: 'play', san: 'e4' }],
        });
        expect(p.send(moveAt(p.state, 'c5'))).toEqual({
            state: { phase: 'waiting', text: '', timer: 1 },
            effects: [{ type: 'timer', ms: 300, token: 1 }],
        });
        expect(p.send({ type: 'timeout', token: 1 })).toEqual({
            state: { phase: 'turn', expected: 'd6', text: 'The main line', hint: 'none' },
            effects: [{ type: 'play', san: 'Nf3' }],
        });
        expect(p.send(moveAt(p.state, 'd6'))).toEqual({
            state: { phase: 'complete', text: 'Najdorf soon' },
            effects: [{ type: 'complete' }],
        });
    });

    it('starts with the student from a position with Black to move', () => {
        const lesson = lessonOf('1... Kf8 2. Rd8+ Ke7 *', BLACK, {
            fen: FEN_BLACK,
            intro: 'Escape the back rank',
            texts: { 1: { comment: 'Check!' } },
        });
        const p = drive(lesson);
        expect(p.send({ type: 'start' })).toEqual({
            state: { phase: 'turn', expected: 'Kf8', text: 'Escape the back rank', hint: 'none' },
            effects: [],
        });
        expect(p.send(moveAt(p.state, 'Kf8'))).toEqual({
            state: { phase: 'waiting', text: '', timer: 1 },
            effects: [{ type: 'timer', ms: 300, token: 1 }],
        });
        expect(p.send({ type: 'timeout', token: 1 })).toEqual({
            state: { phase: 'turn', expected: 'Ke7', text: 'Check!', hint: 'none' },
            effects: [{ type: 'play', san: 'Rd8+' }],
        });
        expect(p.send(moveAt(p.state, 'Ke7'))).toEqual({
            state: { phase: 'complete', text: '' },
            effects: [{ type: 'complete' }],
        });
    });
});

describe('memorize mode', () => {
    it('asks the student to play both sides', () => {
        const lesson = lessonOf(
            '1. e4 e5 2. Nf3 *',
            { mode: 'memorize', side: 'white' },
            {
                texts: { 1: { comment: 'Symmetry' } },
            },
        );
        const p = drive(lesson);
        expect(p.send({ type: 'start' })).toEqual({
            state: { phase: 'turn', expected: 'e4', text: '', hint: 'none' },
            effects: [],
        });
        expect(p.send(moveAt(p.state, 'e4'))).toEqual({
            state: { phase: 'waiting', text: '', timer: 1 },
            effects: [{ type: 'timer', ms: 300, token: 1 }],
        });
        expect(p.send({ type: 'timeout', token: 1 })).toEqual({
            state: { phase: 'turn', expected: 'e5', text: '', hint: 'none' },
            effects: [],
        });
        expect(p.send(moveAt(p.state, 'e5'))).toEqual({
            state: { phase: 'waiting', text: 'Symmetry', timer: null },
            effects: [],
        });
        expect(p.send({ type: 'next' })).toEqual({
            state: { phase: 'turn', expected: 'Nf3', text: '', hint: 'none' },
            effects: [],
        });
        expect(p.send(moveAt(p.state, 'Nf3'))).toEqual({
            state: { phase: 'complete', text: '' },
            effects: [{ type: 'complete' }],
        });
    });
});

describe('wrong moves', () => {
    const lesson = lessonOf('1. e4 (1. d4 { Not today }) (1. c4) e5 2. Nf3 *', WHITE, {
        intro: 'Open games',
        texts: { 0: { wrong: 'Push the king pawn' } },
    });

    function atStart() {
        const p = drive(lesson);
        p.send({ type: 'start' });
        return p;
    }

    it("shows the variation's feedback when the student plays its first move", () => {
        const p = atStart();
        expect(p.send(moveAt(p.state, 'd4'))).toEqual({
            state: {
                phase: 'wrong',
                expected: 'e4',
                text: 'Open games',
                hint: 'none',
                feedback: 'Not today',
            },
            effects: [],
        });
        expect(p.send({ type: 'retry' })).toEqual({
            state: { phase: 'turn', expected: 'e4', text: 'Open games', hint: 'none' },
            effects: [{ type: 'takeBack' }],
        });
    });

    it('uses the wrong-move text when no variation supplies feedback', () => {
        const p = atStart();
        expect(p.send(moveAt(p.state, 'c4')).state).toMatchObject({
            phase: 'wrong',
            feedback: 'Push the king pawn',
        });
        p.send({ type: 'retry' });
        expect(p.send(moveAt(p.state, 'Nf3'))).toEqual({
            state: {
                phase: 'wrong',
                expected: 'e4',
                text: 'Open games',
                hint: 'none',
                feedback: 'Push the king pawn',
            },
            effects: [],
        });
    });

    it('takes back a wrong move after 600 ms if it has no feedback', () => {
        const p = atStart();
        p.send(moveAt(p.state, 'e4'));
        p.send({ type: 'next' });
        expect(p.send(moveAt(p.state, 'Nc3'))).toEqual({
            state: {
                phase: 'takingBack',
                expected: 'Nf3',
                text: '',
                hint: 'none',
                timer: 2,
            },
            effects: [{ type: 'timer', ms: 600, token: 2 }],
        });
        expect(p.send({ type: 'timeout', token: 2 })).toEqual({
            state: { phase: 'turn', expected: 'Nf3', text: '', hint: 'none' },
            effects: [{ type: 'takeBack' }],
        });
    });

    it('ignores a second wrong move while the first is still on the board', () => {
        const p = atStart();
        p.send(moveAt(p.state, 'd4'));
        const wrong = p.state;
        const second = reduceLesson(wrong, play(lesson, 'e4'));
        expect(second.state).toBe(wrong);
        expect(second.effects).toEqual([]);
        p.send({ type: 'retry' });
        expect(p.send(moveAt(p.state, 'e4')).state.phase).toBe('waiting');
    });

    it('ignores a move while the automatic take-back is pending', () => {
        const p = atStart();
        p.send(moveAt(p.state, 'e4'));
        p.send({ type: 'next' });
        const event = moveAt(p.state, 'Nf3');
        p.send(moveAt(p.state, 'Nc3'));
        const pending = p.state;
        const result = reduceLesson(pending, event);
        expect(result.state).toBe(pending);
        expect(result.effects).toEqual([]);
    });

    it('checks the promotion piece', () => {
        const promotion = lessonOf('1. a8=Q Kg6 2. Qb8 *', WHITE, { fen: FEN_PROMOTION });
        const p = drive(promotion);
        p.send({ type: 'start' });
        expect(p.send(moveAt(p.state, 'a8=N')).state.phase).toBe('takingBack');
        p.send({ type: 'retry' });
        expect(p.send(moveAt(p.state, 'a8=Q')).state.phase).toBe('waiting');
    });
});

describe('accepted alternatives', () => {
    const next: LessonEvent = { type: 'next' };
    const retry: LessonEvent = { type: 'retry' };
    const reset: LessonEvent = { type: 'reset' };

    /** Use one game for the board and lesson, including moves the student adds off the main line. */
    function onBoard(pgn: string, plan: ItemPlan = WHITE) {
        const chess = new Chess({ pgn });
        chess.seek(null);
        let state = initialLessonState(readLesson(chess, plan));
        function send(event: LessonEvent) {
            const result = reduceLesson(state, event);
            if (result.state !== state) {
                state = result.state;
                if (event.type === 'move') expect(chess.move(event.move)).not.toBeNull();
                if (event.type === 'reset') chess.seek(null);
            }
            for (const effect of result.effects) {
                if (effect.type === 'play') chess.seek(effect.move);
                if (effect.type === 'takeBack') chess.seek(chess.previousMove());
            }
            return see(result);
        }
        const started = send({ type: 'start' });
        return { chess, started, send, play: (san: string) => send(moveAt(state, san)) };
    }

    /** 1. d4 and 2. Nc3 are accepted. The line after 1. d4 has its own replies and answers. */
    const TWO_ACCEPTED =
        '1. e4 (1. d4 {[%dojoAccept 1] Just as good} 1... d5 {Not played} 2. c4 (2. e3 {[%dojoAccept 1]}) 2... e6) 1... e5 {Black answers} 2. Nf3 {[%dojoWrong Hit e5]} (2. Nc3 {[%dojoAccept 1] Vienna} 2... Nf6) 2... Nc6 *';

    it('shows feedback and resumes the main line on Next', () => {
        const p = onBoard(TWO_ACCEPTED);
        const [, e5, , nc6] = p.chess.history();
        expect(p.play('d4')).toEqual({
            state: {
                phase: 'waiting',
                text: 'Just as good',
                timer: null,
                accepted: 'd4',
                main: 'e4',
            },
            effects: [],
        });
        expect(p.chess.currentMove()?.san).toBe('d4');

        const turn = { expected: 'Nf3', text: 'Black answers', hint: 'none' };
        expect(p.send(next)).toEqual({
            state: { phase: 'waiting', text: '', timer: 1 },
            effects: [
                { type: 'play', san: 'e4' },
                { type: 'timer', ms: 300, token: 1 },
            ],
        });
        expect(p.send({ type: 'timeout', token: 1 })).toEqual({
            state: { phase: 'turn', ...turn },
            effects: [{ type: 'play', san: 'e5' }],
        });
        expect(p.chess.currentMove()).toBe(e5);

        // The second a3 is already in the game.
        for (let i = 0; i < 2; i++) {
            expect(p.play('a3').state).toEqual({ phase: 'wrong', ...turn, feedback: 'Hit e5' });
            expect(p.send(retry).state).toEqual({ phase: 'turn', ...turn });
            expect(p.chess.currentMove()).toBe(e5);
        }

        expect(p.play('Nc3').state).toMatchObject({ accepted: 'Nc3', main: 'Nf3' });
        expect(p.send(next).effects).toContainEqual({ type: 'play', san: 'Nf3' });
        expect(p.send(next)).toEqual({
            state: { phase: 'complete', text: '' },
            effects: [{ type: 'play', san: 'Nc6' }, { type: 'complete' }],
        });
        expect(p.chess.currentMove()).toBe(nc6);
        expect(p.send(next).effects).toEqual([]);
    });

    it.each([
        ['continues', '1. e4 (1. d4 {[%dojoAccept 1]} 1... d5 2. c4) 1... e5 2. Nf3 *'],
        ['ends', '1. e4 (1. d4 {[%dojoAccept 1]}) 1... e5 2. Nf3 *'],
        [
            'continues under the same move',
            '1. e4 (1. d4 {[%dojoAccept 1]} (1. d4 d5 2. c4)) 1... e5 2. Nf3 *',
        ],
    ])('waits for Next without a comment when its line %s', (_, pgn) => {
        const p = onBoard(pgn);
        expect(p.play('d4')).toEqual({
            state: { phase: 'waiting', text: '', timer: null, accepted: 'd4', main: 'e4' },
            effects: [],
        });
        for (const token of [0, 1]) {
            expect(p.send({ type: 'timeout', token }).state.phase).toBe('waiting');
        }
        expect(p.send(next).effects).toEqual([
            { type: 'play', san: 'e4' },
            { type: 'timer', ms: 300, token: 1 },
        ]);
        expect(p.send({ type: 'timeout', token: 1 })).toEqual({
            state: { phase: 'turn', expected: 'Nf3', text: '', hint: 'none' },
            effects: [{ type: 'play', san: 'e5' }],
        });
    });

    it('finishes on the last mainline move even on replay', () => {
        const p = onBoard(
            '1. e4 {Best by test} (1. d4 {[%dojoAccept 1] Also fine} 1... d5 2. c4) *',
        );
        const [e4] = p.chess.history();
        for (let run = 0; run < 2; run++) {
            expect(p.play('d4')).toEqual({
                state: {
                    phase: 'waiting',
                    text: 'Also fine',
                    timer: null,
                    accepted: 'd4',
                    main: 'e4',
                },
                effects: [],
            });
            expect(p.send(next)).toEqual({
                state: { phase: 'complete', text: 'Best by test' },
                effects: [{ type: 'play', san: 'e4' }, { type: 'complete' }],
            });
            expect(p.chess.currentMove()).toBe(e4);
            expect(p.send(next).effects).toEqual([]);
            expect(p.send(reset).state).toMatchObject({ phase: 'turn', expected: 'e4' });
        }
        expect(p.play('e4').effects).toEqual([{ type: 'complete' }]);
    });

    it('finds nested alternatives on the first play and on replay', () => {
        const chess = new Chess({
            pgn: '1. e4 (1. d4 (1. c4 e5) (1. Nf3) 1... d5) 1... e5 2. Nf3 *',
        });
        const [e4] = chess.history();
        const [[c4], [nf3]] = e4.variations[0][0].variations;
        writeMoveTexts(chess, e4, { wrong: 'Take the centre' });
        writeMoveTexts(chess, c4, { accepted: true, comment: 'English' });
        writeMoveTexts(chess, nf3, { comment: 'Not yet' });
        const p = onBoard(chess.renderPgn());
        const e5 = p.chess.history()[1];
        for (let run = 0; run < 2; run++) {
            expect(p.play('Nf3').state).toMatchObject({ phase: 'wrong', feedback: 'Not yet' });
            p.send(retry);
            expect(p.play('d4').state).toMatchObject({
                phase: 'wrong',
                feedback: 'Take the centre',
            });
            p.send(retry);
            expect(p.play('c4').state).toMatchObject({
                text: 'English',
                accepted: 'c4',
                main: 'e4',
            });
            expect(p.send(next).effects[0]).toEqual({ type: 'play', san: 'e4' });
            expect(p.send(next).effects).toEqual([{ type: 'play', san: 'e5' }]);
            expect(p.chess.currentMove()).toBe(e5);
            p.send(reset);
        }
    });

    it('returns to the first turn when reset while waiting', () => {
        const p = onBoard(TWO_ACCEPTED);
        p.play('d4');
        expect(p.send(reset)).toEqual({
            state: { phase: 'turn', expected: 'e4', text: '', hint: 'none' },
            effects: [],
        });
        expect(p.play('e4').state).toEqual({ phase: 'waiting', text: '', timer: 1 });
    });

    it('pauses for the mainline comment after Black plays an accepted alternative', () => {
        const p = onBoard(
            '1. e4 (1. d4 {[%dojoAccept 1]}) 1... e5 {Claims space} (1... c5 {[%dojoAccept 1] Sicilian} 2. Nf3) 2. Nc3 {Vienna} 2... Nf6 *',
            BLACK,
        );
        // The automatic opponent never plays an alternative.
        expect(p.started.state).toMatchObject({ phase: 'waiting', timer: 1 });
        expect(p.send(next).effects).toEqual([{ type: 'play', san: 'e4' }]);
        expect(p.play('c5').state).toEqual({
            phase: 'waiting',
            text: 'Sicilian',
            timer: null,
            accepted: 'c5',
            main: 'e5',
        });
        expect(p.send(next)).toEqual({
            state: { phase: 'waiting', text: 'Claims space', timer: null },
            effects: [{ type: 'play', san: 'e5' }],
        });
        expect(p.send(next)).toEqual({
            state: { phase: 'turn', expected: 'Nf6', text: 'Vienna', hint: 'none' },
            effects: [{ type: 'play', san: 'Nc3' }],
        });
    });

    it('rejects alternatives in Memorize mode', () => {
        const p = onBoard(TWO_ACCEPTED, { mode: 'memorize', side: 'white' });
        expect(p.play('d4').state).toMatchObject({ phase: 'wrong', feedback: 'Just as good' });
    });
});

describe('Hints', () => {
    const lesson = lessonOf('1. e4 (1. d4 { Not today }) e5 2. Nf3 *', WHITE, {
        texts: { 0: { hint: 'The king pawn' } },
    });

    it('ignores hint requests when the expected move has no hint', () => {
        const p = drive(lesson);
        p.send({ type: 'start' });
        p.send(moveAt(p.state, 'e4'));
        p.send({ type: 'next' });
        const turn = p.state;
        expect(view(turn)).toMatchObject({ expected: 'Nf3', hint: 'none' });
        for (const event of [showHint, hideHint, followSetting]) {
            const result = reduceLesson(turn, event);
            expect(result.state).toBe(turn);
            expect(result.effects).toEqual([]);
        }
    });

    it('stays visible through a retry and disappears on the next move', () => {
        const p = drive(lesson);
        p.send({ type: 'start' });
        expect(p.send(showHint).state).toMatchObject({ hint: 'shown' });
        expect(p.send(moveAt(p.state, 'd4')).state).toMatchObject({
            phase: 'wrong',
            hint: 'shown',
        });
        expect(p.send({ type: 'retry' }).state).toMatchObject({ phase: 'turn', hint: 'shown' });
        p.send(moveAt(p.state, 'e4'));
        expect(p.send({ type: 'next' }).state).toMatchObject({
            phase: 'turn',
            expected: 'Nf3',
            hint: 'none',
        });
    });

    it('remembers the hint choice on retry and resets it on replay', () => {
        const p = drive(lesson);
        p.send({ type: 'start' });
        for (const choice of ['shown', 'hidden', 'shown', 'hidden'] as const) {
            expect(p.send({ type: 'hint', choice })).toEqual({
                state: { phase: 'turn', expected: 'e4', text: '', hint: choice },
                effects: [],
            });
        }
        const turn = p.state;
        expect(reduceLesson(turn, hideHint).state).toBe(turn);
        p.send(moveAt(p.state, 'd4'));
        expect(p.send({ type: 'retry' }).state).toMatchObject({ hint: 'hidden' });
        expect(p.send({ type: 'reset' }).state).toMatchObject({ phase: 'turn', hint: 'auto' });
    });

    it('uses the hint setting at the start of each turn', () => {
        const p = drive(
            lessonOf('1. e4 e5 2. Nf3 *', WHITE, {
                texts: { 0: { hint: 'The king pawn' }, 2: { hint: 'The knight' } },
            }),
        );
        p.send({ type: 'start' });
        p.send(hideHint);
        p.send(moveAt(p.state, 'e4'));
        expect(p.send({ type: 'next' }).state).toMatchObject({ expected: 'Nf3', hint: 'auto' });
    });

    it.each([
        ['d4', 'wrong'],
        ['c4', 'takingBack'],
    ])('takes a changed setting into the retry of %s', (san, phase) => {
        const p = drive(lesson);
        p.send({ type: 'start' });
        p.send(hideHint);
        p.send(moveAt(p.state, san));
        const changed = p.send(followSetting);
        expect(changed.state).toMatchObject({ phase, hint: 'auto' });
        expect(changed.effects).toEqual([]);
        expect(p.send({ type: 'retry' }).state).toMatchObject({ phase: 'turn', hint: 'auto' });
    });

    it('keeps the hint text on the current lesson step', () => {
        const p = drive(lesson);
        p.send({ type: 'start' });
        p.send(showHint);
        const state = p.state;
        expect(state.phase === 'turn' && state.step.texts.hint).toBe('The king pawn');
    });
});

describe('Show the move', () => {
    const lesson = lessonOf('1. e4 (1. d4 { Not today }) e5 2. Nf3 *', WHITE, {
        texts: { 0: { hint: 'The king pawn' } },
    });
    const showMove: LessonEvent = { type: 'showMove' };
    const fresh = { phase: 'turn', expected: 'e4', text: '', hint: 'auto' };
    // The shown move replaces the hint, which stays hidden when the move is hidden again.
    const hidden = { ...fresh, hint: 'hidden' };
    const shown = { ...hidden, moveShown: true };

    function atStart() {
        const p = drive(lesson);
        p.send({ type: 'start' });
        return p;
    }

    it('shows and hides the expected move without playing it', () => {
        const p = atStart();
        for (const state of [shown, hidden, shown]) {
            expect(p.send(showMove)).toEqual({ state, effects: [] });
        }
        const turn = p.state;
        expect(p.send({ type: 'next' }).effects).toEqual([]);
        expect(p.state).toBe(turn);
        expect(p.send(moveAt(p.state, 'e4')).state.phase).toBe('waiting');
    });

    it('switches between a hint and the expected move', () => {
        const p = atStart();
        p.send(showHint);
        expect(p.send(showMove).state).toEqual(shown);
        expect(p.send(showHint).state).toEqual({ ...hidden, hint: 'shown' });
        p.send(showMove);
        expect(p.send(showMove).state).toEqual(hidden);
    });

    it('hides the expected move when hints turn on', () => {
        const p = atStart();
        p.send(showMove);
        expect(p.send(hideHint).state).toEqual(shown);
        expect(p.send(followSetting).state).toEqual(fresh);
    });

    it.each([
        ['d4', 'wrong'],
        ['c4', 'takingBack'],
    ])('is hidden again after a retry of %s', (san, phase) => {
        const p = atStart();
        p.send(showMove);
        expect(p.send(moveAt(p.state, san)).state.phase).toBe(phase);
        const wrong = p.state;
        expect(reduceLesson(wrong, showMove).state).toBe(wrong);
        expect(p.send({ type: 'retry' }).state).toEqual(hidden);
        expect(p.send(showMove).state).toEqual(shown);
    });

    it('is hidden again on the next turn and after a reset', () => {
        const p = atStart();
        p.send(showMove);
        expect(p.send({ type: 'reset' }).state).toEqual(fresh);
        p.send(showMove);
        p.send(moveAt(p.state, 'e4'));
        expect(p.send({ type: 'next' }).state).toEqual({
            phase: 'turn',
            expected: 'Nf3',
            text: '',
            hint: 'none',
        });
        expect(p.send(showMove).state).toMatchObject({ hint: 'none', moveShown: true });
    });
});

describe('timers', () => {
    const lesson = lessonOf('1. e4 e5 2. Nf3 Nc6 *', WHITE);

    it('ignores a timeout whose token is not the current one', () => {
        const p = drive(lesson);
        p.send({ type: 'start' });
        p.send(moveAt(p.state, 'e4'));
        const waiting = p.state;
        for (const token of [0, 2, 99]) {
            const result = reduceLesson(waiting, { type: 'timeout', token });
            expect(result.state).toBe(waiting);
            expect(result.effects).toEqual([]);
        }
        expect(p.send({ type: 'timeout', token: 1 }).effects).toEqual([
            { type: 'play', san: 'e5' },
        ]);
    });

    it('advances on Next during an automatic wait and ignores the later timeout', () => {
        const p = drive(lesson);
        p.send({ type: 'start' });
        expect(p.send(moveAt(p.state, 'e4')).effects).toEqual([
            { type: 'timer', ms: 300, token: 1 },
        ]);
        expect(p.send({ type: 'next' })).toEqual({
            state: { phase: 'turn', expected: 'Nf3', text: '', hint: 'none' },
            effects: [{ type: 'play', san: 'e5' }],
        });
        const turn = p.state;
        const late = reduceLesson(turn, { type: 'timeout', token: 1 });
        expect(late.state).toBe(turn);
        expect(late.effects).toEqual([]);
    });

    it('skips the pause before the first opponent move on Next', () => {
        const p = drive(lessonOf('1. e4 e5 *', BLACK));
        p.send({ type: 'start' });
        expect(p.send({ type: 'next' }).effects).toEqual([{ type: 'play', san: 'e4' }]);
        const turn = p.state;
        expect(reduceLesson(turn, { type: 'timeout', token: 1 }).state).toBe(turn);
    });

    it('takes back a wrong move on Retry before the timer fires', () => {
        const p = drive(lesson);
        p.send({ type: 'start' });
        expect(p.send(moveAt(p.state, 'd4')).effects).toEqual([
            { type: 'timer', ms: 600, token: 1 },
        ]);
        expect(p.send({ type: 'retry' }).effects).toEqual([{ type: 'takeBack' }]);
        const turn = p.state;
        expect(reduceLesson(turn, { type: 'timeout', token: 1 }).state).toBe(turn);
    });

    it('ignores timers set before a reset', () => {
        const p = drive(lessonOf('1. e4 e5 *', BLACK));
        expect(p.send({ type: 'start' }).effects).toEqual([{ type: 'timer', ms: 300, token: 1 }]);
        expect(p.send({ type: 'reset' }).effects).toEqual([{ type: 'timer', ms: 300, token: 2 }]);
        const waiting = p.state;
        expect(reduceLesson(waiting, { type: 'timeout', token: 1 }).state).toBe(waiting);
    });
});

describe('Events outside their expected phases', () => {
    const lesson = lessonOf('1. e4 e5 2. Nf3 Nc6 *', WHITE, {
        texts: { 0: { comment: 'Good' } },
    });

    function expectIgnored(state: LessonState, event: LessonEvent) {
        const result = reduceLesson(state, event);
        expect(result.state).toBe(state);
        expect(result.effects).toEqual([]);
    }

    it("ignores moves during the opponent's turn", () => {
        const p = drive(lesson);
        p.send({ type: 'start' });
        const e4 = moveAt(p.state, 'e4');
        p.send(e4);
        expectIgnored(p.state, play(lesson, 'Nc6', lesson.after(null)?.expected));
        expectIgnored(p.state, e4);
        const black = drive(lessonOf('1. e4 e5 *', BLACK));
        black.send({ type: 'start' });
        expectIgnored(black.state, play(lesson, 'e4'));
    });

    it("ignores Next during the student's turn", () => {
        const p = drive(lesson);
        p.send({ type: 'start' });
        expectIgnored(p.state, { type: 'next' });
    });

    it('ignores Retry when there is no wrong move to undo', () => {
        const p = drive(lesson);
        expectIgnored(p.state, { type: 'retry' });
        p.send({ type: 'start' });
        expectIgnored(p.state, { type: 'retry' });
        p.send(moveAt(p.state, 'e4'));
        expectIgnored(p.state, { type: 'retry' });
    });

    it('ignores Start while a lesson is in progress', () => {
        const p = drive(lesson);
        p.send({ type: 'start' });
        expectIgnored(p.state, { type: 'start' });
        p.send(moveAt(p.state, 'e4'));
        expectIgnored(p.state, { type: 'start' });
    });

    it('ignores hint requests, move reveals and moves before the lesson starts', () => {
        const p = drive(lesson);
        expectIgnored(p.state, showHint);
        expectIgnored(p.state, { type: 'showMove' });
        expectIgnored(p.state, play(lesson, 'e4'));
        expectIgnored(p.state, { type: 'next' });
        expectIgnored(p.state, { type: 'timeout', token: 0 });
    });

    it('ignores everything but reset after completion and reports completion once', () => {
        const p = drive(lessonOf('1. e4 e5 *', WHITE));
        p.send({ type: 'start' });
        p.send(moveAt(p.state, 'e4'));
        expect(p.send({ type: 'timeout', token: 1 }).effects).toEqual([
            { type: 'play', san: 'e5' },
            { type: 'complete' },
        ]);
        const done = p.state;
        const events: LessonEvent[] = [
            { type: 'start' },
            { type: 'next' },
            { type: 'retry' },
            showHint,
            { type: 'showMove' },
            { type: 'timeout', token: 1 },
            { type: 'timeout', token: 2 },
            play(lesson, 'e4'),
        ];
        for (const event of events) {
            expectIgnored(done, event);
        }
    });

    it('reports completion once when the student plays the last move', () => {
        const p = drive(lessonOf('1. e4 *', WHITE, { texts: { 0: { comment: 'Done' } } }));
        p.send({ type: 'start' });
        expect(p.send(moveAt(p.state, 'e4')).effects).toEqual([{ type: 'complete' }]);
        expectIgnored(p.state, { type: 'next' });
    });
});

describe('a lesson without moves', () => {
    it('shows the intro and ends without reporting completion', () => {
        const p = drive(lessonOf('*', WHITE, { intro: 'Nothing to play' }));
        expect(p.send({ type: 'start' })).toEqual({
            state: { phase: 'complete', text: 'Nothing to play' },
            effects: [],
        });
    });
});

describe('reset', () => {
    const lesson = lessonOf('1. e4 (1. d4 { No }) e5 2. Nf3 Nc6 *', WHITE, {
        intro: 'Again',
        texts: { 0: { comment: 'Yes' } },
    });

    function reach(events: ((state: LessonState) => LessonEvent)[]) {
        const p = drive(lesson);
        for (const event of events) {
            p.send(event(p.state));
        }
        return p;
    }

    const start = () => ({ type: 'start' }) as const;
    const next = () => ({ type: 'next' }) as const;
    const tick = (s: LessonState): LessonEvent => ({
        type: 'timeout',
        token: s.phase === 'waiting' && s.timer !== null ? s.timer : -1,
    });

    it('is ignored before the start', () => {
        const p = drive(lesson);
        const intro = p.state;
        expect(p.send({ type: 'reset' }).effects).toEqual([]);
        expect(p.state).toBe(intro);
    });

    it.each([
        ['turn', [start]],
        ['wrong', [start, (s: LessonState) => moveAt(s, 'd4')]],
        ['takingBack', [start, (s: LessonState) => moveAt(s, 'c4')]],
        ['waiting for next', [start, (s: LessonState) => moveAt(s, 'e4')]],
        [
            'waiting for a timer',
            [start, (s: LessonState) => moveAt(s, 'e4'), next, (s) => moveAt(s, 'Nf3')],
        ],
        [
            'complete',
            [start, (s: LessonState) => moveAt(s, 'e4'), next, (s) => moveAt(s, 'Nf3'), tick],
        ],
    ] as [string, ((state: LessonState) => LessonEvent)[]][])(
        'returns to the intro from %s',
        (_, events) => {
            const p = reach(events);
            expect(p.send({ type: 'reset' })).toEqual({
                state: { phase: 'intro', text: 'Again' },
                effects: [],
            });
            expect(p.send({ type: 'start' }).state).toEqual({
                phase: 'turn',
                expected: 'e4',
                text: 'Again',
                hint: 'none',
            });
        },
    );
});

describe('guided moves', () => {
    const RUY = '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 *';

    it('shows moves 1 to 4, asks for moves 5 and 6, and shows move 7', () => {
        const lesson = lessonOf(RUY, WHITE, {
            intro: 'The Ruy Lopez',
            defaultStep: 'guided',
            texts: {
                0: { comment: 'Takes the center.' },
                1: { comment: 'Black answers in kind.' },
                7: { comment: 'Black hits e4. What now?' },
                8: { comment: 'Safety first.', hint: 'King safety', step: 'question' },
                10: { step: 'question' },
                12: { comment: 'The bishop steps back.' },
            },
        });
        const game = drive(lesson);
        expect(game.send({ type: 'start' })).toEqual({
            state: { phase: 'guided', expected: 'e4', text: '' },
            effects: [],
        });
        // The comment waits for its move, and the reply waits for Continue.
        expect(game.send({ type: 'next' })).toEqual({
            state: { phase: 'waiting', text: 'Takes the center.', timer: null },
            effects: [{ type: 'play', san: 'e4' }],
        });
        expect(game.send({ type: 'next' })).toEqual({
            state: { phase: 'guided', expected: 'Nf3', text: 'Black answers in kind.' },
            effects: [{ type: 'play', san: 'e5' }],
        });
        // Without a comment, the reply follows without another press.
        expect(game.send(play(lesson, 'Nf3', lesson.after(null)?.expected.next))).toEqual({
            state: { phase: 'waiting', text: '', timer: 1 },
            effects: [{ type: 'timer', ms: 300, token: 1 }],
        });
        game.send({ type: 'timeout', token: 1 });
        for (const token of [2, 3]) {
            expect(game.state.phase).toBe('guided');
            game.send({ type: 'next' });
            game.send({ type: 'timeout', token });
        }

        expect(view(game.state)).toEqual({
            phase: 'turn',
            expected: 'O-O',
            text: 'Black hits e4. What now?',
            hint: 'auto',
        });
        expect(game.send({ type: 'next' }).effects).toEqual([]);
        expect(game.send(moveAt(game.state, 'd3')).state).toMatchObject({ phase: 'takingBack' });
        game.send({ type: 'retry' });
        expect(game.send(moveAt(game.state, 'O-O')).state).toEqual({
            phase: 'waiting',
            text: 'Safety first.',
            timer: null,
        });
        game.send({ type: 'next' });
        expect(view(game.state)).toMatchObject({ phase: 'turn', expected: 'Re1', hint: 'none' });
        game.send(moveAt(game.state, 'Re1'));
        game.send({ type: 'next' });

        expect(view(game.state)).toEqual({ phase: 'guided', expected: 'Bb3', text: '' });
        expect(game.send({ type: 'next' }).state).toMatchObject({ text: 'The bishop steps back.' });
        expect(game.send({ type: 'next' })).toEqual({
            state: { phase: 'complete', text: '' },
            effects: [{ type: 'play', san: 'd6' }, { type: 'complete' }],
        });
    });

    it('guides Black from a FEN and completes on the last move', () => {
        const lesson = lessonOf('1... Kf8 2. Rd8+ Ke7 *', BLACK, {
            fen: FEN_BLACK,
            defaultStep: 'guided',
            texts: { 2: { comment: 'The king attacks the rook.' } },
        });
        const game = drive(lesson);
        expect(game.send({ type: 'start' }).state).toMatchObject({
            phase: 'guided',
            expected: 'Kf8',
        });
        game.send({ type: 'next' });
        expect(game.send({ type: 'next' }).state).toMatchObject({
            phase: 'guided',
            expected: 'Ke7',
        });
        expect(game.send({ type: 'next' })).toEqual({
            state: { phase: 'complete', text: 'The king attacks the rook.' },
            effects: [{ type: 'play', san: 'Ke7' }, { type: 'complete' }],
        });
    });

    it('waits for the opponent before a guided first move as Black', () => {
        const game = drive(lessonOf(RUY, BLACK, { defaultStep: 'guided' }));
        expect(game.send({ type: 'start' }).state).toMatchObject({ phase: 'waiting', timer: 1 });
        expect(game.send({ type: 'timeout', token: 1 })).toEqual({
            state: { phase: 'guided', expected: 'e5', text: '' },
            effects: [{ type: 'play', san: 'e4' }],
        });
    });

    it('ignores other moves and every question control', () => {
        const lesson = lessonOf('1. e4 {Yes} (1. d4 {[%dojoAccept 1] Also fine}) e5 *', WHITE, {
            texts: { 0: { step: 'guided', hint: 'Center', wrong: 'No' } },
        });
        const game = drive(lesson);
        game.send({ type: 'start' });
        const before = game.state;
        const others: LessonEvent[] = [
            play(lesson, 'd4'),
            play(lesson, 'a3'),
            showHint,
            { type: 'showMove' },
            { type: 'retry' },
            { type: 'timeout', token: 0 },
        ];
        for (const event of others) {
            expect(game.send(event).effects).toEqual([]);
            expect(game.state).toBe(before);
        }
    });

    it('accepts only the promotion it shows', () => {
        const lesson = lessonOf('1. a8=Q Kg6 *', WHITE, {
            fen: FEN_PROMOTION,
            defaultStep: 'guided',
        });
        const game = drive(lesson);
        game.send({ type: 'start' });
        const before = game.state;
        game.send(play(lesson, 'a8=N'));
        expect(game.state).toBe(before);
        expect(game.send(play(lesson, 'a8=Q')).state).toMatchObject({ phase: 'waiting' });
    });

    it('clicks through both sides of the earlier moves before the lesson starts', () => {
        const lesson = lessonOf(RUY, WHITE, {
            intro: 'Game intro',
            start: 2,
            texts: {
                0: { comment: 'Takes the center.', step: 'guided' },
                2: { comment: 'Now you.' },
            },
        });
        const game = drive(lesson);
        const opening = { phase: 'intro', text: 'Game intro' };
        expect(view(game.state)).toEqual(opening);
        const first = { phase: 'leadIn', played: 1, text: 'Takes the center.' };
        expect(game.send({ type: 'start' })).toEqual({
            state: first,
            effects: [{ type: 'play', san: 'e4' }],
        });
        game.send({ type: 'move', move: { from: 'e7', to: 'e5' } });
        expect(view(game.state)).toEqual(first);
        expect(game.send({ type: 'next' })).toEqual({
            state: { phase: 'leadIn', played: 2, text: '' },
            effects: [{ type: 'play', san: 'e5' }],
        });
        expect(game.send({ type: 'next' })).toEqual({
            state: { phase: 'waiting', text: 'Now you.', timer: null },
            effects: [{ type: 'play', san: 'Nf3' }],
        });
        expect(game.send({ type: 'next' })).toEqual({
            state: { phase: 'turn', expected: 'Bb5', text: '', hint: 'none' },
            effects: [{ type: 'play', san: 'Nc6' }],
        });
        expect(game.send({ type: 'reset' }).state).toEqual(opening);
    });

    it('waits at the first position before the earlier moves of a game without an intro', () => {
        const game = drive(lessonOf(RUY, WHITE, { start: 1 }));
        const opening = { phase: 'leadIn', played: 0, text: '' };
        expect(game.send({ type: 'start' })).toEqual({ state: opening, effects: [] });
        expect(game.send({ type: 'next' }).effects).toEqual([{ type: 'play', san: 'e4' }]);
        expect(game.send({ type: 'reset' }).state).toEqual(opening);
    });

    it('starts and restarts at the chosen position when the author skips the earlier moves', () => {
        const lesson = lessonOf(RUY, WHITE, {
            intro: 'Game intro',
            defaultStep: 'guided',
            start: 3,
            skipEarlier: true,
            texts: { 3: { comment: 'The lesson begins here.' } },
        });
        const game = drive(lesson);
        const first = {
            phase: 'guided',
            expected: 'Bb5',
            text: 'The lesson begins here.',
        };
        expect(game.send({ type: 'start' })).toEqual({ state: first, effects: [] });
        game.send({ type: 'next' });
        expect(game.send({ type: 'reset' })).toEqual({ state: first, effects: [] });
    });

    it('lets the opponent move first from the chosen position', () => {
        const game = drive(
            lessonOf(RUY, WHITE, {
                start: 4,
                skipEarlier: true,
                texts: { 4: { comment: 'Pin?' } },
            }),
        );
        expect(game.send({ type: 'start' }).state).toEqual({
            phase: 'waiting',
            text: 'Pin?',
            timer: null,
        });
        expect(game.send({ type: 'next' })).toEqual({
            state: { phase: 'turn', expected: 'Ba4', text: '', hint: 'none' },
            effects: [{ type: 'play', san: 'a6' }],
        });
    });
});

describe('Random lessons and events', () => {
    const POOL: { fen?: string; pgn: string }[] = [
        { pgn: '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 *' },
        { pgn: '1. d4 d5 2. c4 e6 3. Nc3 *' },
        { pgn: '1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 *' },
        { fen: FEN_BLACK, pgn: '1... Kf8 2. Rd8+ Ke7 *' },
        { fen: FEN_PROMOTION, pgn: '1. a8=Q Kg6 2. Qb8 *' },
        { pgn: '1. f3 e5 2. g4 Qh4# *' },
    ];
    const PLANS: ItemPlan[] = [
        WHITE,
        BLACK,
        { mode: 'memorize', side: 'white' },
        { mode: 'memorize', side: 'black' },
    ];

    const stress = process.env.READER_STRESS === '1';

    function random(seed: number) {
        let a = seed >>> 0;
        return () => {
            a = (a + 0x6d2b79f5) >>> 0;
            let t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function randomLesson(rand: () => number): Lesson {
        const base = POOL[Math.floor(rand() * POOL.length)];
        const chess = new Chess({ pgn: withFen(base.pgn, base.fen) });
        const history = chess.history();
        history.forEach((move, ply) => {
            const texts: Partial<MoveTexts> = {};
            if (rand() < 0.4) texts.comment = `comment ${ply}`;
            if (rand() < 0.3) texts.hint = `hint ${ply}`;
            if (rand() < 0.3) texts.wrong = `wrong ${ply}`;
            if (rand() < 0.3) texts.step = 'guided';
            writeMoveTexts(chess, move, texts);
            if (rand() < 0.4) {
                chess.seek(move.previous);
                const others = chess
                    .moves({ disableNullMoves: true })
                    .filter((m) => m.san !== move.san);
                const count = 1 + Math.floor(rand() * 2);
                for (const other of others.slice(0, count)) {
                    chess.seek(move.previous);
                    const alt = chess.move(other.san);
                    if (alt && rand() < 0.6) {
                        writeMoveTexts(chess, alt, { comment: `answered ${ply} ${other.san}` });
                    }
                    if (alt && rand() < 0.5) {
                        writeMoveTexts(chess, alt, { accepted: true });
                    }
                }
            }
        });
        if (rand() < 0.5) writeIntro(chess, 'intro');
        return readLesson(new Chess({ pgn: chess.renderPgn() }), PLANS[Math.floor(rand() * 4)]);
    }

    function mainline(lesson: Lesson) {
        const steps = [];
        for (let step = lesson.after(null); step; step = lesson.after(step.expected)) {
            steps.push(step);
        }
        return steps;
    }

    /** Apply board effects and check each automatic move against the main line. */
    function board(lesson: Lesson) {
        const line = mainline(lesson);
        const chess = new Chess({ fen: line[0].expected.before });
        const onLine = () => {
            const path: Move[] = [];
            for (let m = chess.currentMove(); m; m = m.previous) path.unshift(m);
            return path.every((m, i) => m.san === line[i]?.expected.san) ? path.length : -1;
        };
        return {
            legalMoves: () => chess.moves({ disableNullMoves: true }),
            studentMoves(move: { from: string; to: string; promotion?: string }) {
                expect(chess.move(move as never)).not.toBeNull();
            },
            apply(effect: LessonEffect) {
                switch (effect.type) {
                    case 'play': {
                        // The main move takes the place of an accepted alternative.
                        const replaces = onLine() < 0;
                        if (replaces) chess.seek(chess.currentMove()?.previous ?? null);
                        const ply = onLine();
                        expect(ply).toBeGreaterThanOrEqual(0);
                        expect(effect.move).toBe(line[ply].expected);
                        const forStudent = replaces || line[ply].guided;
                        expect(line[ply].by).toBe(forStudent ? 'student' : 'opponent');
                        chess.move(effect.move.san);
                        return;
                    }
                    case 'takeBack':
                        expect(onLine()).toBe(-1);
                        chess.seek(chess.currentMove()?.previous ?? null);
                        return;
                    case 'complete':
                        expect(onLine()).toBe(line.length);
                        return;
                    case 'timer':
                        return;
                    default:
                        unreachable(effect);
                }
            },
        };
    }

    it('plays only mainline replies and reports completion at most once per run', () => {
        const rand = random(20261127);
        const seen = new Set<string>();
        const runs = stress ? 120 : 30;
        for (let run = 0; run < runs; run++) {
            const lesson = randomLesson(rand);
            let b = board(lesson);
            let state = initialLessonState(lesson);
            let tokens: number[] = [];
            let completions = 0;
            for (let i = 0; i < 80; i++) {
                const roll = rand();
                let event: LessonEvent;
                if (roll < (state.phase === 'intro' ? 0.6 : 0.05)) event = { type: 'start' };
                else if (roll < 0.07) event = { type: 'reset' };
                else if (roll < 0.09) event = showHint;
                else if (roll < 0.1) event = hideHint;
                else if (roll < 0.12) event = followSetting;
                else if (roll < 0.17) event = { type: 'showMove' };
                else if (roll < 0.27) event = { type: 'next' };
                else if (roll < 0.35) event = { type: 'retry' };
                else if (roll < 0.5) {
                    const token = rand() < 0.7 ? tokens[tokens.length - 1] : tokens[0];
                    event = { type: 'timeout', token: token ?? 0 };
                } else if (roll < 0.6 && state.phase === 'turn' && state.step.answered.length) {
                    event = { type: 'move', move: state.step.answered[0].move };
                } else if (roll < 0.75 && (state.phase === 'turn' || state.phase === 'guided')) {
                    event = { type: 'move', move: state.step.expected };
                } else {
                    const moves = b.legalMoves();
                    const m = moves[Math.floor(rand() * moves.length)];
                    event = m
                        ? { type: 'move', move: { from: m.from, to: m.to, promotion: m.promotion } }
                        : { type: 'next' };
                }
                const before = state;
                const result = reduceLesson(state, event);
                state = result.state;
                if (event.type === 'move' && state !== before) {
                    b.studentMoves(event.move);
                }
                if (event.type === 'reset' && state !== before) {
                    completions = 0;
                    tokens = [];
                    // The UI rebuilds the board for a new run.
                    b = board(lesson);
                }
                seen.add(state.phase);
                if (state.phase === 'waiting' && state.resume) seen.add('accepted');
                for (const effect of result.effects) {
                    seen.add(effect.type);
                    b.apply(effect);
                    if (effect.type === 'timer') tokens.push(effect.token);
                    if (effect.type === 'complete') completions++;
                }
                expect(completions).toBeLessThanOrEqual(1);
                if (state.phase === 'turn' && state.moveShown) {
                    expect(['none', 'hidden']).toContain(state.hint);
                }
            }
        }
        expect([...seen].sort()).toEqual([
            'accepted',
            'complete',
            'guided',
            'intro',
            'play',
            'takeBack',
            'takingBack',
            'timer',
            'turn',
            'waiting',
            'wrong',
        ]);
    }, 20_000);

    it('completes a perfect run in at most three events per move', () => {
        const rand = random(7);
        const runs = stress ? 300 : 60;
        for (let run = 0; run < runs; run++) {
            const lesson = randomLesson(rand);
            const line = mainline(lesson);
            let { state, effects } = reduceLesson(initialLessonState(lesson), { type: 'start' });
            let events = 1;
            let completions = effects.filter((e) => e.type === 'complete').length;
            const played = effects.flatMap((e) => (e.type === 'play' ? [e.move] : []));
            while (state.phase !== 'complete') {
                let event: LessonEvent;
                if (state.phase === 'turn') {
                    event = { type: 'move', move: state.step.expected };
                    played.push(state.step.expected);
                } else if (state.phase === 'guided') {
                    if (rand() < 0.5) {
                        event = { type: 'move', move: state.step.expected };
                        played.push(state.step.expected);
                    } else {
                        event = { type: 'next' };
                    }
                } else if (state.phase === 'waiting') {
                    // Only the comment on the position on the board may hold up the lesson.
                    expect(state.after).toBe(played.at(-1) ?? null);
                    expect(state.text).toBe(state.after?.commentAfter ?? '');
                    expect(state.timer === null).toBe(state.text !== '');
                    event =
                        state.timer !== null && rand() < 0.5
                            ? { type: 'timeout', token: state.timer }
                            : { type: 'next' };
                } else {
                    throw new Error(`a perfect student reached ${state.phase}`);
                }
                ({ state, effects } = reduceLesson(state, event));
                events++;
                completions += effects.filter((e) => e.type === 'complete').length;
                for (const effect of effects) {
                    if (effect.type === 'play') played.push(effect.move);
                }
                expect(events).toBeLessThanOrEqual(3 * line.length);
            }
            expect(completions).toBe(1);
            expect(played.map((move) => move.san)).toEqual(line.map((step) => step.expected.san));
        }
    });
});
