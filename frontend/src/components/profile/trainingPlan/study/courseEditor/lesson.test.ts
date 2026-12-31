import { Chess } from '@jackstenglein/chess';
import { describe, expect, it } from 'vitest';
import {
    ITEM_TAGS,
    escapeText,
    readItemFacts,
    readPgnImport,
    writeIntro,
    writeLessonStart,
    writeMoveTexts,
    writeTags,
} from './itemPgn';
import { readLesson } from './lesson';
import { ItemPlan } from './model';

const WHITE: ItemPlan = { mode: 'lesson', side: 'white' };
const BLACK: ItemPlan = { mode: 'lesson', side: 'black' };
const FEN_BLACK = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 b - - 0 1';

function game(pgn: string): Chess {
    return new Chess({ pgn });
}

function render(chess: Chess): string {
    return chess.renderPgn();
}

describe('start of the game', () => {
    it('returns the intro and first hint when the student moves first', () => {
        const chess = new Chess();
        chess.move('e4');
        chess.move('e5');
        writeIntro(chess, 'Welcome to the game');
        writeMoveTexts(chess, chess.history()[0], { hint: 'Take the centre' });
        const lesson = readLesson(game(render(chess)), WHITE);
        expect(lesson.intro).toBe('Welcome to the game');
        expect(lesson.after(null)?.texts.hint).toBe('Take the centre');
        expect(lesson.after(null)?.by).toBe('student');
    });

    it('starts from a FEN with Black to move', () => {
        const chess = new Chess({ fen: FEN_BLACK });
        chess.move('Kf8');
        writeIntro(chess, 'Black to play');
        writeMoveTexts(chess, chess.history()[0], { hint: 'Step aside' });
        const plan = { mode: 'lesson', side: 'black' } as const;
        const lesson = readLesson(game(render(chess)), plan);
        expect(lesson.intro).toBe('Black to play');
        expect(lesson.after(null)?.texts.hint).toBe('Step aside');
        expect(lesson.after(null)?.by).toBe('student');
    });

    it('gives the intro and no first step for an item without moves', () => {
        const chess = new Chess();
        writeIntro(chess, 'Nothing to play yet');
        const lesson = readLesson(game(render(chess)), WHITE);
        expect(lesson.intro).toBe('Nothing to play yet');
        expect(lesson.after(null)).toBeUndefined();
    });

    it('keeps the intro through three render and parse cycles', () => {
        const chess = new Chess();
        chess.move('e4');
        writeIntro(chess, 'Intro with ] and (parens) here');
        let pgn = render(chess);
        for (let i = 0; i < 3; i++) {
            pgn = render(game(pgn));
        }
        expect(readLesson(game(pgn), WHITE).intro).toBe('Intro with ] and (parens) here');
    });
});

describe('who plays', () => {
    const pgn = '1. e4 e5 2. Nf3 Nc6 *';

    it('alternates turns with the student as White', () => {
        const lesson = readLesson(game(pgn), WHITE);
        expect(walk(lesson).map((step) => step.by)).toEqual([
            'student',
            'opponent',
            'student',
            'opponent',
        ]);
    });

    it('alternates turns with the student as Black', () => {
        const lesson = readLesson(game(pgn), BLACK);
        expect(walk(lesson).map((step) => step.by)).toEqual([
            'opponent',
            'student',
            'opponent',
            'student',
        ]);
    });

    it('lets the student play first when the FEN specifies Black to move', () => {
        const chess = new Chess({ fen: FEN_BLACK });
        chess.move('Kf8');
        chess.move('Rd8+');
        const lesson = readLesson(game(render(chess)), BLACK);
        expect(walk(lesson).map((step) => step.by)).toEqual(['student', 'opponent']);
    });

    it('asks the student to play both sides in Memorize mode', () => {
        const lesson = readLesson(game(pgn), { mode: 'memorize', side: 'white' });
        expect(walk(lesson).map((step) => step.by)).toEqual(Array(4).fill('student'));
    });
});

function walk(lesson: ReturnType<typeof readLesson>) {
    const steps = [];
    for (let step = lesson.after(null); step; step = lesson.after(step.expected)) {
        steps.push(step);
    }
    return steps;
}

describe('guided moves', () => {
    const pgn = '1. e4 {[%cal Ge2e4]} e5 2. Nf3 {[%dojoStep question]} Nc6 3. Bb5 a6 *';
    const guided = (source: string, plan: ItemPlan) =>
        walk(readLesson(game(source), plan)).flatMap((step) =>
            step.guided ? [step.expected.san] : [],
        );
    const withDefault = `[StudyDefaultStep "guided"]\n\n${pgn}`;

    it('lets individual moves override the chapter default', () => {
        expect(guided(withDefault, WHITE)).toEqual(['e4', 'Bb5']);
        expect(guided(withDefault, BLACK)).toEqual(['e5', 'Nc6', 'a6']);
        expect(guided(pgn.replace('question', 'guided'), WHITE)).toEqual(['Nf3']);
    });

    it('treats older lessons as questions even when a move has arrows', () => {
        expect(guided(pgn, WHITE)).toEqual([]);
        expect(guided(pgn, BLACK)).toEqual([]);
    });

    it('applies only in Lesson mode', () => {
        expect(guided(withDefault, { mode: 'memorize', side: 'white' })).toEqual([]);
        expect(guided(withDefault, { mode: 'solve', side: 'white' })).toEqual([]);
    });
});

