import type { LessonReport } from '@/api/lessonStatsApi';
import { Chess } from '@jackstenglein/chess';
import { describe, expect, it } from 'vitest';
import type { CanonicalItem, OwnItem } from './book';
import {
    initialLessonState,
    ItemId,
    LessonEvent,
    LessonState,
    MoveInput,
    readLesson,
    reduceLesson,
    Side,
} from './courseEditor';
import { createLessonStats, lessonStatsSource, LessonStatsState } from './lessonStats';

const ITEM = 'm1/0';

function moveOf(uci: string): MoveInput {
    const [from, to] = [uci.slice(0, 2), uci.slice(2, 4)] as [MoveInput['from'], MoveInput['to']];
    return { from, to, promotion: uci.slice(4) || undefined };
}

/** Use the same reducer as LessonBoard. */
function play(
    pgn: string,
    { side = 'white', alwaysShowHints = true }: { side?: Side; alwaysShowHints?: boolean } = {},
) {
    const lesson = readLesson(new Chess({ pgn }), { mode: 'lesson', side });
    const sent: { report: LessonReport }[] = [];
    let saved: LessonStatsState = { asked: [] };
    const settings = { alwaysShowHints };
    let state: LessonState = initialLessonState(lesson);
    function send(event: LessonEvent) {
        const result = reduceLesson(state, event);
        const observe = createLessonStats(ITEM, saved, (report) => sent.push({ report }));
        observe(state, event, result, settings.alwaysShowHints);
        state = result.state;
    }
    send({ type: 'start' });
    return {
        sent,
        settings,
        send,
        move: (uci: string) => send({ type: 'move', move: moveOf(uci) }),
        wait() {
            if ('timer' in state && state.timer !== null) {
                send({ type: 'timeout', token: state.timer });
            }
        },
        /** Continue from the saved state, as after a reload. */
        reload() {
            saved = JSON.parse(JSON.stringify(saved)) as LessonStatsState;
        },
        /** Omit random report IDs so tests can compare the remaining fields. */
        reports: () =>
            sent.map(({ report: { turn, completed } }) => ({
                ...(turn && { turn }),
                ...(completed && { completed }),
            })),
    };
}

const right = (move: string) => ({ move, kind: 'right' as const });

describe('questions', () => {
    it('reports the first try and retries together, then completion with the last answer', () => {
        const p = play('1. e4 {Central.} (1. d4 {Try the other pawn.}) e5 2. Nf3 *');
        p.move('d2d4');
        p.send({ type: 'retry' });
        p.move('c2c4');
        p.wait();
        expect(p.sent).toEqual([]);
        p.move('e2e4');
        p.send({ type: 'next' });
        p.move('g1f3');
        expect(p.reports()).toEqual([
            { turn: { path: '', wrong: ['d2d4', 'c2c4'], answer: right('e2e4') } },
            { turn: { path: 'e2e4 e7e5', wrong: [], answer: right('g1f3') }, completed: true },
        ]);
        expect(new Set(p.sent.map(({ report }) => report.id)).size).toBe(2);
        expect(p.sent.every(({ report }) => report.item === ITEM)).toBe(true);
    });

    it('reports completion on its own when the opponent plays the last move', () => {
        const p = play('1. e4 e5 *');
        p.move('e2e4');
        expect(p.reports()).toEqual([{ turn: { path: '', wrong: [], answer: right('e2e4') } }]);
        p.wait();
        expect(p.reports().slice(1)).toEqual([{ completed: true }]);
    });

    it('starts after the opponent when the reader plays Black', () => {
        const p = play('1. e4 e5 *', { side: 'black' });
        p.wait();
        p.move('e7e5');
        expect(p.reports()).toEqual([
            { turn: { path: 'e2e4', wrong: [], answer: right('e7e5') }, completed: true },
        ]);
    });

    it('distinguishes promotions', () => {
        const p = play('[SetUp "1"]\n[FEN "8/P6k/8/8/8/8/8/K7 w - - 0 1"]\n\n1. a8=Q *');
        p.move('a7a8r');
        p.wait();
        p.move('a7a8q');
        expect(p.reports()).toEqual([
            { turn: { path: '', wrong: ['a7a8r'], answer: right('a7a8q') }, completed: true },
        ]);
    });

    it('excludes events that leave the lesson state unchanged', () => {
        const p = play('1. e4 {Central.} (1. d4 {No.}) e5 2. Nf3 *');
        p.send({ type: 'next' });
        p.send({ type: 'start' });
        p.send({ type: 'hint', choice: 'shown' });
        p.move('d2d4');
        p.move('c2c4');
        p.send({ type: 'showMove' });
        p.send({ type: 'timeout', token: 99 });
        p.send({ type: 'retry' });
        p.move('e2e4');
        p.move('d2d4');
        expect(p.reports()).toEqual([
            { turn: { path: '', wrong: ['d2d4'], answer: right('e2e4') } },
        ]);
    });

    it('counts a repeated wrong move once and limits the list', () => {
        const p = play('1. e4 *');
        const files = ['a', 'b', 'c', 'd', 'f', 'g', 'h'];
        const wrong = [...files.map((f) => `${f}2${f}3`), ...files.map((f) => `${f}2${f}4`)];
        for (const move of [wrong[0], ...wrong]) {
            p.move(move);
            p.wait();
        }
        p.move('e2e4');
        expect(p.sent[0].report.turn).toEqual({
            path: '',
            wrong: wrong.slice(0, 10),
            answer: right('e2e4'),
        });
    });

    it('reports nothing for a chapter without moves', () => {
        const p = play('{Welcome} *');
        expect(p.sent).toEqual([]);
    });
});

