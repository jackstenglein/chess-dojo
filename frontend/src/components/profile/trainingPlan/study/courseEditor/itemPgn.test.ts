import { Chess, CommentType } from '@jackstenglein/chess';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    blankGame,
    chapterModes,
    checkPlainText,
    checkSnapshot,
    escapeText,
    ITEM_TAGS,
    itemTagPatch,
    PlanDefaults,
    readDefaultStep,
    readIntro,
    readItemFacts,
    readLessonStart,
    readMoveTexts,
    readPgnImport,
    readTags,
    resolvePlan,
    takeBoardPgn,
    unescapeText,
    writeIntro,
    writeLessonStart,
    writeMoveTexts,
    writeTags,
} from './itemPgn';
import { ItemId, ItemMode, OfferedMode } from './model';

const BASE = '[Event "T"]\n\n1. e4 { Seen } e5 (1... c5 { Sicilian } 2. Nf3) 2. Nf3 *';
const FEN_BLACK = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 b - - 0 1';

function sans(chess: Chess): string[] {
    return chess.history().map((move) => move.san);
}

function mulberry32(seed: number): () => number {
    let a = seed;
    return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function roundTripFailures(text: string): string[] {
    try {
        const pgn = writeTags(BASE, itemTagPatch({ title: text }));
        const chess = new Chess({ pgn });
        const moves = chess.history();
        const variationMove = moves[1].variations[0][0];
        const stored = escapeText(text);
        chess.setCommand('dojoHint', stored, moves[0]);
        chess.setCommand('dojoWrong', stored, moves[1]);
        chess.setCommand('dojoWrong', stored, variationMove);
        const first = chess.renderPgn();
        const reloaded = new Chess({ pgn: first });
        const second = reloaded.renderPgn();
        const read = reloaded.history();
        const decode = (value: unknown) => unescapeText(typeof value === 'string' ? value : '');
        const checks = {
            mainlineHint: decode(read[0].commentDiag?.dojoHint) === text,
            mainlineWrong: decode(read[1].commentDiag?.dojoWrong) === text,
            variationWrong: decode(read[1].variations[0][0].commentDiag?.dojoWrong) === text,
            title: decode(reloaded.header().getRawValue('StudyTitle')) === text,
            editedTitle: readItemFacts(first).title === text,
            commentKept: read[0].commentAfter === 'Seen',
            variationCommentKept: read[1].variations[0][0].commentAfter === 'Sicilian',
            stable: first === second,
        };
        return Object.entries(checks)
            .filter(([, ok]) => !ok)
            .map(([name]) => name);
    } catch (error) {
        return [String(error)];
    }
}

const ALPHABET = [
    ' ',
    ' ',
    '  ',
    'a',
    'Z',
    '0',
    ' ',
    '\t',
    '\n',
    '\r',
    '%',
    ']',
    '[',
    '}',
    '{',
    '"',
    '\\',
    'é',
    '😀',
    '[%x y]',
    '{ }',
    ';',
    '$1',
    '1.',
    '(',
    ')',
    '*',
    '…',
    '%5D',
    "'",
    '\u00a0',
    '\u2028',
    '\u2029',
];

const FUZZ_SEED = 20261127;
const STRESS = process.env.READER_STRESS === '1';
const FUZZ_CASES = STRESS ? 30_000 : 1000;

function fuzzTexts(count: number) {
    const random = mulberry32(FUZZ_SEED);
    const texts = Array.from({ length: count }, () =>
        Array.from(
            { length: 1 + Math.floor(random() * 8) },
            () => ALPHABET[Math.floor(random() * ALPHABET.length)],
        ).join(''),
    );
    return new Set(texts);
}

const NAMED: Record<string, string> = {
    'starts with )': ') then text',
    'space before )': 'see (move 5 ) here',
    'runs of spaces': 'a  b   c    d',
    'leading and trailing spaces': '  lead and trail  ',
    'closing bracket': 'take on d5 ] now',
    'closing brace': 'a } b',
    'line break': 'line one\nline two\r\n\r\nline four',
    'the string 0': '0',
    'non-ASCII': 'Zug – ♘f3 é 日本 😀',
    'percent and literal escape': '100% sure, %5D is literal',
    'quote and backslash': 'the "Opera" game \\ back',
    'command shaped': '[%cal Ge2e4] {x}',
    'nbsp and U+2028': 'a\u00a0b\u2028c',
    tab: 'a\tb',
    'plain sentence': 'Develop a piece and control the centre.',
};

describe('PGN text escaping', () => {
    it.each(Object.entries(NAMED))('reads back %s', (_name, text) => {
        expect(roundTripFailures(text)).toEqual([]);
    });

    it('uses the stored PGN escape sequences', () => {
        expect(escapeText(NAMED['starts with )'])).toBe('%29 then text');
        expect(escapeText(NAMED['space before )'])).toBe('see %28move 5 %29 here');
        expect(escapeText(NAMED['runs of spaces'])).toBe('a%20%20b%20%20%20c%20%20%20%20d');
        expect(escapeText(NAMED['leading and trailing spaces'])).toBe('%20%20lead and trail%20%20');
        expect(escapeText(NAMED['closing bracket'])).toBe('take on d5 %5D now');
        expect(escapeText(NAMED['line break'])).toBe('line one%0Aline two%0D%0A%0D%0Aline four');
        expect(escapeText(NAMED['the string 0'])).toBe('0');
        expect(escapeText(NAMED['non-ASCII'])).toBe('Zug – ♘f3 é 日本 😀');
        expect(escapeText(NAMED['percent and literal escape'])).toBe(
            '100%25 sure, %255D is literal',
        );
        expect(escapeText(NAMED['quote and backslash'])).toBe('the %22Opera%22 game %5C back');
        expect(escapeText(NAMED['nbsp and U+2028'])).toBe('a%C2%A0b%E2%80%A8c');
        expect(escapeText(NAMED['plain sentence'])).toBe(NAMED['plain sentence']);
    });

    it(`reads back unique strings from ${FUZZ_CASES} draws (seed ${FUZZ_SEED})`, () => {
        const failures = [];
        for (const text of fuzzTexts(FUZZ_CASES)) {
            const failed = roundTripFailures(text);
            const stored = escapeText(text);
            const unsafeInStored = /[[\]{}()"\\\p{Cc}\u2028\u2029\u00a0]| {2}|^ | $/u.test(stored);
            if (unsafeInStored || stored === '') {
                failed.push('stored value');
            }
            if (failed.length) failures.push({ text, failed });
            if (failures.length >= 5) break;
        }
        expect(failures).toEqual([]);
    }, 120_000);

    it('leaves malformed and unknown escapes intact', () => {
        expect(unescapeText('caf%E9')).toBe('caf%E9');
        expect(unescapeText('caf%C3%A9 %zz %')).toBe('café %zz %');
        expect(unescapeText('%2')).toBe('%2');
        expect(unescapeText('a%2fb')).toBe('a%2fb');
    });
});

describe('Lesson text in saved PGNs', () => {
    it('keeps hints and wrong-move text on mainline moves and variations', () => {
        const chess = new Chess({ pgn: BASE });
        const moves = chess.history();
        const variationMove = moves[1].variations[0][0];
        expect(
            writeMoveTexts(chess, moves[0], { hint: 'Look (at) the centre', wrong: 'No' }),
        ).toEqual({
            ok: true,
        });
        expect(writeMoveTexts(chess, variationMove, { wrong: 'Too sharp ] here' })).toEqual({
            ok: true,
        });
        const first = chess.renderPgn();
        expect(first).toContain('[%dojoHint Look %28at%29 the centre]');
        expect(first).toContain('[%dojoWrong No]');
        expect(first).toContain('[%dojoWrong Too sharp %5D here]');

        const reloaded = new Chess({ pgn: first });
        const read = reloaded.history();
        expect(readMoveTexts(read[0])).toEqual({
            comment: 'Seen',
            hint: 'Look (at) the centre',
            wrong: 'No',
        });
        expect(readMoveTexts(read[1].variations[0][0])).toEqual({
            comment: 'Sicilian',
            hint: '',
            wrong: 'Too sharp ] here',
        });
        expect(readMoveTexts(read[1])).toEqual({ comment: '', hint: '', wrong: '' });
        expect(reloaded.renderPgn()).toBe(first);
    });
});

describe('Lesson text in Read mode', () => {
    it('keeps hints and wrong-move text out of the visible comment', () => {
        const chess = new Chess({ pgn: BASE });
        const move = chess.history()[0];
        writeMoveTexts(chess, move, { comment: 'Good move', hint: 'HINT', wrong: 'WRONG' });
        const reloaded = new Chess({ pgn: chess.renderPgn() });
        const read = reloaded.history()[0];
        expect(read.commentAfter).toBe('Good move');
        expect(readMoveTexts(read)).toEqual({ comment: 'Good move', hint: 'HINT', wrong: 'WRONG' });
    });
});

describe('Clearing lesson text', () => {
    it('removes the hint and keeps the wrong-move text and the arrows', () => {
        const chess = new Chess({ pgn: '[Event "T"]\n\n1. e4 { Seen [%cal Ge2e4] } e5 *' });
        const move = chess.history()[0];
        writeMoveTexts(chess, move, { hint: 'H', wrong: 'W' });
        expect(chess.renderPgn()).toContain('[%dojoHint H]');

        expect(writeMoveTexts(chess, move, { hint: '' })).toEqual({ ok: true });
        const rendered = chess.renderPgn();
        expect(rendered).not.toContain('dojoHint');
        expect(rendered).toContain('[%dojoWrong W]');
        expect(rendered).toContain('[%cal Ge2e4]');
        expect(rendered).toContain('{ Seen }');
    });

    it('leaves a move without lesson text unchanged', () => {
        const chess = new Chess({ pgn: BASE });
        const before = chess.renderPgn();
        expect(writeMoveTexts(chess, chess.history()[0], { hint: '', wrong: '' })).toEqual({
            ok: true,
        });
        expect(chess.renderPgn()).toBe(before);
    });
});

describe('Accepted alternatives', () => {
    const NESTED = '[Event "T"]\n\n1. e4 e5 (1... c5 2. Nf3 (2. c3 d5)) 2. Nf3 *';
    const c3 = (chess: Chess) => chess.history()[1].variations[0][1].variations[0][0];

    it('preserves other lesson text when adding and removing an acceptance mark', () => {
        const chess = new Chess({ pgn: NESTED });
        const texts = { comment: 'Solid.', hint: 'Support (d4)', wrong: 'Look at d4' };
        chess.setDrawables(['Gc2c3'], undefined, c3(chess));
        writeMoveTexts(chess, c3(chess), texts);
        const unmarked = chess.renderPgn();

        expect(writeMoveTexts(chess, c3(chess), { accepted: true })).toEqual({ ok: true });
        const marked = chess.renderPgn();
        expect(marked).toContain('[%dojoAccept 1]');

        const reloaded = new Chess({ pgn: marked });
        expect(readMoveTexts(c3(reloaded))).toStrictEqual({ ...texts, accepted: true });
        expect(c3(reloaded).commentAfter).toBe('Solid.');
        expect(c3(reloaded).commentDiag?.colorArrows).toEqual(['Gc2c3']);
        expect(reloaded.renderPgn()).toBe(marked);

        writeMoveTexts(reloaded, c3(reloaded), { accepted: false });
        expect(readMoveTexts(c3(reloaded))).toStrictEqual(texts);
        expect(reloaded.renderPgn()).toBe(unmarked);
    });

    it('keeps the mark when another text changes', () => {
        const chess = new Chess({ pgn: NESTED });
        writeMoveTexts(chess, c3(chess), { accepted: true });
        writeMoveTexts(chess, c3(chess), { comment: 'Solid.', hint: '' });
        expect(readMoveTexts(c3(new Chess({ pgn: chess.renderPgn() })))).toStrictEqual({
            comment: 'Solid.',
            hint: '',
            wrong: '',
            accepted: true,
        });
    });

    it.each(['0', 'true'])('ignores the value %s', (value) => {
        const chess = new Chess({ pgn: `1. e4 (1. d4 {[%dojoAccept ${value}]}) e5 *` });
        expect(readMoveTexts(chess.history()[0].variations[0][0])).not.toHaveProperty('accepted');
    });
});

describe('Guided moves and lesson start', () => {
    const reload = (chess: Chess) => new Chess({ pgn: chess.renderPgn() });

    it('preserves annotations when saving the move type', () => {
        const chess = new Chess({
            pgn: '1. e4 {Center. [%cal Ge2e4][%dojoHint Pawn]} (1. d4) e5 *',
        });
        const e4 = () => chess.history()[0];
        const texts = readMoveTexts(e4());
        expect(texts).not.toHaveProperty('step');
        for (const step of ['guided', 'question'] as const) {
            writeMoveTexts(chess, e4(), { step });
            const [saved] = reload(chess).history();
            expect(readMoveTexts(saved)).toStrictEqual({ ...texts, step });
            expect(saved.commentDiag?.colorArrows).toEqual(['Ge2e4']);
            expect(saved.variations).toHaveLength(1);
        }
        expect(
            readMoveTexts(new Chess({ pgn: '1. e4 {[%dojoStep explain]} *' }).history()[0]),
        ).not.toHaveProperty('step');
    });

    it('keeps the chapter default when the board saves', () => {
        const stored = writeTags(BASE, itemTagPatch({ defaultStep: 'guided' }));
        expect(readItemFacts(stored).defaultStep).toBe('guided');
        const saved = takeBoardPgn(stored, new Chess({ pgn: '1. d4 d5 *' }).renderPgn());
        expect(readDefaultStep(new Chess({ pgn: saved }))).toBe('guided');
        expect(readDefaultStep(new Chess({ pgn: BASE }))).toBe('question');
    });

    it('moves and clears the start without deleting moves or comments', () => {
        const chess = new Chess({ pgn: BASE });
        const plain = chess.renderPgn();
        const [e4, e5] = chess.history();
        const saved = () => {
            const start = readLessonStart(reload(chess));
            return start && [start.move.san, start.skipEarlier];
        };
        writeLessonStart(chess, e4);
        expect(saved()).toEqual(['e4', false]);
        writeLessonStart(chess, e4, true);
        expect(saved()).toEqual(['e4', true]);
        // Moving the start keeps the choice about the earlier moves.
        writeLessonStart(chess, e5);
        expect(saved()).toEqual(['e5', true]);
        expect(chess.renderPgn().match(/dojoStart/g)).toHaveLength(1);
        writeLessonStart(chess, null);
        expect(saved()).toBeUndefined();
        expect(chess.renderPgn()).toBe(plain);
    });

    it('ignores and clears a start mark inside a variation', () => {
        const chess = new Chess({ pgn: '1. e4 e5 (1... c5 {[%dojoStart 1]} 2. Nf3) 2. Nf3 *' });
        expect(readLessonStart(chess)).toBeUndefined();
        writeLessonStart(chess, null);
        expect(chess.renderPgn()).not.toContain('dojoStart');
    });

    it('keeps the guided arrows option through edits and import, and removes it when off', () => {
        const shown = writeTags(BASE, itemTagPatch({ guidedArrows: true }));
        expect(readItemFacts(shown).guidedArrows).toBe(true);
        expect(readItemFacts(writeTags(shown, itemTagPatch({ title: 'T' }))).guidedArrows).toBe(
            true,
        );
        expect(readPgnImport(shown).games[0].settings.guidedArrows).toBe(true);
        expect(writeTags(shown, itemTagPatch({ guidedArrows: false }))).toBe(BASE);
    });

    it.each([
        ['a plain game', '1. e4 {Best. [%cal Ge2e4]} e5 *', undefined],
        ['a chapter in another mode', '[StudyMode "read"]\n\n1. e4 *', undefined],
        ['an exported lesson', '[StudyMode "lesson"]\n\n1. e4 *', 'question'],
        ['a lesson with a hint', '1. e4 {[%dojoHint Pawn]} *', 'question'],
        ['a guided lesson', '[StudyDefaultStep "guided"]\n\n1. e4 {[%dojoHint x]} *', 'guided'],
        ['a question lesson', '[StudyDefaultStep "question"]\n\n1. e4 *', 'question'],
    ])('reads the default move type when importing %s', (_, pgn, expected) => {
        expect(readPgnImport(pgn).games[0].settings.defaultStep).toBe(expected);
    });
});

describe('PGN header edits', () => {
    const patch = () => itemTagPatch({ id: 'k3x8p2q9aa' as ItemId, mode: 'lesson', side: 'black' });
    const cases: Record<string, { pgn: string; expected: string }> = {
        crlf: {
            pgn: '[Event "x"]\r\n[Site "y"]\r\n\r\n1. e4 e5 *',
            expected:
                '[Event "x"]\r\n[Site "y"]\r\n[StudyKey "k3x8p2q9aa"]\r\n[StudyMode "lesson"]\r\n[StudySide "black"]\r\n\r\n1. e4 e5 *',
        },
        'no header': {
            pgn: '1. e4 e5 *',
            expected:
                '[StudyKey "k3x8p2q9aa"]\n[StudyMode "lesson"]\n[StudySide "black"]\n\n1. e4 e5 *',
        },
        'header only': {
            pgn: '[FEN "8/8/8/8/8/5k2/8/5K1R w - - 0 1"]\n[SetUp "1"]',
            expected:
                '[FEN "8/8/8/8/8/5k2/8/5K1R w - - 0 1"]\n[SetUp "1"]\n[StudyKey "k3x8p2q9aa"]\n[StudyMode "lesson"]\n[StudySide "black"]\n\n',
        },
        'tag-shaped line in a comment': {
            pgn: '[Event "x"]\n\n1. e4 { after\n[Fake "tag"] } e5 *',
            expected:
                '[Event "x"]\n[StudyKey "k3x8p2q9aa"]\n[StudyMode "lesson"]\n[StudySide "black"]\n\n1. e4 { after\n[Fake "tag"] } e5 *',
        },
        'escaped quote in Event': {
            pgn: '[Event "The \\"Opera\\" Game"]\n\n1. e4 e5 *',
            expected:
                '[Event "The \\"Opera\\" Game"]\n[StudyKey "k3x8p2q9aa"]\n[StudyMode "lesson"]\n[StudySide "black"]\n\n1. e4 e5 *',
        },
    };

    it.each(Object.entries(cases))('writes the tags for %s', (_name, { pgn, expected }) => {
        const written = writeTags(pgn, patch());
        expect(written).toBe(expected);
        expect(sans(new Chess({ pgn: written }))).toEqual(sans(new Chess({ pgn })));
        expect(writeTags(written, patch())).toBe(written);
    });

    it('replaces a tag in place and removes it for null', () => {
        const pgn = '[Event "x"]\n[StudyMode "read"]\n[Site "y"]\n\n1. e4 *';
        expect(writeTags(pgn, { StudyMode: 'solve' })).toBe(
            '[Event "x"]\n[StudyMode "solve"]\n[Site "y"]\n\n1. e4 *',
        );
        expect(writeTags(pgn, itemTagPatch({ mode: 'inherit' }))).toBe(
            '[Event "x"]\n[Site "y"]\n\n1. e4 *',
        );
        expect(writeTags('[StudyMode "read"]\n\n1. e4 *', { StudyMode: null })).toBe('1. e4 *');
        expect(writeTags('1. e4 *', { StudyMode: null })).toBe('1. e4 *');
    });

    it('maps item edits to PGN tags', () => {
        expect(itemTagPatch({})).toEqual({});
        expect(itemTagPatch({ title: 'The "Opera" (1858)' })).toEqual({
            StudyTitle: 'The %22Opera%22 %281858%29',
        });
        expect(itemTagPatch({ title: '' })).toEqual({ StudyTitle: null });
        expect(itemTagPatch({ mode: 'inherit', side: 'auto' })).toEqual({
            StudyMode: null,
            StudySide: null,
        });
        expect(itemTagPatch({ mode: 'memorize', side: 'white' })).toEqual({
            StudyMode: 'memorize',
            StudySide: 'white',
        });
    });

    it('reads the leading tag lines raw', () => {
        const tags = readTags(
            '[Event "The \\"Opera\\" Game"]\r\n[FEN "x y"]\r\n\r\n1. e4 { [Fake "t"] } *',
        );
        expect([...tags]).toEqual([
            ['Event', 'The \\"Opera\\" Game'],
            ['FEN', 'x y'],
        ]);
        expect(readTags('1. e4 *').size).toBe(0);
    });

    it.each([
        ['blank lines', '\n\n'],
        ['a byte order mark', '\uFEFF'],
        ['an indented blank line', '  \n'],
    ])('finds a header that starts after %s', (_name, lead) => {
        const pgn = `${lead}[Event "x"]\n\n1. e4 e5 *`;
        expect([...readTags(pgn)]).toEqual([['Event', 'x']]);
        const written = writeTags(pgn, { StudyMode: 'solve' });
        expect(written).toBe('[Event "x"]\n[StudyMode "solve"]\n\n1. e4 e5 *');
        expect(sans(new Chess({ pgn: written }))).toEqual(['e4', 'e5']);
    });

    it('preserves tags named after built-in properties', () => {
        const pgn = '[toString "x"]\n[constructor "y"]\n\n1. e4 *';
        expect(writeTags(pgn, { StudyMode: 'solve' })).toBe(
            '[toString "x"]\n[constructor "y"]\n[StudyMode "solve"]\n\n1. e4 *',
        );
    });

    it('reads hyphenated tag names and multiple tags per line like the chess library', () => {
        const pgn = '[Event "a"]\n[White-Elo "1"]\n[ECO "B90"] [FEN "f"][SetUp "1"]\n\n1... h6 *';
        expect(
            Object.keys(new Chess({ pgn: pgn.replace('"f"', `"${FEN_BLACK}"`) }).header().tags),
        ).toEqual(['Event', 'White-Elo', 'ECO', 'FEN', 'SetUp', 'Result']);
        expect([...readTags(pgn)]).toEqual([
            ['Event', 'a'],
            ['White-Elo', '1'],
            ['ECO', 'B90'],
            ['FEN', 'f'],
            ['SetUp', '1'],
        ]);
        expect([...readTags('[ Event "x" ]\n[a.b_c "y"]\n\n*')]).toEqual([
            ['Event', 'x'],
            ['a.b_c', 'y'],
        ]);
    });

    it('splits tags onto separate lines and preserves every byte of movetext', () => {
        const pgn = '[Event "x"] [FEN "f"][SetUp "1"]\r\n\r\n1... h6 { [Fake "t"] } *';
        expect(writeTags(pgn, { Event: 'x' })).toBe(pgn);
        const written = writeTags(pgn, { StudyMode: 'solve', SetUp: '1' });
        expect(written).toBe(
            '[Event "x"]\r\n[FEN "f"]\r\n[SetUp "1"]\r\n[StudyMode "solve"]\r\n\r\n1... h6 { [Fake "t"] } *',
        );
        expect(writeTags(written, { StudyMode: 'solve' })).toBe(written);
        const tagged = writeTags('[Event "x"] 1. e4 *', { StudyMode: 'read' });
        expect(tagged).toBe('[Event "x"]\n[StudyMode "read"]\n\n1. e4 *');
        expect(sans(new Chess({ pgn: tagged }))).toEqual(['e4']);
    });
});

describe('takeBoardPgn', () => {
    it('preserves milestone instructions when a stale board changes the moves', () => {
        const stored =
            '[StudyMilestoneDescription "Saved"]\n[StudyMilestoneTasks "One%0ATwo"]\n\n1. e4 *';
        const board = '[StudyMilestoneTasks "Old"]\n\n1. e4 e5 *';
        const updated = takeBoardPgn(stored, board);
        expect(updated).toContain('1. e4 e5 *');
        expect(readItemFacts(updated).milestone).toEqual({
            description: 'Saved',
            tasks: 'One\nTwo',
        });
        expect(readItemFacts(takeBoardPgn('1. e4 *', board)).milestone).toBeUndefined();
    });
    it('keeps the stored item tags and drops the ones the board carries', () => {
        const stored = '[Event "old"]\n[StudyKey "k1"]\n[StudyTitle "Kept"]\n\n1. e4 *';
        const board =
            '[Event "edited"]\n[Result "*"]\n[StudyKey "other"]\n[StudyMode "read"]\n[StudySide "black"]\n[StudyTitle "x"]\n\n1. e4 e5 *';
        expect(takeBoardPgn(stored, board)).toBe(
            '[Event "edited"]\n[Result "*"]\n[StudyKey "k1"]\n[StudyTitle "Kept"]\n\n1. e4 e5 *',
        );
    });
});

describe('Modes available for a chapter', () => {
    const tagged = (value: string) => `[StudyOfferedModes "${value}"]\n\n1. e4 *`;
    const allowed = (value: string) => `[StudyAllowedModes "${value}"]\n\n1. e4 *`;
    const read = (pgn: string) => readItemFacts(pgn).offeredModes;

    it.each([
        { modes: [], tag: 'none' },
        { modes: ['read'], tag: 'read' },
        { modes: ['lesson'], tag: 'lesson' },
        { modes: ['book', 'read', 'solve'], tag: 'read,solve,book' },
        {
            modes: ['book', 'lesson', 'memorize', 'solve', 'read'],
            tag: 'read,solve,memorize,lesson,book',
        },
    ] as { modes: OfferedMode[]; tag: string }[])(
        'round-trips $modes through a rendered board',
        ({ modes, tag }) => {
            const written = writeTags(BASE, itemTagPatch({ offeredModes: modes }));
            expect(readTags(written).get('StudyAllowedModes')).toBe(tag);
            expect([...(read(written) ?? ['inherit'])].sort()).toEqual([...modes].sort());
            expect(read(new Chess({ pgn: written }).renderPgn())).toEqual(read(written));
        },
    );

    it('clears the list only when the edit specifies it', () => {
        for (const pgn of [tagged('own'), allowed('none')]) {
            expect(read(writeTags(pgn, itemTagPatch({ mode: 'book', side: 'black' })))).toEqual([]);
            expect(writeTags(pgn, itemTagPatch({ offeredModes: undefined }))).toBe('1. e4 *');
        }
    });

    it('replaces an older list when an author edits the modes', () => {
        const written = writeTags(tagged('solve'), itemTagPatch({ offeredModes: ['solve'] }));
        expect(readTags(written).has('StudyOfferedModes')).toBe(false);
        expect(readTags(written).get('StudyAllowedModes')).toBe('solve');
    });

    it.each([
        ['none', []],
        ['NONE', []],
        [' Lesson , bogus,memorize,lesson', ['memorize', 'lesson']],
        ['none,book', ['book']],
        ['', ['solve']],
        ['bogus', ['solve']],
        ['own', ['solve']],
    ])('reads StudyAllowedModes %j over an older list as %j', (value, expected) => {
        expect(read(`[StudyAllowedModes "${value}"]\n${tagged('solve')}`)).toEqual(expected);
    });

    it.each([
        ['', undefined],
        ['bogus', undefined],
        ['lesson,constructor', undefined],
        [' READ , bogus,read', ['read']],
        ['OWN', []],
        ['own,book', ['book']],
    ])('reads the tag value %j as %j', (value, expected) => {
        expect(read(tagged(value))).toEqual(expected);
    });

    it('preserves the saved list when the board has a stale copy', () => {
        expect(read(takeBoardPgn(tagged('own'), tagged('read,book')))).toEqual([]);
        expect(read(takeBoardPgn('1. e4 *', tagged('read,book')))).toBeUndefined();
        expect(read(takeBoardPgn(allowed('lesson'), allowed('read')))).toEqual(['lesson']);
        expect(read(takeBoardPgn('1. e4 *', allowed('read')))).toBeUndefined();
        expect(read(takeBoardPgn(tagged('own'), allowed('read')))).toEqual([]);
    });

    it('moves the list from an imported PGN into its settings', () => {
        const [own, plain] = readPgnImport(`${tagged('own')}\n\n[Event "T"]\n\n1. d4 *`).games;
        expect(own.settings).toEqual({ offeredModes: [] });
        expect(own.pgn).toBe('1. e4 *');
        expect(plain.settings).not.toHaveProperty('offeredModes');
    });

    it('imports all modes and respects how legacy chapters group practice modes', () => {
        const pgns = [
            `[StudyMode "lesson"]\n${allowed('solve,memorize')}`,
            `[StudyMode "lesson"]\n${tagged('solve,book')}`,
            `[StudyMode "read"]\n${tagged('solve,book')}`,
        ];
        const games = pgns.map((pgn) => readPgnImport(pgn).games[0]);
        expect(games.map((game) => game.settings.offeredModes)).toEqual([
            ['solve', 'memorize'],
            ['book'],
            ['solve', 'book'],
        ]);
        expect(games.map((game) => game.pgn)).toEqual(['1. e4 *', '1. e4 *', '1. e4 *']);
    });
});

describe('chapterModes', () => {
    const modes = (
        opening: ItemMode,
        {
            tags = '',
            section,
            course,
        }: { tags?: string; section?: ItemMode[]; course?: ItemMode[] } = {},
    ) => {
        const pgn = `${tags}\n\n1. e4 *`;
        const { mode, side, offeredModes } = readItemFacts(pgn);
        return chapterModes(opening, {
            item: { pgn, settings: { mode, side, offeredModes } },
            section: { offeredModes: section },
            course: { offeredModes: course },
        });
    };

    it.each<[ItemMode, ItemMode[]]>([
        ['read', ['read', 'solve']],
        ['solve', ['read', 'solve']],
        ['memorize', ['read', 'memorize']],
        ['lesson', ['read', 'lesson']],
        ['book', ['read', 'solve', 'book']],
    ])('keeps the default choices of a chapter that opens in %s', (opening, expected) => {
        expect(chapterModes(opening, {})).toEqual(expected);
        expect(modes(opening)).toEqual(expected);
        expect(modes(opening, { course: ['read', 'solve'] })).toEqual(expected);
        expect(modes(opening, { tags: '[StudyOfferedModes "read,solve"]' })).toEqual(expected);
    });

    it('offers exactly what a new list names, plus the opening mode', () => {
        const all: ItemMode[] = ['read', 'solve', 'memorize', 'lesson', 'book'];
        for (const opening of all) {
            expect(modes(opening, { tags: `[StudyAllowedModes "${all.join(',')}"]` })).toEqual(all);
            expect(modes(opening, { tags: '[StudyAllowedModes "none"]' })).toEqual([opening]);
        }
        expect(modes('lesson', { tags: '[StudyAllowedModes "solve"]' })).toEqual([
            'solve',
            'lesson',
        ]);
    });

    it("prefers the chapter's list, then the section's, then the course's", () => {
        const section: ItemMode[] = ['solve', 'lesson'];
        const course: ItemMode[] = ['book'];
        expect(modes('read', { tags: '[StudyAllowedModes "memorize"]', section, course })).toEqual([
            'read',
            'memorize',
        ]);
        expect(modes('memorize', { section, course })).toEqual(['solve', 'memorize', 'lesson']);
        expect(modes('read', { section: [], course })).toEqual(['read']);
        expect(modes('read', { course })).toEqual(['read', 'book']);
    });

    it('reads a course list literally once it names Memorize or Lesson', () => {
        expect(modes('lesson', { course: ['solve', 'memorize'] })).toEqual([
            'solve',
            'memorize',
            'lesson',
        ]);
    });
});

describe('Stored item settings', () => {
    it('reads unknown values as inherit, auto and no key', () => {
        const pgn = '[StudyMode "bogus"]\n[StudySide "x"]\n[StudyKey "line%0Abreak"]\n\n1. e4 *';
        expect(readItemFacts(pgn)).toEqual({ mode: 'inherit', side: 'auto' });
        expect(readItemFacts('[StudyKey ""]\n\n*').id).toBeUndefined();
        expect(readItemFacts('[StudyKey "tab\there"]\n\n*').id).toBeUndefined();
        expect(readItemFacts('')).toEqual({ mode: 'inherit', side: 'auto' });
        expect(readItemFacts('not a pgn at all')).toEqual({ mode: 'inherit', side: 'auto' });
    });

    it('reads the editor tags', () => {
        const pgn =
            '[StudyKey "3b24/17"]\n[StudyTitle "The %22Opera%22"]\n[StudyMode "lesson"]\n[StudySide "black"]\n\n*';
        expect(readItemFacts(pgn)).toEqual({
            id: '3b24/17',
            title: 'The "Opera"',
            mode: 'lesson',
            side: 'black',
        });
        expect(readItemFacts('[StudyKey "' + 'a'.repeat(201) + '"]\n\n*').id).toBeUndefined();
        expect(readItemFacts('[StudyKey "' + 'a'.repeat(200) + '"]\n\n*').id).toBe('a'.repeat(200));
        expect(readItemFacts('[StudyKey "a.b_c~d/e-1"]\n\n*').id).toBe('a.b_c~d/e-1');
    });

    it('round-trips an ID with a space, a quote and a backslash', () => {
        const odd = 'mod "a\\b" c/0' as ItemId;
        for (const plain of [
            '3b241101-e2bb-4255-8caf-4136c566a962/x0a1b2c3d~2',
            'c1-m2/0',
            's_x/1',
        ]) {
            expect(itemTagPatch({ id: plain as ItemId })).toEqual({ [ITEM_TAGS.key]: plain });
        }
        const written = writeTags(BASE, itemTagPatch({ id: odd, title: 'T' }));
        expect(readItemFacts(written).id).toBe(odd);
        expect(readItemFacts(written).title).toBe('T');
        const rendered = new Chess({ pgn: written }).renderPgn();
        expect(readItemFacts(rendered).id).toBe(odd);
        expect(sans(new Chess({ pgn: rendered }))).toEqual(sans(new Chess({ pgn: BASE })));
    });
});

describe('Mode and side for legacy PGNs', () => {
    const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    const BLACK_TO_MOVE = '8/8/8/8/8/5k2/8/5K1R b - - 0 1';
    const WHITE_TO_MOVE = '8/8/8/8/8/5k2/8/5K1R w - - 0 1';
    // Choose the orientation that makes the side rule observable in each case.
    it.each([
        {
            name: 'initial position',
            pgn: '[Event "T"]\n\n1. e4 *',
            mode: 'read',
            orientation: 'black',
            side: 'black',
        },
        { name: 'no header', pgn: '1. e4 e5 *', mode: 'read', orientation: 'black', side: 'black' },
        {
            name: 'FEN of the initial position',
            pgn: `[FEN "${START}"]\n[SetUp "1"]\n\n*`,
            mode: 'read',
            orientation: 'black',
            side: 'black',
        },
        {
            name: 'FEN with White to move',
            pgn: `[FEN "${WHITE_TO_MOVE}"]\n[SetUp "1"]\n\n*`,
            mode: 'solve',
            orientation: 'black',
            side: 'white',
        },
        {
            name: 'FEN with Black to move',
            pgn: `[FEN "${BLACK_TO_MOVE}"]\n[SetUp "1"]\n\n*`,
            mode: 'solve',
            orientation: 'white',
            side: 'black',
        },
        {
            name: 'SetUp 1 only',
            pgn: '[SetUp "1"]\n\n*',
            mode: 'solve',
            orientation: 'black',
            side: 'white',
        },
        {
            name: 'StudyMode solve',
            pgn: '[StudyMode "solve"]\n\n1. e4 *',
            mode: 'solve',
            orientation: 'black',
            side: 'white',
        },
        {
            name: 'StudyMode Solve',
            pgn: '[StudyMode "Solve"]\n\n1. e4 *',
            mode: 'solve',
            orientation: 'black',
            side: 'white',
        },
        {
            name: 'StudyMode read on a position',
            pgn: `[StudyMode "read"]\n[FEN "${BLACK_TO_MOVE}"]\n\n*`,
            mode: 'read',
            orientation: 'white',
            side: 'white',
        },
        {
            name: 'StudyMode memorize',
            pgn: `[StudyMode "memorize"]\n[FEN "${BLACK_TO_MOVE}"]\n\n*`,
            mode: 'memorize',
            orientation: 'black',
            side: 'white',
        },
        {
            name: 'unknown StudyMode on a position',
            pgn: `[StudyMode "bogus"]\n[FEN "${BLACK_TO_MOVE}"]\n\n*`,
            mode: 'solve',
            orientation: 'white',
            side: 'black',
        },
        {
            name: 'CRLF header',
            pgn: `[Event "T"]\r\n[FEN "${BLACK_TO_MOVE}"]\r\n\r\n*`,
            mode: 'solve',
            orientation: 'white',
            side: 'black',
        },
        {
            name: 'FEN after a hyphenated tag name',
            pgn: `[Event "T"]\n[White-Elo "2000"]\n[FEN "${BLACK_TO_MOVE}"]\n\n1... Kg3 *`,
            mode: 'solve',
            orientation: 'white',
            side: 'black',
        },
        {
            name: 'StudyMode after a hyphenated tag name',
            pgn: `[Black-Elo "1"]\n[StudyMode "memorize"]\n[FEN "${BLACK_TO_MOVE}"]\n\n*`,
            mode: 'memorize',
            orientation: 'black',
            side: 'white',
        },
        {
            name: 'SetUp after a hyphenated tag name',
            pgn: '[White-Team "A"]\n[SetUp "1"]\n\n*',
            mode: 'solve',
            orientation: 'black',
            side: 'white',
        },
    ] as const)('plans $name', ({ pgn, orientation, mode, side }) => {
        expect(resolvePlan(pgn, { orientation })).toEqual({ mode, side });
    });

    it('uses all tags on a shared line to match the position the board loads', () => {
        const pgn = `[Event "T"] [FEN "${BLACK_TO_MOVE}"] [SetUp "1"]\n\n1... Kg3 *`;
        expect(new Chess({ pgn }).setUpFen()).toBe(BLACK_TO_MOVE);
        expect(resolvePlan(pgn, { orientation: 'white' })).toEqual({
            mode: 'solve',
            side: 'black',
        });
    });

    it('reads a game without an orientation from the side to move', () => {
        expect(resolvePlan('[Event "T"]\n\n1. e4 *', {})).toEqual({ mode: 'read', side: 'white' });
        expect(resolvePlan(`[StudyMode "read"]\n[FEN "${BLACK_TO_MOVE}"]\n\n*`, {})).toEqual({
            mode: 'read',
            side: 'black',
        });
    });
});

describe('resolvePlan with StudyMode and StudySide', () => {
    const BLACK_TO_MOVE = '8/8/8/8/8/5k2/8/5K1R b - - 0 1';
    const plan = (pgn: string, defaults: PlanDefaults = {}) => resolvePlan(pgn, defaults);

    it('lets StudySide decide the side in every mode', () => {
        expect(
            plan('[StudyMode "read"]\n[StudySide "black"]\n\n*', { orientation: 'white' }),
        ).toEqual({
            mode: 'read',
            side: 'black',
        });
        expect(plan('[StudyMode "memorize"]\n[StudySide "black"]\n\n*')).toEqual({
            mode: 'memorize',
            side: 'black',
        });
    });

    it('keeps an empty member game in Read with its board orientation', () => {
        expect(plan('{ A note before editing. } *', { orientation: 'black' })).toEqual({
            mode: 'read',
            side: 'black',
        });
    });

    it('gives Book games the orientation and explicit side of Read games', () => {
        const pgn = `[StudyMode "book"]\n[FEN "${BLACK_TO_MOVE}"]\n\n*`;
        expect(plan(pgn)).toEqual({ mode: 'book', side: 'black' });
        expect(plan(pgn, { orientation: 'white' })).toEqual({ mode: 'book', side: 'white' });
        expect(plan('[StudySide "black"]\n' + pgn, { orientation: 'white' }).side).toBe('black');
    });

    it('plays a lesson from the side to move', () => {
        expect(plan(`[StudyMode "lesson"]\n[FEN "${BLACK_TO_MOVE}"]\n\n*`)).toEqual({
            mode: 'lesson',
            side: 'black',
        });
        expect(plan('[StudyMode "lesson"]\n\n*', { orientation: 'black' })).toEqual({
            mode: 'lesson',
            side: 'white',
        });
    });

    it('applies the default mode only to items that inherit', () => {
        const inherit = '[Event "T"]\n\n1. e4 *';
        const own = '[StudyMode "read"]\n\n1. e4 *';
        expect(plan(inherit, { mode: 'solve' })).toEqual({ mode: 'solve', side: 'white' });
        expect(plan(own, { mode: 'solve' })).toEqual({ mode: 'read', side: 'white' });
        expect(plan(inherit, {})).toEqual({ mode: 'read', side: 'white' });
    });
});

describe('Foreign tags in imported PGNs', () => {
    const lichess = [
        '[Event "Study"]',
        '[StudyName "Italian Game"]',
        '[ChapterName "Giuoco Piano"]',
        '[ChapterURL "https://lichess.org/study/x/y"]',
        '[ChapterMode "gamebook"]',
        '[Orientation "black"]',
        '[White "Anna"]',
        '[Black "Ben"]',
        '',
        '{ Welcome to the lesson. } 1. e4 { Take the centre. } e5 *',
    ].join('\n');

    it('imports title, side and mode and keeps the original movetext and game tags', () => {
        const result = readPgnImport(lichess);
        expect(result.problems).toEqual([]);
        expect(result.games).toHaveLength(1);
        const [game] = result.games;
        expect(game.title).toBe('Giuoco Piano');
        expect(game.settings).toEqual({ mode: 'lesson', side: 'black' });
        expect(game.pgn).toBe(
            '[Event "Study"]\n[White "Anna"]\n[Black "Ben"]\n\n{ Welcome to the lesson. } 1. e4 { Take the centre. } e5 *',
        );
    });

    it('groups games at each heading, keeping introductory text and diagram comments', () => {
        const input = [
            ['First game', '1. e4 e5 *'],
            ['Heading', '{ A note. } *'],
            ['Game two', '1. d4 *'],
            ['Empty', '{ } *'],
            ['Diagram', '{ [%cal Ga1a2] } *'],
            ['Last', '*'],
        ].map(([name, moves]) => `[ChapterName "${name}"]\n[StudyName "Example"]\n\n${moves}`);
        const read = readPgnImport(input.join('\n\n'));
        expect(read.studyName).toBe('Example');
        expect(read.games).toHaveLength(6);
        expect(
            read.sections?.map(({ heading, games }) => [heading?.title, games.map((g) => g.title)]),
        ).toEqual([
            [undefined, ['First game']],
            ['Heading', ['Heading', 'Game two']],
            ['Empty', []],
            ['Diagram', ['Diagram']],
            ['Last', []],
        ]);
        expect(read.sections?.[1].games[0].pgn).toContain('{ A note. }');
    });

    it('imports a position without moves as a chapter', () => {
        const position =
            '[ChapterName "Mate in one"]\n[SetUp "1"]\n[FEN "7k/6pp/8/8/8/8/6PP/4R1K1 w - - 0 1"]\n\n*';
        const game = '[ChapterName "Game"]\n\n1. e4 *';
        expect(readPgnImport([game, position].join('\n\n')).sections).toBeUndefined();

        const heading = '[ChapterName "Mates"]\n\n*';
        const grouped = readPgnImport([heading, position, game].join('\n\n')).sections;
        expect(grouped?.map(({ games }) => games.map((g) => g.title))).toEqual([
            ['Mate in one', 'Game'],
        ]);
    });

    it('uses the event as a heading without changing flat imports', () => {
        const read = readPgnImport('[Event "Endings"]\n\n; Opening note\n*');
        expect(read.sections?.[0].heading?.title).toBe('Endings');
        expect(read.sections?.[0].games[0]).toBe(read.sections?.[0].heading);
        expect(read.games[0].title).toBeUndefined();
    });

    it('uses a common study name only when every input game supplies it', () => {
        const first = '[StudyName "Test"]\n\n1. e4 *';
        for (const other of [
            '[Event "X"]\n\n*',
            '[StudyName "Other"]\n\n*',
            '[StudyName "Other"]\n\n1. e4 e5 2. Ke3 *',
        ]) {
            expect(readPgnImport([first, other].join('\n\n')).studyName).toBeUndefined();
        }
        expect(readPgnImport(first).sections).toBeUndefined();
    });

    it('removes the reader tags so a pasted copy becomes a fresh item', () => {
        const pgn =
            '[StudyKey "k1"]\n[StudyItem "course:STUDY/x/m1/0"]\n[StudyStamp "abc"]\n[StudyExport "false"]\n[Event "T"]\n\n1. e4 *';
        const [game] = readPgnImport(pgn).games;
        expect(game.pgn).toBe('[Event "T"]\n\n1. e4 *');
    });

    it('gives editor tags precedence over foreign titles and settings', () => {
        const pgn =
            '[StudyTitle "Mine %28v2%29"]\n[StudyMode "solve"]\n[StudySide "white"]\n[ChapterName "Theirs"]\n[ChapterMode "gamebook"]\n[Orientation "black"]\n\n1. e4 *';
        const [game] = readPgnImport(pgn).games;
        expect(game.title).toBe('Mine (v2)');
        expect(game.settings).toEqual({ mode: 'solve', side: 'white' });
        expect(readTags(game.pgn).has('StudyTitle')).toBe(false);
    });

    it('falls back to the player names for a title', () => {
        const [named] = readPgnImport('[White "Anna"]\n[Black "Ben"]\n\n1. e4 *').games;
        expect(named.title).toBe('Anna vs Ben');
        const [unknown] = readPgnImport('[White "Anna"]\n[Black "?"]\n\n1. e4 *').games;
        expect(unknown.title).toBeUndefined();
        expect(unknown.settings).toEqual({});
        const [quoted] = readPgnImport('[White "O\\"Neil"]\n[Black "Ben"]\n\n1. e4 *').games;
        expect(quoted.title).toBe('O"Neil vs Ben');
    });

    it('reads the tags of a file that starts with a byte order mark', () => {
        const [game] = readPgnImport(`\uFEFF${lichess}`).games;
        expect(game.title).toBe('Giuoco Piano');
        expect(game.settings).toEqual({ mode: 'lesson', side: 'black' });
        expect(game.pgn.startsWith('[Event "Study"]')).toBe(true);
    });
});

describe('Splitting and validating imported PGNs', () => {
    afterEach(() => vi.restoreAllMocks());

    const first = '[Event "A"]\n\n1. e4 e5 *';
    const third = '[Event "C"]\n\n1. d4 d5 *';

    it('reports how many moves it read and skips the truncated game', () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const illegal = '[Event "X"]\n\n1. e4 e5 2. Qxf7# *';
        const result = readPgnImport([first, illegal, third].join('\n\n'));
        expect(result.games).toHaveLength(2);
        expect(result.problems).toHaveLength(1);
        expect(result.problems[0]).toMatchObject({ game: 2, kind: 'cutShort', readMoves: 2 });
    });

    it('skips non-PGN text and reports it as unreadable', () => {
        const result = readPgnImport('hello world');
        expect(result.games).toEqual([]);
        expect(result.problems).toHaveLength(1);
        expect(result.problems[0]).toMatchObject({ game: 1, kind: 'unreadable' });
    });

    it('returns nothing for empty text', () => {
        expect(readPgnImport('  \n')).toEqual({ games: [], problems: [] });
    });

    const importAll = (text: string) => {
        const result = readPgnImport(text);
        expect(result.problems).toEqual([]);
        return result.games;
    };

    it('ignores blank lines, results, brackets and tag lines inside comments when splitting games', () => {
        const moves = [
            '1. e4 { one\n\ntwo } e5 { 1-0 } 2. Nf3 *',
            '1. d4 { [ } d5 { text\n[Event "fake"]\nmore } *',
            '1. c4 { multi\nline\ntext\n\n[Event "fake"]\n\n0-1\n[ } c5 *',
        ];
        const text = moves.map((m, i) => `[Event "G${i}"]\n\n${m}`).join('\n\n');
        const games = importAll(text);
        expect(games).toHaveLength(3);
        games.forEach((game, i) => expect(game.pgn.endsWith(moves[i])).toBe(true));
    });

    it('splits games with CRLF line endings', () => {
        const moves = ['1. e4 { a\r\n\r\nb } e5 *', '1. d4 d5 *'];
        const text = moves.map((m, i) => `[Event "G${i}"]\r\n\r\n${m}`).join('\r\n\r\n');
        const games = importAll(text);
        expect(games).toHaveLength(2);
        games.forEach((game, i) => expect(game.pgn.endsWith(moves[i])).toBe(true));
    });

    it('does not split at a tag line inside a semicolon comment', () => {
        const games = importAll(`${first}\n\n[Event "B"]\n\n1. e4 ; [Event "x"]\ne5 *`);
        expect(games).toHaveLength(2);
        expect(games[1].pgn).toContain('; [Event "x"]\ne5 *');
    });

    it('reads a tag value with an escaped quote and a bracket as one tag', () => {
        const header = '[Event "A \\"q\\" ]"]\n[White "x"]';
        const games = importAll(`${header}\n\n1. e4 e5 *\n\n${third}`);
        expect(games).toHaveLength(2);
        expect(games[0].pgn.endsWith('1. e4 e5 *')).toBe(true);
    });

    it('splits a game with only a result token from the next game', () => {
        expect(importAll(`[Event "R"]\n\n*\n\n${first}`)).toHaveLength(2);
    });

    it('splits consecutive headers when the second block starts with Event', () => {
        const result = readPgnImport('[Event "A"]\n\n[Event "B"]\n\n1. e4 e5 *');
        expect(result.games).toHaveLength(1);
        expect(result.problems).toMatchObject([{ game: 1, kind: 'unreadable' }]);
    });

    it('keeps consecutive headers together when the second block starts with another tag', () => {
        expect(importAll('[Event "A"]\n\n[White "x"]\n\n1. e4 e5 *')).toHaveLength(1);
    });

    it('reads movetext without any tag as one game', () => {
        expect(importAll('1. e4 e5 *')).toHaveLength(1);
    });

    it('keeps games without headers together because their boundaries are ambiguous', () => {
        const result = readPgnImport('1. e4 e5 *\n\n1. d4 d5 *');
        expect(result.games.length + result.problems.length).toBe(1);
    });

    it('recovers the games in randomly generated PGNs', () => {
        const runs = STRESS ? 300 : 60;
        const random = mulberry32(12);
        const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)];
        const pool = [
            ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6'],
            ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6'],
            ['c4', 'c5', 'Nc3', 'Nc6'],
            ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4'],
            ['Nf3', 'd5', 'g3', 'Nf6', 'Bg2'],
        ];
        const comments = [
            'plain',
            'a\n\nb',
            '\n\n',
            '[',
            ']',
            '1-0',
            '0-1',
            '1/2-1/2',
            '*',
            '[Event "fake"]',
            'x\n[Event "fake"]\ny',
            'x\n\n[Event "fake"]\n\n1-0\n\n[White "z"]',
            '( 1. e4 ) ; x',
            '"',
        ];
        const tags = [
            ['Event', 'Round'],
            ['Event', 'Site', 'White', 'Black'],
            ['Event', 'Result'],
        ];
        const values = ['A', 'Study: x', 'say \\"hi\\"', 'a ] b', '[x', 'with ; semi'];
        for (let run = 0; run < runs; run++) {
            const count = 1 + Math.floor(random() * 4);
            const expected: string[] = [];
            const texts: string[] = [];
            for (let g = 0; g < count; g++) {
                const header = pick(tags)
                    .map((name) => `[${name} "${name === 'Result' ? '*' : pick(values)}"]`)
                    .join('\n');
                const line = pick(pool);
                let body = '';
                line.forEach((san, ply) => {
                    body += ply % 2 === 0 ? `${ply / 2 + 1}. ${san}` : ` ${san}`;
                    if (random() < 0.5) body += ` { ${pick(comments)} }`;
                    body += ' ';
                });
                body += '*';
                expected.push(body);
                texts.push(`${header}\n\n${body}`);
            }
            const sep = pick(['\n\n', '\n', '\n\n\n']);
            const result = readPgnImport(texts.join(sep));
            expect(result.problems).toEqual([]);
            expect(result.games).toHaveLength(count);
            result.games.forEach((game, i) => expect(game.pgn.endsWith(expected[i])).toBe(true));
        }
    });
});