describe('a lesson that starts mid-game', () => {
    function startAt(ply: number, plan = WHITE, skipEarlier = false) {
        const chess = game('{Game intro} 1. e4 e5 {Now the lesson} 2. Nf3 Nc6 *');
        writeLessonStart(chess, chess.history()[ply], skipEarlier);
        return readLesson(game(render(chess)), plan);
    }

    it('begins after the chosen move with the comment on that position', () => {
        const lesson = startAt(1);
        expect(lesson.start?.san).toBe('e5');
        expect(lesson.intro).toBe('Now the lesson');
        expect(walk(lesson).map((step) => step.expected.san)).toEqual(['Nf3', 'Nc6']);
    });

    it('leads in with the game intro and the earlier moves unless the author skips them', () => {
        const { leadIn } = startAt(1);
        expect(leadIn?.intro).toBe('Game intro');
        expect(leadIn?.steps.map((step) => step.expected.san)).toEqual(['e4', 'e5']);
        expect(startAt(1, WHITE, true).leadIn).toBeUndefined();
        expect(readLesson(game('1. e4 e5 *'), WHITE).leadIn).toBeUndefined();
    });

    it('has an empty intro when the position has no comment', () => {
        expect(startAt(0, BLACK).intro).toBe('');
    });

    it('plays from the beginning in Memorize mode', () => {
        const lesson = startAt(1, { mode: 'memorize', side: 'white' });
        expect(lesson.start).toBeNull();
        expect(lesson.leadIn).toBeUndefined();
        expect(lesson.intro).toBe('Game intro');
        expect(walk(lesson)).toHaveLength(4);
    });
});