describe('an accepted alternative', () => {
    const next: LessonEvent = { type: 'next' };
    const accepted = (move: string) => ({ move, kind: 'accepted' as const });

    it('records the alternative once and uses the main line for the next question', () => {
        const p = play(
            '1. e4 {Central.} (1. d4 {[%dojoAccept 1] Also good.} 1... d5 2. c4) 1... e5 2. Nf3 *',
        );
        p.move('c2c4');
        p.wait();
        p.move('d2d4');
        const first = { turn: { path: '', wrong: ['c2c4'], answer: accepted('d2d4') } };
        expect(p.reports()).toEqual([first]);
        // The student no longer has to find the expected move.
        p.move('e2e4');
        p.send(next);
        p.send(next);
        expect(p.reports()).toEqual([first]);
        p.move('g1f3');
        expect(p.reports()).toEqual([
            first,
            { turn: { path: 'e2e4 e7e5', wrong: [], answer: right('g1f3') }, completed: true },
        ]);
    });

    it('reports completion only after Next when the main line ends with the expected move', () => {
        const p = play('1. e4 (1. d4 {[%dojoAccept 1]} 1... d5) *');
        const answer = { turn: { path: '', wrong: [], answer: accepted('d2d4') } };
        p.move('d2d4');
        expect(p.reports()).toEqual([answer]);
        p.send(next);
        expect(p.reports()).toEqual([answer, { completed: true }]);
        p.send({ type: 'reset' });
        p.move('d2d4');
        p.send(next);
        expect(p.sent).toHaveLength(2);
    });

    it('leaves the lesson incomplete if the reader never continues', () => {
        const p = play('1. e4 (1. d4 {[%dojoAccept 1]}) *');
        p.move('d2d4');
        expect(p.reports()).toEqual([{ turn: { path: '', wrong: [], answer: accepted('d2d4') } }]);
    });
});

describe('help', () => {
    const pgn = '1. e4 {[%dojoHint Advance] Central.} e5 2. Nf3 {[%dojoHint Knight]} *';

    it.each([
        { alwaysShowHints: true, asks: false, hint: 'auto' },
        { alwaysShowHints: true, asks: true, hint: 'auto' },
        { alwaysShowHints: false, asks: true, hint: 'user' },
        { alwaysShowHints: false, asks: false, hint: undefined },
    ])('records how the hint first appeared: %o', ({ alwaysShowHints, asks, hint }) => {
        const p = play(pgn, { alwaysShowHints });
        if (asks) {
            p.send({ type: 'hint', choice: 'hidden' });
            p.send({ type: 'hint', choice: 'shown' });
        }
        p.move('e2e4');
        expect(p.sent[0].report.turn?.hint).toBe(hint);
    });

    it('uses the setting that applied while the turn was on screen', () => {
        // The stored setting loads just after the first turn starts.
        const p = play(pgn);
        p.settings.alwaysShowHints = false;
        p.move('e2e4');
        p.send({ type: 'next' });
        // Switching hints on again reveals this one without a new player state.
        p.settings.alwaysShowHints = true;
        p.move('g1f3');
        expect(p.sent.map(({ report }) => report.turn?.hint)).toEqual([undefined, 'auto']);
    });

    it('records help once per question and keeps it through a retry', () => {
        const p = play(pgn, { alwaysShowHints: false });
        for (let i = 0; i < 4; i++) p.send({ type: 'showMove' });
        p.send({ type: 'hint', choice: 'shown' });
        p.move('d2d4');
        p.wait();
        p.move('e2e4');
        p.send({ type: 'next' });
        p.move('g1f3');
        expect(p.reports()).toEqual([
            {
                turn: {
                    path: '',
                    wrong: ['d2d4'],
                    answer: right('e2e4'),
                    hint: 'user',
                    solutionShown: true,
                },
            },
            { turn: { path: 'e2e4 e7e5', wrong: [], answer: right('g1f3') }, completed: true },
        ]);
    });
});