describe('Unsafe PGN comments', () => {
    it.each([
        ['has } brace', '}'],
        ['has { brace', '{'],
        ['looks like [%cal Ge2e4]', '[%'],
    ] as const)('refuses %s', (text, found) => {
        expect(checkPlainText(text)).toBe(found);
        const chess = new Chess({ pgn: BASE });
        const before = chess.renderPgn();
        const move = chess.history()[0];
        expect(writeMoveTexts(chess, move, { comment: text })).toEqual({
            ok: false,
            error: { kind: 'unsafeText', found },
        });
        expect(writeIntro(chess, text)).toEqual({
            ok: false,
            error: { kind: 'unsafeText', found },
        });
        expect(chess.renderPgn()).toBe(before);
    });

    it('rejects the entire patch when a hint accompanies an unsafe comment', () => {
        const chess = new Chess({ pgn: BASE });
        const before = chess.renderPgn();
        const result = writeMoveTexts(chess, chess.history()[0], { comment: 'a } b', hint: 'H' });
        expect(result.ok).toBe(false);
        expect(chess.renderPgn()).toBe(before);
    });

    it('accepts a comment with brackets and parentheses and reads it back exactly', () => {
        const text = 'fine (really), 100% [ok]';
        expect(checkPlainText(text)).toBeUndefined();
        const chess = new Chess({ pgn: BASE });
        expect(writeMoveTexts(chess, chess.history()[0], { comment: text })).toEqual({ ok: true });
        expect(writeIntro(chess, text)).toEqual({ ok: true });
        const reloaded = new Chess({ pgn: chess.renderPgn() });
        expect(readMoveTexts(reloaded.history()[0]).comment).toBe(text);
        expect(readIntro(reloaded)).toBe(text);
    });

    it('preserves the intro across renders and removes it when cleared', () => {
        const chess = new Chess({ pgn: BASE });
        expect(readIntro(chess)).toBe('');
        writeIntro(chess, 'Intro one.\n\nPara two.');
        let current = chess;
        for (let cycle = 0; cycle < 3; cycle++) current = new Chess({ pgn: current.renderPgn() });
        expect(readIntro(current)).toBe('Intro one.\n\nPara two.');
        writeIntro(current, '');
        expect(readIntro(current)).toBe('');
        expect(current.getComment(CommentType.After, null)).toBe('');
    });
});