describe('following the main line', () => {
    const chess = game('1. e4 e5 (1... c5 2. Nf3) 2. Nf3 Nc6 *');
    const lesson = readLesson(chess, WHITE);
    const history = chess.history();

    it('walks the main line and ends with undefined', () => {
        expect(walk(lesson).map((step) => step.expected.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6']);
        expect(lesson.after(history[3])).toBeUndefined();
    });

    it('finds the lesson step for a mainline move', () => {
        expect(lesson.step(history[1])?.expected).toBe(history[1]);
        expect(lesson.step(history[1])).toEqual(lesson.after(history[0]));
    });

    it('returns undefined for a move inside a variation', () => {
        const inside = history[1].variations[0][0];
        expect(inside.san).toBe('c5');
        expect(lesson.step(inside)).toBeUndefined();
        expect(lesson.step(inside.next as never)).toBeUndefined();
    });
});

describe('answered', () => {
    it('lists the first move of each variation with its comment, in order', () => {
        const chess = game(
            '1. e4 e5 (1... c5 { Sicilian } 2. Nf3 (2. c3 { deep })) (1... e6) 2. Nf3 *',
        );
        const step = readLesson(chess, WHITE).after(chess.history()[0]);
        expect(step?.expected.san).toBe('e5');
        expect(step?.answered.map(({ move, feedback }) => [move.san, feedback])).toEqual([
            ['c5', 'Sicilian'],
            ['e6', ''],
        ]);
    });

    it('recognizes nested alternatives and marks accepted moves only in Lesson mode', () => {
        const pgn =
            '1. e4 (1. d4 (1. c4 {[%dojoAccept 1] English} 1... e5) 1... d5) (1. Nf3) 1... e5 *';
        const answers = (plan: ItemPlan) =>
            readLesson(game(pgn), plan)
                .after(null)
                ?.answered.map(({ move, feedback, accepted }) => [move.san, feedback, accepted]);
        expect(answers(WHITE)).toEqual([
            ['d4', '', false],
            ['c4', 'English', true],
            ['Nf3', '', false],
        ]);
        expect(answers({ mode: 'memorize', side: 'white' })).toEqual([
            ['d4', '', false],
            ['c4', 'English', false],
            ['Nf3', '', false],
        ]);
    });

    it('is empty without variations', () => {
        const chess = game('1. e4 e5 *');
        expect(readLesson(chess, WHITE).after(null)?.answered).toEqual([]);
    });
});

describe('decoded texts', () => {
    it('preserves the hint, wrong-move text and plain comment', () => {
        const hint = 'a ] b\nline two';
        const wrong = ') starts here (and ] ends';
        const chess = new Chess();
        chess.move('e4');
        const [e4] = chess.history();
        writeMoveTexts(chess, e4, { comment: 'Plain comment', hint, wrong });
        const step = readLesson(game(render(game(render(chess)))), WHITE).after(null);
        expect(step?.texts).toEqual({ comment: 'Plain comment', hint, wrong });
    });
});

describe('an imported Lichess interactive lesson', () => {
    const NO_KNIGHT = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/R1BQKBNR w KQkq - 0 1';
    // Lichess writes arrows as a second comment and exports no hint or wrong-move text. A chapter
    // from a position can repeat its FEN tag.
    const chapter = (name: string, side: string, moves: string, fen?: string) =>
        [
            `[Event "Model openings: ${name}"]`,
            '[Result "*"]',
            ...(fen ? [`[FEN "${fen}"]`] : []),
            `[Variant "${fen ? 'From Position' : 'Standard'}"]`,
            '[StudyName "Model openings"]',
            `[ChapterName "${name}"]`,
            '[ChapterURL "https://lichess.org/study/x/y"]',
            ...(fen ? [`[FEN "${fen}"]`, '[SetUp "1"]'] : []),
            `[Orientation "${side}"]`,
            '[ChapterMode "gamebook"]',
            '',
            `${moves} *`,
        ].join('\n');
    const { games, problems } = readPgnImport(
        [
            chapter(
                'Knights first',
                'white',
                '{ Open the game.\n\nThen bring out a piece. } { [%cal Ge2e4] } 1. e4 { Space. } (1. d4!? $14 { Playable, but stay with the king pawn. }) 1... e5 { Black copies you. } { [%cal Gg1f3,Rd8h4] } 2. Nf3! { It hits e5. } (2. Qh5?! { Too early. } 2... Nc6 $15)',
            ),
            chapter('Answer in kind', 'black', '1. e4 { [%cal Ge7e5] } 1... e5 { Equal space. }'),
            chapter('Knight odds', 'white', '{ One piece short. } 1. e4 e5', NO_KNIGHT),
        ].join('\n\n\n'),
    );

    it('plays each chapter as a lesson from its orientation', () => {
        expect(problems).toEqual([]);
        expect(games.map(({ title, settings }) => [title, settings])).toEqual([
            ['Knights first', WHITE],
            ['Answer in kind', BLACK],
            ['Knight odds', WHITE],
        ]);
        const first = games.map(({ pgn }, i) => readLesson(game(pgn), [WHITE, BLACK, WHITE][i]));
        expect(first.map((lesson) => lesson.after(null)?.by)).toEqual([
            'student',
            'opponent',
            'student',
        ]);
        expect(game(games[2].pgn).setUpFen()).toBe(NO_KNIGHT);
    });

    it('preserves comments, arrows and variation feedback without adding hints', () => {
        for (const chess of [game(games[0].pgn), game(render(game(games[0].pgn)))]) {
            const lesson = readLesson(chess, WHITE);
            const [, e5] = chess.history();
            expect(lesson.intro).toBe('Open the game.\n\nThen bring out a piece.');
            expect(chess.pgn.gameComment.colorArrows).toEqual(['Ge2e4']);
            expect(e5.commentDiag?.colorArrows).toEqual(['Gg1f3', 'Rd8h4']);
            expect(walk(lesson).map(({ texts }) => texts)).toEqual([
                { comment: 'Space.', hint: '', wrong: '' },
                { comment: 'Black copies you.', hint: '', wrong: '' },
                { comment: 'It hits e5.', hint: '', wrong: '' },
            ]);
            expect(walk(lesson).map((step) => step.answered.map((a) => a.feedback))).toEqual([
                ['Playable, but stay with the king pawn.'],
                [],
                ['Too early.'],
            ]);
        }
        const [e4] = game(games[1].pgn).history();
        expect(e4.commentAfter ?? '').toBe('');
        expect(e4.commentDiag?.colorArrows).toEqual(['Ge7e5']);
    });
});

describe('lesson text in working copies', () => {
    it('preserves item identity, settings and lesson text when the game service makes a copy', () => {
        const chess = new Chess();
        chess.move('e4');
        chess.move('e5');
        writeIntro(chess, 'Intro');
        writeMoveTexts(chess, chess.history()[0], { hint: 'Hint ] (x)', wrong: ') no\nway' });
        const pgn = writeTags(render(chess), {
            [ITEM_TAGS.key]: escapeText('a/1'),
            [ITEM_TAGS.title]: escapeText('Lesson one'),
            [ITEM_TAGS.mode]: 'lesson',
            [ITEM_TAGS.side]: 'black',
        });

        // Match getGame in backend/pgnService/game/create.ts when creating a copy.
        const created = new Chess({ pgn });
        created.setHeader('White', created.header().tags.White?.trim() || '?');
        created.setHeader('Black', created.header().tags.Black?.trim() || '??');
        created.setHeader('Result', created.header().tags.Result?.trim() || '*');
        created.setHeader('PlyCount', `${created.plyCount()}`);
        const stored = created.renderPgn();

        const facts = readItemFacts(stored);
        expect(facts).toMatchObject({
            id: 'a/1',
            title: 'Lesson one',
            mode: 'lesson',
            side: 'black',
        });
        const step = readLesson(game(stored), { mode: 'lesson', side: 'black' });
        expect(step.intro).toBe('Intro');
        expect(step.after(null)?.texts).toMatchObject({ hint: 'Hint ] (x)', wrong: ') no\nway' });
    });
});