describe('a restored attempt', () => {
    const pgn = '1. e4 {Central.} e5 2. Nf3 *';

    it('keeps wrong moves with the answer and repeats no report', () => {
        const p = play(pgn);
        p.move('d2d4');
        p.reload();
        expect(p.sent).toEqual([]);
        p.wait();
        p.move('e2e4');
        p.reload();
        p.send({ type: 'next' });
        p.move('g1f3');
        p.reload();
        p.send({ type: 'reset' });
        p.move('e2e4');
        p.send({ type: 'next' });
        p.move('g1f3');
        expect(p.reports()).toEqual([
            { turn: { path: '', wrong: ['d2d4'], answer: right('e2e4') } },
            { turn: { path: 'e2e4 e7e5', wrong: [], answer: right('g1f3') }, completed: true },
        ]);
    });

    it('ends the question on reset and reports each question and completion only once', () => {
        const p = play(pgn);
        p.move('e2e4');
        p.send({ type: 'next' });
        p.move('h2h3');
        p.send({ type: 'reset' });
        for (let run = 0; run < 2; run++) {
            p.move('e2e4');
            p.send({ type: 'next' });
            p.move('g1f3');
            p.send({ type: 'reset' });
        }
        expect(p.reports()).toEqual([
            { turn: { path: '', wrong: [], answer: right('e2e4') } },
            { turn: { path: 'e2e4 e7e5', wrong: ['h2h3'] } },
            { completed: true },
        ]);
    });
});

describe('guided moves', () => {
    const pgn =
        '[StudyDefaultStep "guided"]\n\n1. e4 e5 2. Nf3 {[%dojoStep question]} Nc6 3. Bb5 *';

    it('reports only the questions and the completion', () => {
        const p = play(pgn);
        p.move('d2d4');
        p.send({ type: 'next' });
        p.wait();
        p.move('h2h3');
        p.wait();
        p.move('g1f3');
        p.wait();
        p.move('f1b5');
        expect(p.reports()).toEqual([
            { turn: { path: 'e2e4 e7e5', wrong: ['h2h3'], answer: right('g1f3') } },
            { completed: true },
        ]);
    });

    it('gives the full path from the game start when the lesson starts later', () => {
        const p = play('1. e4 e5 {[%dojoStart 1]} 2. Nf3 *');
        p.send({ type: 'next' });
        p.send({ type: 'next' });
        p.move('g1f3');
        expect(p.reports()).toEqual([
            { turn: { path: 'e2e4 e7e5', wrong: [], answer: right('g1f3') }, completed: true },
        ]);
    });
});

describe('lessonStatsSource', () => {
    const course = { type: 'STUDY', id: 'morphy', owner: 'staff' };
    const chapter: CanonicalItem = {
        kind: 'canonical',
        key: 'course:STUDY/morphy/m1/0',
        id: ITEM as ItemId,
        name: 'A private title',
        pgn: '1. e4 *',
        plan: { mode: 'lesson', side: 'white' },
        allowExport: false,
    };
    const own: OwnItem = {
        kind: 'own',
        key: 'game:1',
        name: 'My game',
        game: { cohort: '1500-1600', id: '1' },
    };

    it('names only the course and the item', () => {
        expect(lessonStatsSource(course, chapter, false)).toEqual({
            course: { type: 'STUDY', id: 'morphy' },
            item: ITEM,
        });
    });

    it('skips personal copies, own games and items without a course', () => {
        expect(lessonStatsSource(course, chapter, true)).toBeUndefined();
        expect(lessonStatsSource(course, own, false)).toBeUndefined();
        expect(lessonStatsSource(undefined, chapter, false)).toBeUndefined();
    });
});