describe('checkSnapshot', () => {
    it('accepts a PGN with as many moves in all lines as the live game', () => {
        const chess = new Chess({ pgn: BASE });
        expect(checkSnapshot(chess, chess.renderPgn())).toEqual({ ok: true });
    });

    it('refuses a PGN that does not parse', () => {
        const chess = new Chess({ pgn: BASE });
        const result = checkSnapshot(chess, 'hello world');
        expect(result.ok).toBe(false);
    });

    it('refuses a PGN that lost moves, such as after a stray brace', () => {
        const chess = new Chess({ pgn: BASE });
        chess.setComment('a } b', CommentType.After, chess.history()[0]);
        const result = checkSnapshot(chess, chess.renderPgn());
        expect(result.ok).toBe(false);
    });

    it('includes variation moves in the count', () => {
        const chess = new Chess({ pgn: BASE });
        const result = checkSnapshot(chess, '[Event "T"]\n\n1. e4 e5 2. Nf3 *');
        expect(result).toMatchObject({ ok: false });
    });
});

describe('blankGame', () => {
    it('makes a game without moves from the initial position', () => {
        const result = blankGame();
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect(result.game.settings).toEqual({});
        expect(new Chess({ pgn: result.game.pgn }).history()).toEqual([]);
        expect(readTags(result.game.pgn).has('FEN')).toBe(false);
    });

    it('starts from a FEN', () => {
        const fen = '8/8/8/8/8/5k2/8/5K1R b - - 0 1';
        const result = blankGame(fen);
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        expect(readTags(result.game.pgn).get('FEN')).toBe(fen);
        expect(readTags(result.game.pgn).get('SetUp')).toBe('1');
    });

    it('reports an invalid FEN', () => {
        expect(blankGame('garbage')).toEqual({
            ok: false,
            detail: 'Invalid FEN: must contain six space-delimited fields',
        });
    });
});

describe('ITEM_TAGS', () => {
    it('names the tags the editor owns', () => {
        expect(ITEM_TAGS).toEqual({
            key: 'StudyKey',
            title: 'StudyTitle',
            mode: 'StudyMode',
            side: 'StudySide',
            allowedModes: 'StudyAllowedModes',
            offeredModes: 'StudyOfferedModes',
            defaultStep: 'StudyDefaultStep',
            guidedArrows: 'StudyGuidedArrows',
            description: 'StudyMilestoneDescription',
            tasks: 'StudyMilestoneTasks',
            sections: 'StudySectionSettings',
            order: 'StudyCourseOrder',
        });
    });
});
