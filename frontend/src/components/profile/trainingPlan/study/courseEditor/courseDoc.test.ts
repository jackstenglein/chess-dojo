import { Chapter, Course, CourseModule, CourseModuleType, CourseType } from '@/database/course';
import { Chess } from '@jackstenglein/chess';
import {
    COURSE_ABOUT_KEYS,
    type CourseAbout,
} from '@jackstenglein/chess-dojo-common/src/database/course';
import { describe, expect, it } from 'vitest';
import { cohortCourse, polgarPart1 } from '../overviewFixtures';
import {
    adopt,
    AdoptedCourse,
    applyOp,
    COURSE_BYTE_LIMIT,
    itemKey,
    largestItems,
    LoggedOp,
    PendingOp,
    readCourse,
    rebase as rebasePending,
    sealOp,
    storedBytes,
} from './courseDoc';
import { readPgnImport } from './itemPgn';
import {
    CourseOutline,
    EditOp,
    ItemId,
    ItemSettings,
    ItemView,
    NewGame,
    SectionId,
    SectionSettings,
    Side,
} from './model';
import SIZE_FIXTURES from './testdata/course_size_fixtures.json';
import GOLDEN_SIZES from './testdata/course_sizes.golden.json';

const id = (value: string) => value as ItemId;
const sid = (value: string) => value as SectionId;

function mulberry32(seed: number): () => number {
    let a = seed;
    return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Generate predictable ten-character item IDs using lowercase letters and digits. */
function counterMint() {
    let items = 0;
    let modules = 0;
    return {
        itemId: () => id(`new${String(++items).padStart(7, '0')}`),
        moduleId: () => `module-${++modules}`,
    };
}

function mod(fields: Partial<CourseModule> & Record<string, unknown>): CourseModule {
    return {
        id: '',
        name: '',
        type: CourseModuleType.PgnViewer,
        description: '',
        postscript: '',
        coach: '',
        boardOrientation: 'white',
        ...fields,
    };
}

function stored(chapters: Chapter[] | undefined, fields: Record<string, unknown> = {}): Course {
    return {
        type: CourseType.Opening,
        id: 'x',
        owner: '',
        ownerDisplayName: '',
        stripeId: '',
        name: 'Course',
        description: '',
        color: 'None',
        cohorts: [],
        cohortRange: '',
        includedWithSubscription: true,
        availableForFreeUsers: false,
        chapters,
        ...fields,
    };
}

const UUID = '3b241101-e2bb-4255-8caf-4136c566a962';

/** A video-only chapter, a module without id, a blank PGN between two games, and modules without PGNs. */
function handBuilt(): Course {
    return stored([
        {
            name: 'Empty chapter',
            modules: [
                mod({
                    id: 'video-only',
                    name: 'Video',
                    type: CourseModuleType.Video,
                    videoUrls: ['https://example.com/v'],
                }),
            ],
        },
        {
            name: 'Games',
            modules: [
                mod({ id: UUID, pgns: ['1. e4 *', '   ', '1. d4 *', '', '1. c4 *'] }),
                mod({ name: 'No id', pgns: ['1. Nf3 *', '1. g3 *'] }),
                mod({ id: '', pgns: ['\n', '1. b3 *'] }),
            ],
        },
        { name: 'Second', modules: [mod({ pgns: undefined }), mod({ pgns: ['1. f4 *'] })] },
    ]);
}

const HAND_KEYS = [
    `course:OPENING/x/${UUID}/0`,
    `course:OPENING/x/${UUID}/1`,
    `course:OPENING/x/${UUID}/2`,
    'course:OPENING/x/c1-m1/0',
    'course:OPENING/x/c1-m1/1',
    'course:OPENING/x/c1-m2/0',
    'course:OPENING/x/c2-m1/0',
];
const HAND_MOVES = ['1. e4 *', '1. d4 *', '1. c4 *', '1. Nf3 *', '1. g3 *', '1. b3 *', '1. f4 *'];
const HAND_TITLES = ['Games 1', 'Games 2', 'Games 3', 'No id 1', 'No id 2', 'Games', 'Second'];

function sans(chess: Chess): string[] {
    return chess.history().map((move) => move.san);
}

function items(outline: CourseOutline): ItemView[] {
    return outline.sections.flatMap((section) => section.items);
}

function keys(course: Course): string[] {
    return items(readCourse(course)).map((item) => item.key);
}

/** Reproduce the legacy `courseBook` output to check courses the editor has never adopted. */
function legacyBook(course: Course): { key: string; name: string; orientation: Side }[] {
    return (course.chapters ?? []).flatMap((chapter, chapterIndex) =>
        chapter.modules.flatMap((module, moduleIndex) => {
            const pgns = module.pgns?.filter((pgn) => pgn.trim() !== '') ?? [];
            const base = module.name || chapter.name;
            const moduleKey = module.id || `c${chapterIndex}-m${moduleIndex}`;
            return pgns.map((_, pgnIndex) => ({
                key: `course:${course.type}/${course.id}/${moduleKey}/${pgnIndex}`,
                name: pgns.length > 1 ? `${base} ${pgnIndex + 1}` : base,
                orientation: module.boardOrientation || 'white',
            }));
        }),
    );
}

function bookKeys(course: Course): string[] {
    return legacyBook(course).map((item) => item.key);
}

/** Ignore header changes when comparing item content. */
function movetext(pgn: string): string {
    return pgn.replace(/^\s*(?:\[[^\]\n]*\]\s*)*/, '');
}

function pairs(course: Course): [string, string][] {
    return items(readCourse(course)).map((item) => [item.key, movetext(item.pgn)]);
}

function item(course: Course, title: string): ItemView {
    const found = items(readCourse(course)).find((i) => i.title === title);
    if (!found) throw new Error(`no item titled ${title}`);
    return found;
}

function section(course: Course, name: string): SectionId {
    const found = readCourse(course).sections.find((s) => s.name === name);
    if (!found) throw new Error(`no section named ${name}`);
    return found.id;
}

function ok(course: AdoptedCourse, op: LoggedOp): AdoptedCourse {
    const result = applyOp(course, op);
    if (!result.ok) throw new Error(`expected ok, got ${JSON.stringify(result.error)}`);
    return result.course;
}

function rebase(base: Course, theirs: Course, ops: LoggedOp[]) {
    let draft = adopt(base);
    const pending: PendingOp[] = [];
    for (const op of ops) {
        const result = applyOp(draft, op);
        if (!result.ok) throw new Error(`expected ok, got ${JSON.stringify(result.error)}`);
        pending.push(...result.effects);
        draft = result.course;
    }
    return rebasePending(base, theirs, pending);
}

/** Restart the ID sequence for each test. A section delete records the chapter from `seen`. */
function sealer(seen: Course = handBuilt()) {
    const mint = counterMint();
    return (op: EditOp) => sealOp(op, mint, seen);
}

describe('itemKey', () => {
    it('matches the legacy key format', () => {
        expect(itemKey({ type: 'STUDY', id: 'polgar-1' }, id('polgar-1-m0/0'))).toBe(
            'course:STUDY/polgar-1/polgar-1-m0/0',
        );
        expect(COURSE_BYTE_LIMIT).toBe(400_000);
    });
});

const LEGACY_PGNS = [
    '1. e4 *',
    '',
    '  ',
    '\n\t',
    '*',
    '[Event "x"]\n\n1. d4 *',
    '[Event "y"]\r\n[Site "?"]\r\n\r\n1. c4 c5 *',
    '\n[Event "lead"]\n1. Nf3 *',
    '[FEN "6k1/5ppp/8/8/8/8/5PPP/3R2K1 b - - 0 1"]\n[SetUp "1"]\n\n1... h6 *',
    '[StudyMode "read"]\n[FEN "6k1/5ppp/8/8/8/8/5PPP/3R2K1 b - - 0 1"]\n\n*',
    '[StudyMode "memorize"]\n\n1. e4 e5 *',
    '1. d4 { a comment } d5 *',
];

/** The admin form can paste a PGN with a StudyKey or duplicate an existing key. */
const PASTED_PGNS = [
    '[StudyKey "pasted/1"]\n[StudyTitle "Pasted"]\n\n1. h4 *',
    '[StudyKey "pasted/1"]\n\n1. a4 *',
];

function randomCourse(rng: () => number, n: number, pool: readonly string[]): Course {
    const pick = <T>(list: readonly T[]): T => list[Math.floor(rng() * list.length)];
    const chapters: Chapter[] = Array.from({ length: Math.floor(rng() * 5) }, (_, c) => ({
        name: pick(['', `Chapter ${c}`]),
        modules: Array.from({ length: Math.floor(rng() * 4) }, (_, m) => {
            const pgns = Array.from({ length: Math.floor(rng() * 6) }, () => pick(pool));
            return mod({
                id: pick([undefined, '', `m${n}-${c}-${m}`]),
                name: pick(['', 'Games']),
                type: pick([
                    CourseModuleType.PgnViewer,
                    CourseModuleType.ModelGames,
                    CourseModuleType.Exercises,
                    CourseModuleType.Video,
                ]),
                pgns: pick([pgns, pgns, undefined]),
                // Legacy modules can contain empty strings.
                boardOrientation: pick(['white', 'black', '']) as CourseModule['boardOrientation'],
                videoUrls: pick([undefined, [], ['https://example.com/v']]),
            });
        }),
    }));
    return stored(rng() < 0.05 ? undefined : chapters, {
        type: pick(['STUDY', 'OPENING', 'MEMBER']),
        id: `c${n}`,
    });
}

/** Compare the outline with the legacy book before adoption. */
function differencesFromBook(course: Course): string[] {
    const book = legacyBook(course);
    const outline = items(readCourse(course));
    const found: string[] = [];
    if (JSON.stringify(book.map((i) => i.key)) !== JSON.stringify(outline.map((i) => i.key))) {
        found.push(
            `keys ${JSON.stringify(book.map((i) => i.key))} vs ${JSON.stringify(outline.map((i) => i.key))}`,
        );
    }
    book.forEach((today, index) => {
        const mine = outline[index];
        if (!mine) return;
        if (today.name !== mine.title) found.push(`title ${today.name} vs ${mine.title}`);
        if (mine.plan.mode === 'read' && today.orientation !== mine.plan.side) {
            found.push(`side of ${today.key}: ${today.orientation} vs ${mine.plan.side}`);
        }
    });
    return found;
}

const LEGACY_SEED = 2115;
const LEGACY_CASES = 400;

describe('I1 legacy keys', () => {
    it('gives the hand-built course its exact legacy keys and titles', () => {
        const course = handBuilt();
        expect(bookKeys(course)).toEqual(HAND_KEYS);
        expect(keys(course)).toEqual(HAND_KEYS);
        expect(items(readCourse(course)).map((i) => i.title)).toEqual(HAND_TITLES);
        expect(differencesFromBook(course)).toEqual([]);
    });

    it('matches courseBook on the overview fixtures', () => {
        expect(keys(polgarPart1)).toEqual(bookKeys(polgarPart1));
        expect(keys(polgarPart1)).toHaveLength(124);
        expect(keys(polgarPart1)[0]).toBe('course:STUDY/polgar-1/polgar-1-m0/0');
        expect(keys(cohortCourse)).toEqual(
            [1, 2, 3, 4, 5, 6].map((n) => `course:STUDY/study-master-games-1500-1600/m${n}/0`),
        );
        expect(differencesFromBook(polgarPart1)).toEqual([]);
        expect(differencesFromBook(cohortCourse)).toEqual([]);
    });

    it(`matches courseBook keys, titles and sides on ${LEGACY_CASES} random courses (seed ${LEGACY_SEED})`, () => {
        const rng = mulberry32(LEGACY_SEED);
        const found: string[] = [];
        let total = 0;
        for (let n = 0; n < LEGACY_CASES; n++) {
            const course = randomCourse(rng, n, LEGACY_PGNS);
            total += bookKeys(course).length;
            found.push(...differencesFromBook(course).map((d) => `course ${n}: ${d}`));
        }
        expect(found.slice(0, 5)).toEqual([]);
        expect(total).toBeGreaterThan(1000);
    });
});

describe('I2 opening and editing keeps every key', () => {
    it('keeps each key with its movetext through adoption and changes only the renamed title', () => {
        const raw = handBuilt();
        const plans = items(readCourse(raw)).map((i) => i.plan);
        const adopted = adopt(raw);
        expect(items(readCourse(adopted)).map((i) => i.plan)).toEqual(plans);

        const seal = sealer();
        const renamed = ok(
            adopted,
            seal({ type: 'renameItem', item: id(`${UUID}/1`), title: 'The Queen pawn' }),
        );
        const after = items(readCourse(renamed));
        expect(after.map((i) => i.key)).toEqual(HAND_KEYS);
        expect(after.map((i) => movetext(i.pgn))).toEqual(HAND_MOVES);
        expect(after.map((i) => i.title)).toEqual([
            'Games 1',
            'The Queen pawn',
            'Games 3',
            'No id 1',
            'No id 2',
            'Games',
            'Second',
        ]);
    });

    it('drops blanks on first adoption, preserves the input and leaves repeat adoptions unchanged', () => {
        const raw = handBuilt();
        const before = JSON.stringify(raw);
        const adopted = adopt(raw);
        expect(JSON.stringify(raw)).toBe(before);
        expect(adopt(adopted)).toEqual(adopted);
        expect(adopted.chapters?.[1].modules[0].pgns).toEqual([
            `[StudyKey "${UUID}/0"]\n[StudyTitle "Games 1"]\n\n1. e4 *`,
            `[StudyKey "${UUID}/1"]\n[StudyTitle "Games 2"]\n\n1. d4 *`,
            `[StudyKey "${UUID}/2"]\n[StudyTitle "Games 3"]\n\n1. c4 *`,
        ]);
        expect(adopted.chapters?.[1].modules[2].pgns).toEqual([
            '[StudyKey "c1-m2/0"]\n[StudyTitle "Games"]\n\n1. b3 *',
        ]);
    });
});

/** One board PGN includes item tags that the editor must ignore. */
const BOARD_PGNS = [
    '[Event "Board"]\n[StudyKey "evil/1"]\n[StudyMode "read"]\n[StudyTitle "x"]\n\n1. e4 { board } e5 *',
    '[Event "Board"]\n[Result "*"]\n\n1. d4 d5 2. c4 *',
    '1. Nf3 { [%cal Ge2e4] } *',
];

const NEW_GAMES: NewGame[] = [
    { pgn: '1. g4 *', settings: {} },
    { pgn: '[Event "Imported"]\n\n1. b4 *', title: 'Polish', settings: { mode: 'solve' } },
    {
        pgn: '[FEN "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1"]\n[SetUp "1"]\n\n1. Rd8# *',
        settings: { side: 'black' },
    },
];

interface Ctx {
    pick: <T>(list: readonly T[]) => T;
    rng: () => number;
    outline: CourseOutline;
    mint: ReturnType<typeof counterMint>;
    course: Course;
}

function anyItem({ pick, outline }: Ctx): ItemId {
    const all = items(outline).map((i) => i.id);
    return all.length && pick([true, true, true, true, false]) ? pick(all) : id('gone/1');
}

function anySection({ pick, outline }: Ctx): SectionId {
    const all = outline.sections.map((s) => s.id);
    return all.length && pick([true, true, true, true, false]) ? pick(all) : sid('gone');
}

function someItems(ctx: Ctx): ItemId[] {
    return Array.from({ length: 1 + Math.floor(ctx.rng() * 3) }, () => anyItem(ctx));
}

function placement(ctx: Ctx): { section: SectionId; before?: ItemId } {
    const target = anySection(ctx);
    const inSection = ctx.outline.sections.find((s) => s.id === target)?.items ?? [];
    const before = ctx.pick([
        undefined,
        inSection.length ? ctx.pick(inSection).id : undefined,
        anyItem(ctx),
    ]);
    return before ? { section: target, before } : { section: target };
}

const GENERATORS: Record<LoggedOp['type'], (ctx: Ctx) => LoggedOp> = {
    setCourseOrder: ({ course, outline }) => ({
        type: 'setCourseOrder',
        order: {
            courses: [`${course.type}/${course.id}`, 'STUDY/other'],
            sections: outline.sections.map(({ id, items }) => ({
                id: `0:${id}`,
                items: items.map((item) => `0:${item.id}`).reverse(),
            })),
        },
    }),
    setCourseSettings: (ctx) =>
        sealOp(
            {
                type: 'setCourseSettings',
                settings: ctx.pick([
                    { name: 'Renamed' },
                    { defaultMode: 'solve' as const },
                    { defaultMode: undefined },
                    { audience: 'editors' as const },
                    { audience: 'members' as const, allowExport: true },
                    { kind: 'tactics' as const },
                ]),
            },
            ctx.mint,
            ctx.course,
        ),
    setCourseAboutField: (ctx) => ({
        type: 'setCourseAboutField',
        field: { key: ctx.pick(COURSE_ABOUT_KEYS), hidden: true },
    }),
    setCourseAboutOrder: () => ({
        type: 'setCourseAboutOrder',
        keys: ['introduction', 'outcomes', 'steps', 'whenToCheck', 'references'],
    }),
    addSection: (ctx) => {
        const before = ctx.pick([undefined, anySection(ctx)]);
        return sealOp(
            before
                ? { type: 'addSection', name: 'New', before }
                : { type: 'addSection', name: 'New' },
            ctx.mint,
            ctx.course,
        );
    },
    setSectionMilestone: (ctx) => ({
        type: 'setSectionMilestone',
        section: anySection(ctx),
        milestone: { tasks: 'Collect examples.' },
    }),
    setSectionSettings: (ctx) => ({
        type: 'setSectionSettings',
        section: anySection(ctx),
        settings: ctx.pick([
            { description: 'Say "hi" [now] {50%} \\ to é' },
            { description: undefined },
            { defaultMode: 'memorize' as const },
            { defaultMode: undefined, offeredModes: [] },
            { offeredModes: ['read' as const, 'lesson' as const] },
        ]),
    }),
    setItemMilestone: (ctx) => ({
        type: 'setItemMilestone',
        item: anyItem(ctx),
        milestone: { description: 'Review.' },
    }),
    renameSection: (ctx) =>
        sealOp(
            { type: 'renameSection', section: anySection(ctx), name: 'Renamed' },
            ctx.mint,
            ctx.course,
        ),
    moveSection: (ctx) => {
        const before = ctx.pick([undefined, anySection(ctx)]);
        return sealOp(
            before
                ? { type: 'moveSection', section: anySection(ctx), before }
                : { type: 'moveSection', section: anySection(ctx) },
            ctx.mint,
            ctx.course,
        );
    },
    deleteSection: (ctx) =>
        sealOp({ type: 'deleteSection', section: anySection(ctx) }, ctx.mint, ctx.course),
    addItems: (ctx) =>
        sealOp(
            {
                type: 'addItems',
                to: placement(ctx),
                games: NEW_GAMES.slice(0, 1 + Math.floor(ctx.rng() * NEW_GAMES.length)),
                defaults: ctx.pick([
                    undefined,
                    { mode: 'lesson' as const },
                    { side: 'white' as const },
                ]),
                untitled: 'Chapter',
            },
            ctx.mint,
            ctx.course,
        ),
    moveItems: (ctx) =>
        sealOp(
            { type: 'moveItems', items: someItems(ctx), to: placement(ctx) },
            ctx.mint,
            ctx.course,
        ),
    deleteItems: (ctx) =>
        sealOp({ type: 'deleteItems', items: someItems(ctx) }, ctx.mint, ctx.course),
    renameItem: (ctx) =>
        sealOp(
            {
                type: 'renameItem',
                item: anyItem(ctx),
                title: ctx.pick(['Renamed', 'Zug – ♘f3 (see "note")', '']),
            },
            ctx.mint,
            ctx.course,
        ),
    setItemSettings: (ctx) =>
        sealOp(
            {
                type: 'setItemSettings',
                items: someItems(ctx),
                settings: ctx.pick([
                    { mode: 'lesson' as const },
                    { side: 'black' as const },
                    { mode: 'inherit' as const, side: 'auto' as const },
                ]),
            },
            ctx.mint,
            ctx.course,
        ),
    boardEdit: (ctx) => ({ type: 'boardEdit', item: anyItem(ctx), pgn: ctx.pick(BOARD_PGNS) }),
};

const OP_KINDS = Object.keys(GENERATORS) as LoggedOp['type'][];
const SINGLE_COURSE_OPS = OP_KINDS.filter((kind) => kind !== 'setCourseOrder');
const PROPERTY_SEED = 4;
const PROPERTY_COURSES = 300;
const PROPERTY_OPS = 30;
const REFUSALS = ['missingItem', 'missingSection', 'sectionLocked', 'invalid'];

interface Marked {
    marker?: number;
}

/**
 * Add a marker field to each chapter and module to check which fields survive an edit. Use unique
 * module IDs because repeated IDs make section IDs depend on position. See `walk`.
 */
function markedCourse(rng: () => number, n: number): Course {
    const course = randomCourse(rng, n, [...LEGACY_PGNS, ...PASTED_PGNS, ...ODD_PGNS]);
    let marker = 0;
    for (const chapter of course.chapters ?? []) {
        (chapter as Chapter & Marked).marker = ++marker;
        if (rng() < 0.05) delete (chapter as Partial<Chapter>).modules;
        for (const held of chapter.modules ?? []) (held as CourseModule & Marked).marker = ++marker;
    }
    return { ...course, extraCourse: { n } } as Course;
}

/** Hand-edited courses can contain repeated tags, a byte order mark or invalid PGN. */
const ODD_PGNS = [
    '[StudyKey "a"]\n[StudyKey "b"]\n\n1. a3 *',
    '[StudyTitle "T1"]\n[StudyTitle "T2"]\n[StudyMode "read"]\n[StudyMode "solve"]\n\n1. g3 *',
    '﻿[Event "bom"]\n\n1. e3 *',
    '[StudyMode "lesson"]\n[StudySide "black"]\n\n1. e4 e5 *',
    '[Event "a"]\n[White-Elo "1"] [StudySide "black"]\n\n1. e4 *',
    'garbage that is not pgn [[[ {{{',
];

/** List the item IDs the operation targets. */
function targets(op: LoggedOp): Set<string> {
    switch (op.type) {
        case 'moveItems':
        case 'deleteItems':
        case 'setItemSettings':
            return new Set(op.items);
        case 'renameItem':
        case 'setItemMilestone':
        case 'boardEdit':
            return new Set([op.item]);
        default:
            return new Set();
    }
}

/** Group the fields the operation must preserve by chapter or module marker. */
function others(course: Course, op: LoggedOp): Map<number, string> {
    const found = new Map<number, string>();
    for (const chapter of course.chapters ?? []) {
        const { modules, name, marker, ...rest } = chapter as Chapter & Marked;
        if (
            op.type === 'setSectionMilestone' &&
            (chapter.modules ?? []).find((m) => m.id)?.id === op.section
        ) {
            if ('description' in op.milestone) delete rest.milestoneDescription;
            if ('tasks' in op.milestone) delete rest.milestoneTasks;
        }
        const renamed = op.type === 'renameSection';
        if (marker) found.set(marker, JSON.stringify(renamed ? rest : { name, ...rest }));
        for (const held of modules ?? []) {
            const { pgns, marker: own, ...fields } = held as CourseModule & Marked;
            if (own) found.set(own, JSON.stringify(fields));
        }
    }
    return found;
}

/**
 * Report violations of I4 after one operation. Untargeted items keep their keys, titles, settings,
 * plans, exact PGNs and relative order within the section. The operation must change or delete
 * only what it specifies, preserve unknown fields and leave the result unchanged on replay.
 */
function checkStep(
    course: AdoptedCourse,
    op: LoggedOp,
    everSeen: Set<string>,
): { next: AdoptedCourse; problems: string[] } {
    const problems: string[] = [];
    const before = JSON.stringify(course);
    const result = applyOp(course, op);
    if (JSON.stringify(course) !== before) problems.push('the input was mutated');
    if (!result.ok) {
        if (!REFUSALS.includes(result.error.kind))
            problems.push(`refused with ${result.error.kind}`);
        return { next: course, problems };
    }
    const next = result.course;
    const prev = readCourse(course);
    const now = readCourse(next);
    const prevItems = new Map(
        prev.sections.flatMap((s) => s.items.map((i) => [i.id, { ...i, section: s.id }])),
    );
    const nowItems = new Map(
        now.sections.flatMap((s) => s.items.map((i) => [i.id, { ...i, section: s.id }])),
    );
    const named = targets(op);
    const moved = op.type === 'moveItems' ? named : new Set<string>();
    const gone = new Set<string>(
        op.type === 'deleteItems'
            ? named
            : op.type === 'deleteSection'
              ? (prev.sections.find((s) => s.id === op.section)?.items.map((i) => i.id) ?? [])
              : [],
    );
    const plansMayChange = op.type === 'setCourseSettings' && 'defaultMode' in op.settings;

    for (const [itemId, b] of prevItems) {
        const a = nowItems.get(itemId);
        if (gone.has(itemId)) {
            if (a) problems.push(`${itemId} survived its delete`);
            continue;
        }
        if (!a) {
            problems.push(`lost ${itemId}`);
            continue;
        }
        if (a.key !== b.key) problems.push(`${itemId} changed its key to ${a.key}`);
        const edited = named.has(itemId) && !moved.has(itemId);
        const title = op.type === 'renameItem' && edited ? op.title : b.title;
        if (a.title !== title) problems.push(`${itemId} title ${b.title} -> ${a.title}`);
        const settings =
            op.type === 'setItemSettings' && edited
                ? { ...b.settings, ...op.settings }
                : b.settings;
        if (JSON.stringify(a.settings) !== JSON.stringify(settings))
            problems.push(
                `${itemId} settings ${JSON.stringify(b.settings)} -> ${JSON.stringify(a.settings)}`,
            );
        const notes =
            op.type === 'setItemMilestone' && edited
                ? { description: '', tasks: '', ...b.milestone, ...op.milestone }
                : b.milestone;
        if (JSON.stringify(a.milestone) !== JSON.stringify(notes))
            problems.push(`${itemId} milestone changed unexpectedly`);
        const planFree =
            plansMayChange ||
            // An item follows the default of the section it moves to.
            moved.has(itemId) ||
            (op.type === 'setSectionSettings' && op.section === b.section) ||
            (edited && (op.type === 'setItemSettings' || op.type === 'boardEdit'));
        if (!planFree && JSON.stringify(a.plan) !== JSON.stringify(b.plan))
            problems.push(`${itemId} plan ${JSON.stringify(b.plan)} -> ${JSON.stringify(a.plan)}`);
        if (!edited && a.pgn !== b.pgn) problems.push(`${itemId} text changed`);
        if (edited && op.type === 'boardEdit' && movetext(a.pgn) !== movetext(op.pgn))
            problems.push(`${itemId} does not hold the board's moves`);
        if (edited && op.type !== 'boardEdit' && movetext(a.pgn) !== movetext(b.pgn))
            problems.push(`${itemId} movetext changed`);
        if (!moved.has(itemId) && a.section !== b.section)
            problems.push(`${itemId} changed section`);
    }
    for (const [itemId, a] of nowItems) {
        if (prevItems.has(itemId)) continue;
        if (op.type !== 'addItems' || !op.ids.includes(itemId))
            problems.push(`${itemId} appeared from nowhere`);
        if (everSeen.has(a.key)) problems.push(`${a.key} existed before`);
    }
    if (new Set([...nowItems.values()].map((i) => i.key)).size !== nowItems.size)
        problems.push('two items share a key');

    const stay = (outline: CourseOutline, section: SectionId) =>
        (outline.sections.find((s) => s.id === section)?.items ?? [])
            .map((i) => i.id)
            .filter((i) => prevItems.has(i) && nowItems.has(i) && !moved.has(i));
    const expectedSections = new Set(prev.sections.map((s) => s.id as string));
    if (op.type === 'deleteSection') expectedSections.delete(op.section);
    if (op.type === 'addSection') expectedSections.add(op.moduleId);
    if (
        JSON.stringify([...expectedSections].sort()) !==
        JSON.stringify(now.sections.map((s) => s.id).sort())
    )
        problems.push(
            `sections ${JSON.stringify(prev.sections.map((s) => s.id))} -> ${JSON.stringify(now.sections.map((s) => s.id))}`,
        );
    for (const s of prev.sections) {
        const after = now.sections.find((t) => t.id === s.id);
        if (!after) continue;
        if (JSON.stringify(stay(prev, s.id)) !== JSON.stringify(stay(now, s.id)))
            problems.push(`order in ${s.id} changed`);
        const notes =
            op.type === 'setSectionMilestone' && op.section === s.id
                ? { description: '', tasks: '', ...s.milestone, ...op.milestone }
                : s.milestone;
        if (JSON.stringify(after.milestone) !== JSON.stringify(notes))
            problems.push(`section ${s.id} milestone changed unexpectedly`);
        // Without a game, the course has nowhere to store section settings.
        const settings = (view: SectionSettings) =>
            JSON.stringify([view.description, view.defaultMode, view.offeredModes]);
        const wanted =
            op.type === 'setSectionSettings' && op.section === s.id ? { ...s, ...op.settings } : s;
        if (nowItems.size > 0 && settings(after) !== settings(wanted))
            problems.push(`section ${s.id} settings ${settings(wanted)} -> ${settings(after)}`);
        if (after.name !== s.name && !(op.type === 'renameSection' && op.section === s.id))
            problems.push(`section ${s.id} renamed`);
    }

    const unknownBefore = others(course, op);
    const unknownAfter = others(next, op);
    const deletedChapter =
        op.type === 'deleteSection'
            ? course.chapters?.find(
                  (chapter) => chapter.modules.find((m) => m.id)?.id === op.section,
              )
            : undefined;
    const deletedMarkers = new Set(
        deletedChapter
            ? [
                  (deletedChapter as unknown as Marked).marker,
                  ...(deletedChapter.modules ?? []).map((m) => (m as CourseModule & Marked).marker),
              ]
            : [],
    );
    for (const [marker, fields] of unknownBefore) {
        if (deletedMarkers.has(marker)) continue;
        if (unknownAfter.get(marker) !== fields)
            problems.push(`fields of marker ${marker} changed`);
    }
    if (
        JSON.stringify((next as unknown as Record<string, unknown>).extraCourse) !==
        JSON.stringify((course as unknown as Record<string, unknown>).extraCourse)
    )
        problems.push('an unknown course field changed');

    if (JSON.stringify(adopt(next)) !== JSON.stringify(next))
        problems.push('result is not adopted');
    const again = applyOp(next, op);
    if (!again.ok) problems.push(`repeat refused with ${again.error.kind}`);
    else if (JSON.stringify(again.course) !== JSON.stringify(next))
        problems.push('repeat changed it');
    return { next, problems };
}

describe('I4 an operation changes only what it names', () => {
    it(`holds for ${PROPERTY_COURSES} random courses x ${PROPERTY_OPS} random ops (seed ${PROPERTY_SEED})`, () => {
        const rng = mulberry32(PROPERTY_SEED);
        const pick = <T>(list: readonly T[]): T => list[Math.floor(rng() * list.length)];
        const failures: string[] = [];
        const applied: Record<string, number> = {};
        for (let n = 0; n < PROPERTY_COURSES && failures.length === 0; n++) {
            const raw = markedCourse(rng, n);
            const legacy = pairs(raw);
            let course = adopt(raw);
            if (JSON.stringify(pairs(course)) !== JSON.stringify(legacy)) {
                failures.push(
                    `course ${n}: adoption changed ${JSON.stringify(legacy)} to ${JSON.stringify(pairs(course))}`,
                );
            }
            const everSeen = new Set(legacy.map(([key]) => key));
            const mint = counterMint();
            // Exercise the group order on each resulting course without changing the seeded single-course cases.
            for (let step = 0; step <= PROPERTY_OPS && failures.length === 0; step++) {
                const kind = step === PROPERTY_OPS ? 'setCourseOrder' : pick(SINGLE_COURSE_OPS);
                const op = GENERATORS[kind]({
                    pick,
                    rng,
                    outline: readCourse(course),
                    mint,
                    course,
                });
                const { next, problems } = checkStep(course, op, everSeen);
                failures.push(
                    ...problems.map((p) => `course ${n} step ${step} ${JSON.stringify(op)}: ${p}`),
                );
                if (next !== course) applied[kind] = (applied[kind] ?? 0) + 1;
                course = next;
                for (const key of keys(course)) everSeen.add(key);
            }
        }
        expect(failures).toEqual([]);
        for (const kind of OP_KINDS) expect(applied[kind] ?? 0, kind).toBeGreaterThan(100);
    });
});

describe('I7 a PGN typed into the admin form cannot take over marks', () => {
    it('assigns a new key to an untagged PGN inserted first in an adopted module', () => {
        const seal = sealer();
        const saved = ok(
            adopt(handBuilt()),
            seal({ type: 'renameItem', item: id(`${UUID}/2`), title: 'English' }),
        );
        const typed = structuredClone(saved) as Course;
        typed.chapters?.[1].modules[0].pgns?.unshift('1. h4 *');

        const after = new Map(pairs(typed));
        for (const [key, text] of pairs(saved)) expect(after.get(key)).toBe(text);
        const fresh = [...after.keys()].filter((key) => !HAND_KEYS.includes(key));
        expect(fresh).toHaveLength(1);
        expect(fresh[0]).not.toBe(`course:OPENING/x/${UUID}/0`);
        expect(fresh[0]).toMatch(new RegExp(`^course:OPENING/x/${UUID}/x[0-9a-f]{8}$`));
        expect(after.get(fresh[0])).toBe('1. h4 *');
        expect(pairs(adopt(typed))).toEqual(pairs(typed));
    });
});

describe('I8 a pasted duplicate gets its own key', () => {
    it('keeps the original key on the first item and leaves both in place when other items move', () => {
        const seal = sealer();
        const adopted = adopt(handBuilt());
        const pasted = structuredClone(adopted) as Course;
        const original = pasted.chapters?.[1].modules[0].pgns?.[0] ?? '';
        pasted.chapters?.[2].modules[1].pgns?.push(original.replace('1. e4 *', '1. e4 c5 *'));

        const before = new Map(pairs(pasted));
        expect(before.get(`course:OPENING/x/${UUID}/0`)).toBe('1. e4 *');
        const duplicate = [...before].find(([, text]) => text === '1. e4 c5 *')?.[0];
        expect(duplicate).toBeDefined();
        expect(duplicate).not.toBe(`course:OPENING/x/${UUID}/0`);

        let course = adopt(pasted);
        const games = section(course, 'Games');
        course = ok(
            course,
            seal({ type: 'moveItems', items: [id('c2-m1/0')], to: { section: games } }),
        );
        const dupId = items(readCourse(course)).find((i) => i.key === duplicate)?.id;
        course = ok(
            course,
            seal({
                type: 'moveItems',
                items: [dupId ?? id('missing')],
                to: { section: games, before: id(`${UUID}/0`) },
            }),
        );
        const after = new Map(pairs(course));
        expect(after.get(`course:OPENING/x/${UUID}/0`)).toBe('1. e4 *');
        expect(after.get(duplicate ?? '')).toBe('1. e4 c5 *');
        expect(after.get('course:OPENING/x/c2-m1/0')).toBe('1. f4 *');
    });
});

const HASHED = (moduleKey: string) =>
    new RegExp(
        `^course:OPENING/x/${moduleKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/x[0-9a-f]{8}$`,
    );

/** Return the new keys after asserting that each old key still identifies the same text. */
function freshKeys(saved: Course, typed: Course): string[] {
    const after = new Map(pairs(typed));
    for (const [key, text] of pairs(saved)) expect(after.get(key)).toBe(text);
    return [...after.keys()].filter((key) => !pairs(saved).some(([old]) => old === key));
}

describe('I12 a foreign StudyKey does not adopt a module', () => {
    it('preserves legacy keys for other items in a module the editor never adopted', () => {
        for (const at of [0, 1, 3]) {
            const typed = handBuilt();
            typed.chapters?.[1].modules[0].pgns?.splice(at, 0, PASTED_PGNS[0]);
            const book = bookKeys(typed);
            const outline = keys(typed);
            expect(outline).toHaveLength(book.length);
            const pasted = outline.indexOf('course:OPENING/x/pasted/1');
            expect(pasted, `inserted at ${at}`).toBeGreaterThanOrEqual(0);
            expect(outline.filter((_, i) => i !== pasted)).toEqual(
                book.filter((_, i) => i !== pasted),
            );
        }
    });

    it('hashes an untagged PGN even at index 0 in an adopted legacy module', () => {
        const saved = adopt(handBuilt());
        for (const at of [0, 2]) {
            const typed = structuredClone(saved) as Course;
            typed.chapters?.[1].modules[0].pgns?.splice(at, 0, '1. h4 *');
            const fresh = freshKeys(saved, typed);
            expect(fresh, `inserted at ${at}`).toHaveLength(1);
            expect(fresh[0]).toMatch(HASHED(UUID));
        }
    });

    it('gives an untagged PGN a hashed key in a module emptied by moving all its items away', () => {
        const seal = sealer();
        const adopted = adopt(handBuilt());
        const saved = ok(
            adopted,
            seal({
                type: 'moveItems',
                items: [id(`${UUID}/0`), id(`${UUID}/1`), id(`${UUID}/2`)],
                to: { section: section(adopted, 'Second') },
            }),
        );
        expect(saved.chapters?.[1].modules[0].pgns).toEqual([]);
        const typed = structuredClone(saved) as Course;
        typed.chapters?.[1].modules[0].pgns?.push('1. h4 *');
        const fresh = freshKeys(saved, typed);
        expect(fresh).toHaveLength(1);
        expect(fresh[0]).toMatch(HASHED(UUID));
    });

    it('gives an untagged PGN in a section the editor created a hashed key', () => {
        const seal = sealer();
        const saved = ok(adopt(handBuilt()), seal({ type: 'addSection', name: 'New' }));
        const created = section(saved, 'New');
        const stamped = section(saved, 'Second');
        expect(created).toBe('module-1');
        for (const target of [created, stamped]) {
            const typed = structuredClone(saved) as Course;
            const holder = typed.chapters
                ?.flatMap((chapter) => chapter.modules)
                .find((m) => m.id === target);
            if (holder) holder.pgns = [...(holder.pgns ?? []), '1. h4 *'];
            const fresh = freshKeys(saved, typed);
            expect(fresh, target).toHaveLength(1);
            expect(fresh[0]).toMatch(HASHED(target));
        }
    });
});

describe('I14 itemsKeyed applies to the whole course', () => {
    it('sets itemsKeyed on adoption and nowhere else', () => {
        expect(handBuilt().itemsKeyed).toBeUndefined();
        expect(adopt(handBuilt()).itemsKeyed).toBe(true);
    });

    it('hashes PGNs added to an empty adopted module so later inserts cannot shift marks', () => {
        const seal = sealer();
        let course = adopt(stored([{ name: 'Games', modules: [mod({ id: UUID, pgns: [] })] }]));
        course = ok(
            course,
            seal({
                type: 'addItems',
                to: { section: sid(UUID) },
                games: [
                    { pgn: '1. e4 *', settings: {} },
                    { pgn: '1. d4 *', settings: {} },
                ],
                untitled: 'Game',
            }),
        );
        const typed = structuredClone(course) as Course;
        typed.chapters?.[0].modules[0].pgns?.push('1. c4 *');
        const [fresh] = freshKeys(course, typed);
        expect(fresh).toMatch(HASHED(UUID));
        const later = structuredClone(typed);
        later.chapters?.[0].modules[0].pgns?.splice(2, 0, '1. Nf3 *');
        expect(new Map(pairs(later)).get(fresh)).toBe('1. c4 *');

        const first = structuredClone(course) as Course;
        first.chapters?.[0].modules[0].pgns?.unshift('1. h4 *');
        expect(keys(first)[0]).toMatch(HASHED(UUID));
    });

    it('falls back to positional keys when an older server drops itemsKeyed', () => {
        const dropped = structuredClone(adopt(handBuilt())) as Course;
        delete dropped.itemsKeyed;
        dropped.chapters?.[1].modules[0].pgns?.push('1. h4 *');
        expect(keys(dropped).slice(0, 4)).toEqual([
            ...HAND_KEYS.slice(0, 3),
            `course:OPENING/x/${UUID}/3`,
        ]);
    });

    it('preserves the generated module ID', () => {
        const seal = sealer();
        const course = ok(adopt(handBuilt()), seal({ type: 'addSection', name: 'New' }));
        expect(course.chapters?.at(-1)?.modules[0].id).toBe('module-1');
        const raw = stored([
            { name: 'A', modules: [mod({ id: 's_legacy', pgns: ['1. e4 *', '1. d4 *'] })] },
        ]);
        expect(keys(raw)).toEqual(['course:OPENING/x/s_legacy/0', 'course:OPENING/x/s_legacy/1']);
    });
});

describe('I13 a module ID with characters unsafe in a tag', () => {
    const ODD = 'mod "a\\b" c';
    const raw = () =>
        stored([
            {
                name: 'One',
                modules: [
                    mod({ id: ODD, pgns: ['1. e4 *', '[Event "E"]\n\n1. d4 d5 *', '1. c4 *'] }),
                ],
            },
            { name: 'Two', modules: [mod({ id: 'two', pgns: ['1. f4 *'] })] },
        ]);

    it('keeps every key through adoption, a reorder and a move between sections', () => {
        const legacy = pairs(raw());
        expect(legacy.map(([key]) => key)).toEqual(bookKeys(raw()));
        expect(legacy[0][0]).toBe(`course:OPENING/x/${ODD}/0`);

        let course = adopt(raw());
        for (const pgn of course.chapters?.flatMap((c) => c.modules.flatMap((m) => m.pgns ?? [])) ??
            []) {
            expect(sans(new Chess({ pgn }))).toEqual(sans(new Chess({ pgn: movetext(pgn) })));
        }
        expect(new Map(pairs(course))).toEqual(new Map(legacy));

        const seal = sealer();
        course = ok(
            course,
            seal({
                type: 'moveItems',
                items: [id(`${ODD}/2`)],
                to: { section: sid(ODD), before: id(`${ODD}/0`) },
            }),
        );
        course = ok(
            course,
            seal({ type: 'moveItems', items: [id(`${ODD}/1`)], to: { section: sid('two') } }),
        );
        expect(readCourse(course).sections.map((s) => s.items.map((i) => movetext(i.pgn)))).toEqual(
            [
                ['1. c4 *', '1. e4 *'],
                ['1. f4 *', '1. d4 d5 *'],
            ],
        );
        expect(new Map(pairs(course))).toEqual(new Map(legacy));
        expect(adopt(course)).toEqual(course);
    });
});

describe('an item adopted with an empty title', () => {
    it('keeps it empty when its section is renamed or it moves', () => {
        const seal = sealer();
        let course = adopt(
            stored([
                { name: '', modules: [mod({ id: 'a', pgns: ['1. e4 *'] })] },
                { name: 'Games', modules: [mod({ id: 'b', pgns: ['1. d4 *', '1. c4 *'] })] },
            ]),
        );
        expect(items(readCourse(course)).map((i) => i.title)).toEqual(['', 'Games 1', 'Games 2']);
        course = ok(course, seal({ type: 'renameSection', section: sid('a'), name: 'Named' }));
        course = ok(
            course,
            seal({ type: 'moveItems', items: [id('a/0')], to: { section: sid('b') } }),
        );
        expect(items(readCourse(course)).map((i) => i.title)).toEqual(['Games 1', 'Games 2', '']);
        expect(adopt(course)).toEqual(course);
    });
});

describe('I9 moving a section preserves keys in modules without IDs', () => {
    it('keeps c0-m0 keys after the first section moves to the end', () => {
        const raw = stored([
            { name: 'First', modules: [mod({ pgns: ['1. a3 *', '1. b3 *', '1. c3 *'] })] },
            { name: 'Last', modules: [mod({ pgns: ['1. d3 *'] })] },
        ]);
        const legacy = pairs(raw);
        expect(legacy.map(([key]) => key)).toEqual([
            'course:OPENING/x/c0-m0/0',
            'course:OPENING/x/c0-m0/1',
            'course:OPENING/x/c0-m0/2',
            'course:OPENING/x/c1-m0/0',
        ]);
        const seal = sealer();
        let course = adopt(raw);
        const first = section(course, 'First');
        course = ok(course, seal({ type: 'moveSection', section: first }));
        expect(new Map(pairs(course))).toEqual(new Map(legacy));
        expect(readCourse(course).sections.map((s) => s.name)).toEqual(['Last', 'First']);

        course = ok(course, seal({ type: 'renameSection', section: first, name: 'Moved' }));
        expect(readCourse(course).sections.map((s) => s.name)).toEqual(['Last', 'Moved']);
    });
});

describe('I10 import always makes a new item', () => {
    it('keeps authored milestone instructions through PGN import and export', () => {
        const pgn =
            '[StudyTitle "King endings"]\n[StudyMilestoneDescription "Review the ending"]\n[StudyMilestoneTasks "Find the plan%0AName the threat"]\n\n1. e4 e5 *';
        const course = adopt(handBuilt());
        const { games } = readPgnImport(pgn);
        const added = ok(
            course,
            sealer()({
                type: 'addItems',
                to: { section: section(course, 'Games') },
                games,
                untitled: 'Chapter',
            }),
        );
        const exported = item(added, 'King endings');
        expect(readPgnImport(exported.pgn).games[0].milestone).toEqual({
            description: 'Review the ending',
            tasks: 'Find the plan\nName the threat',
        });
    });

    it('drops the id and copy tags of another course', () => {
        const text =
            '[Event "Copied"]\n[StudyKey "other-mod/4"]\n[StudyItem "course:STUDY/other/other-mod/4"]\n[StudyStamp "1700000000000"]\n\n1. e4 e5 *';
        const { games } = readPgnImport(text);
        expect(games).toHaveLength(1);
        const seal = sealer();
        const course = adopt(handBuilt());
        const result = applyOp(
            course,
            seal({
                type: 'addItems',
                to: { section: section(course, 'Games') },
                games,
                untitled: 'Chapter',
            }),
        );
        if (!result.ok) throw new Error(JSON.stringify(result.error));
        expect(result.created.items).toEqual(['new0000001']);
        const added = items(readCourse(result.course)).find((i) => i.id === 'new0000001');
        expect(added?.key).toBe('course:OPENING/x/new0000001');
        for (const old of [
            'other-mod/4',
            'course:STUDY/other',
            '1700000000000',
            'StudyItem',
            'StudyStamp',
        ]) {
            expect(added?.pgn).not.toContain(old);
        }
    });
});

describe('I11 a move between modules keeps title and side', () => {
    const POSITION = '[StudyMode "read"]\n[FEN "6k1/5ppp/8/8/8/8/5PPP/3R2K1 b - - 0 1"]\n\n*';
    const raw = () =>
        stored([
            {
                name: 'Black games',
                modules: [
                    mod({
                        id: 'black-mod',
                        name: 'Games',
                        boardOrientation: 'black',
                        pgns: ['1. e4 *', '1. d4 *', '[StudyMode "memorize"]\n\n1. c4 *'],
                    }),
                ],
            },
            {
                name: 'White games',
                modules: [
                    mod({
                        id: 'white-mod',
                        boardOrientation: 'white',
                        pgns: ['1. Nf3 *', POSITION],
                    }),
                ],
            },
        ]);

    it('uses legacy titles and sides before adoption', () => {
        const outline = items(readCourse(raw()));
        expect(outline.map((i) => [i.title, i.plan.mode, i.plan.side])).toEqual([
            ['Games 1', 'read', 'black'],
            ['Games 2', 'read', 'black'],
            ['Games 3', 'memorize', 'white'],
            ['White games 1', 'read', 'white'],
            ['White games 2', 'read', 'white'],
        ]);
    });

    it('keeps title and side wherever an adopted item goes', () => {
        const seal = sealer();
        let course = adopt(raw());
        course = ok(
            course,
            seal({
                type: 'moveItems',
                items: [id('black-mod/1'), id('black-mod/2')],
                to: { section: sid('white-mod') },
            }),
        );
        course = ok(
            course,
            seal({
                type: 'moveItems',
                items: [id('white-mod/0'), id('white-mod/1')],
                to: { section: sid('black-mod') },
            }),
        );
        const byId = new Map(items(readCourse(course)).map((i) => [i.id, i]));
        expect(byId.get(id('black-mod/1'))?.title).toBe('Games 2');
        expect(byId.get(id('black-mod/1'))?.plan).toEqual({ mode: 'read', side: 'black' });
        expect(byId.get(id('black-mod/2'))?.plan).toEqual({ mode: 'memorize', side: 'white' });
        expect(byId.get(id('white-mod/0'))?.plan).toEqual({ mode: 'read', side: 'white' });
        expect(byId.get(id('white-mod/1'))?.plan).toEqual({ mode: 'read', side: 'white' });
        expect(readCourse(course).sections.map((s) => s.items.map((i) => i.id))).toEqual([
            ['black-mod/0', 'white-mod/0', 'white-mod/1'],
            ['black-mod/1', 'black-mod/2'],
        ]);
    });
});

/** A PGN of exactly `bytes` ASCII bytes that already states its key and title. */
function sizedPgn(key: string, title: string, bytes: number): string {
    const head = `[StudyKey "${key}"]\n[StudyTitle "${title}"]\n\n{`;
    return `${head}${'a'.repeat(bytes - head.length - 3)}} *`;
}

describe('S1 course size and largest items after an edit exceeds the limit', () => {
    function nearLimit(): AdoptedCourse {
        const big = (filler: number) =>
            stored([
                {
                    name: 'Big',
                    modules: [
                        mod({
                            id: 'big',
                            pgns: [
                                sizedPgn('big/a', 'Big A', 150_000),
                                sizedPgn('big/b', 'Big B', 120_000),
                                sizedPgn('big/c', 'Big C', 100_000),
                                sizedPgn('big/d', 'Filler', 1_000 + filler),
                            ],
                        }),
                    ],
                },
            ]);
        const gap = COURSE_BYTE_LIMIT - 1_000 - storedBytes(adopt(big(0)));
        return adopt(big(gap));
    }

    it('counts the stored course mode and each section note against the size limit', () => {
        const before = nearLimit();
        const mode = ok(before, {
            type: 'setCourseSettings',
            settings: { milestoneMode: 'section' },
        });
        expect(storedBytes(mode) - storedBytes(before)).toBe(
            'milestoneMode'.length + 'section'.length + 'milestoneCount'.length + 2,
        );
        const notes = { description: '♞'.repeat(500), tasks: '♞'.repeat(500) };
        const after = ok(mode, {
            type: 'setSectionMilestone',
            section: sid('big'),
            milestone: notes,
        });
        expect(storedBytes(after) - storedBytes(mode)).toBe(
            'milestoneDescription'.length + 'milestoneTasks'.length + 3000 + 2,
        );
        expect(readCourse(after).size.bytes).toBeGreaterThan(COURSE_BYTE_LIMIT);
    });

    it('measures the oversized result, reports the three largest items and preserves the input', () => {
        const course = nearLimit();
        expect(storedBytes(course)).toBe(COURSE_BYTE_LIMIT - 1_000);
        const before = JSON.stringify(course);
        const seal = sealer();
        const result = applyOp(
            course,
            seal({
                type: 'addItems',
                to: { section: sid('big') },
                games: [{ pgn: `{${'b'.repeat(5_000)}} *`, title: 'Five KB', settings: {} }],
                untitled: 'Chapter',
            }),
        );
        if (!result.ok) throw new Error(JSON.stringify(result.error));
        expect(JSON.stringify(course)).toBe(before);
        expect(storedBytes(result.course)).toBeGreaterThan(COURSE_BYTE_LIMIT);
        expect(storedBytes(result.course) - storedBytes(course)).toBeGreaterThan(5_000);
        expect(largestItems(result.course, 3)).toEqual([
            { item: 'big/a', title: 'Big A', bytes: 150_000 },
            { item: 'big/b', title: 'Big B', bytes: 120_000 },
            { item: 'big/c', title: 'Big C', bytes: 100_000 },
        ]);
    });
});

describe('S2 storedBytes against the Go marshaller', () => {
    it('matches the size measured by Go or exceeds it by at most 2 percent', () => {
        expect(Object.keys(GOLDEN_SIZES).sort()).toEqual(SIZE_FIXTURES.map((f) => f.name).sort());
        for (const { name, course } of SIZE_FIXTURES) {
            // The Go test stores each fixture with the 16 hex digits of CourseRevision.
            const measured = storedBytes({
                ...(course as Course),
                revision: '0123456789abcdef',
            });
            const golden = GOLDEN_SIZES[name as keyof typeof GOLDEN_SIZES];
            expect(measured, name).toBeGreaterThanOrEqual(golden);
            expect(measured, name).toBeLessThanOrEqual(golden * 1.02);
        }
    });
});

describe('storedBytes', () => {
    it('counts the bytes the Go struct writes under DynamoDB sizing rules', () => {
        const course = stored(
            [
                {
                    name: 'Ch',
                    modules: [
                        mod({
                            id: 'm',
                            type: CourseModuleType.PgnViewer,
                            pgns: ['1. e4 *'],
                            boardOrientation: 'white',
                        }),
                    ],
                },
            ],
            { type: 'STUDY', id: 'c1', name: 'N', status: 'DRAFT', allowExport: false },
        );
        // Worked by hand: 9 type, 4 id, 6 owner, 17 ownerDisplayName, 9 stripeId, 5 name,
        // 12 description, 14 whatsIncluded, 9 color, 10 cohorts, 12 cohortRange,
        // 25 includedWithSubscription, 22 availableForFreeUsers, 16 purchaseOptions,
        // 190 chapters, 11 status. allowExport false is omitted.
        expect(storedBytes(course)).toBe(371);
        expect(storedBytes({ ...course, offeredModes: [] })).toBe(386);
        expect(storedBytes({ ...course, offeredModes: ['solve'] })).toBe(392);
        expect(storedBytes({ ...course, futureField: 'x'.repeat(100) } as Course)).toBe(371);
    });

    it('counts a multi-byte character by its UTF-8 bytes', () => {
        const ascii = stored([], { name: 'Na' });
        const umlaut = stored([], { name: 'Nä' });
        expect(storedBytes(umlaut) - storedBytes(ascii)).toBe(1);
    });
});

describe('readCourse', () => {
    it('round-trips the questions, order and visibility and counts them in the saved course', () => {
        const seal = sealer();
        const original = adopt(stored([], { kind: 'endgame', coverUrl: '/covers/one.png' }));
        const fields: CourseAbout = [
            { key: 'introduction', text: ' Study king endings. ' },
            { key: 'references', title: 'Reading', hidden: true },
            { key: 'outcomes', outcomes: ['Hold the opposition'] },
            { key: 'whenToCheck' },
            { key: 'steps' },
        ];
        let saved = ok(
            original,
            seal({ type: 'setCourseAboutOrder', keys: fields.map((f) => f.key) }),
        );
        for (const field of fields) saved = ok(saved, seal({ type: 'setCourseAboutField', field }));
        expect(readCourse(saved).settings.about).toEqual([
            { key: 'introduction', text: 'Study king endings.' },
            { key: 'references', title: 'Reading', hidden: true },
            { key: 'outcomes', outcomes: ['Hold the opposition'] },
            { key: 'whenToCheck' },
            { key: 'steps' },
        ]);
        expect(storedBytes(saved)).toBeGreaterThan(storedBytes(original));
        let cleared = ok(
            saved,
            seal({ type: 'setCourseAboutOrder', keys: [...COURSE_ABOUT_KEYS] }),
        );
        for (const key of COURSE_ABOUT_KEYS) {
            cleared = ok(cleared, seal({ type: 'setCourseAboutField', field: { key } }));
        }
        expect(cleared.about).toEqual([]);
        expect(readCourse(cleared).settings.about).toBeUndefined();
        expect(cleared.coverUrl).toBe('/covers/one.png');
    });

    it('keeps each recognized offered mode once when reading stored settings', () => {
        const course = stored([], { offeredModes: ['solve', 'unknown', 'book', 'read', 'solve'] });
        expect(readCourse(course).settings.offeredModes).toEqual(['read', 'solve', 'book']);
    });

    it('reads settings from the stored fields and parses the new ones', () => {
        const outline = readCourse(
            stored([], { status: 'DRAFT', defaultMode: 'solve', kind: 'bogus', type: 'MEMBER' }),
        );
        expect(outline.settings).toEqual({
            name: 'Course',
            audience: 'editors',
            allowExport: false,
            defaultMode: 'solve',
        });
        expect(outline.family).toBe('personal');
        expect(outline.ref).toEqual({ type: 'MEMBER', id: 'x' });
        const publishedCourse = stored([], { kind: 'tactics', allowExport: true });
        const published = readCourse(publishedCourse);
        expect(published.settings).toEqual({
            name: 'Course',
            audience: 'members',
            allowExport: true,
            kind: 'tactics',
        });
        expect(published.family).toBe('dojo');
        expect(published.size).toEqual({ bytes: storedBytes(publishedCourse), limit: 400_000 });
    });

    it('names sections by their first module id and locks those with other content', () => {
        const outline = readCourse(handBuilt());
        expect(outline.sections.map((s) => [s.id, s.name, s.locked, s.items.length])).toEqual([
            ['video-only', 'Empty chapter', true, 0],
            [UUID, 'Games', false, 6],
            ['c2', 'Second', false, 1],
        ]);
    });

    it.each([undefined, 'read', 'solve', 'memorize', 'lesson', 'book'])(
        'uses the stored mode or course default %s for chapters without moves',
        (defaultMode) => {
            const modes = ['inherit', 'read', 'solve', 'memorize', 'lesson', 'book'];
            const pgns = modes.map(
                (mode) =>
                    (mode === 'inherit' ? '' : `[StudyMode "${mode}"]\n\n`) +
                    '{ Try 1. e4 here. } *',
            );
            const raw = stored(
                [{ name: 'Intro', modules: [mod({ pgns, boardOrientation: 'black' })] }],
                { defaultMode },
            );
            for (const course of [raw, adopt(raw)]) {
                const views = items(readCourse(course));
                expect(views.map((view) => view.settings.mode)).toEqual(modes);
                for (const view of views) {
                    const mode =
                        view.settings.mode === 'inherit'
                            ? (defaultMode ?? 'read')
                            : view.settings.mode;
                    expect(view.plan).toEqual({
                        mode,
                        side: mode === 'read' || mode === 'book' ? 'black' : 'white',
                    });
                }
            }
        },
    );

    it('keeps positions without moves and tagged or inherited Book games editable', () => {
        const raw = stored([
            {
                name: 'Games',
                modules: [
                    mod({
                        id: 'm',
                        boardOrientation: 'black',
                        pgns: [
                            '[StudyMode "lesson"]\n[FEN "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1"]\n\n*',
                            '[SetUp "1"]\n\n*',
                            '1. e4 *',
                            '{ A comment about 1. d4 } 1. Nf3 *',
                        ],
                    }),
                ],
            },
        ]);
        const before = adopt(raw);
        const withTag = ok(
            before,
            sealer(before)({
                type: 'setItemSettings',
                items: [id('m/3')],
                settings: { mode: 'book' },
            }),
        );
        const after = ok(
            withTag,
            sealer(withTag)({
                type: 'setCourseSettings',
                settings: { defaultMode: 'book' },
            }),
        );
        const outline = readCourse(after);
        expect(outline.settings.defaultMode).toBe('book');
        const views = items(outline);
        expect(views.map((view) => view.plan)).toEqual([
            { mode: 'lesson', side: 'white' },
            { mode: 'book', side: 'white' },
            { mode: 'book', side: 'black' },
            { mode: 'book', side: 'black' },
        ]);
        expect(views[2].settings.mode).toBe('inherit');
        expect(views[3].pgn).toContain('[StudyMode "book"]');
        expect(views[3].settings.mode).toBe('book');
    });

    it('uses the default mode for items without a mode', () => {
        const course = stored(
            [
                {
                    name: 'A',
                    modules: [mod({ id: 'a', pgns: ['1. e4 *', '[StudyMode "read"]\n\n1. d4 *'] })],
                },
            ],
            {
                defaultMode: 'solve',
            },
        );
        expect(items(readCourse(course)).map((i) => [i.settings.mode, i.plan.mode])).toEqual([
            ['inherit', 'solve'],
            ['read', 'read'],
        ]);
    });
});

/** Two sections with PGNs in two modules, a locked video section and a section without a PGN module. */
function layout(): AdoptedCourse {
    return adopt(
        stored([
            {
                name: 'Openings',
                modules: [
                    mod({ id: 'A', name: 'Openings', pgns: ['1. e4 *', '1. d4 *'] }),
                    mod({
                        id: 'B',
                        name: 'More',
                        type: CourseModuleType.ModelGames,
                        pgns: ['1. c4 *'],
                    }),
                ],
            },
            {
                name: 'Videos',
                modules: [
                    mod({
                        id: 'V',
                        type: CourseModuleType.Video,
                        videoUrls: ['https://example.com/v'],
                    }),
                ],
            },
            {
                name: 'Empty',
                modules: [mod({ id: 'E', type: CourseModuleType.Video, videoUrls: [''] })],
            },
        ]),
    );
}

function pgnsOf(course: Course): string[][][] {
    return (course.chapters ?? []).map((chapter) =>
        chapter.modules.map((m) => (m.pgns ?? []).map(movetext)),
    );
}

describe('applyOp placement', () => {
    it('adds into the module of `before`, after the last item, or into a new PGN module', () => {
        const seal = sealer();
        let course = layout();
        course = ok(
            course,
            seal({
                type: 'addItems',
                to: { section: sid('A'), before: id('A/1') },
                games: [{ pgn: '1. g4 *', settings: {} }],
                defaults: { mode: 'solve' },
                untitled: 'Chapter',
            }),
        );
        course = ok(
            course,
            seal({
                type: 'addItems',
                to: { section: sid('A') },
                games: [{ pgn: '1. b4 *', title: 'Polish', settings: { mode: 'read' } }],
                defaults: { mode: 'solve' },
                untitled: 'Chapter',
            }),
        );
        course = ok(
            course,
            seal({
                type: 'addItems',
                to: { section: sid('E') },
                games: [{ pgn: '1. a4 *', settings: {} }],
                untitled: 'Item',
            }),
        );
        expect(pgnsOf(course)).toEqual([
            [
                ['1. e4 *', '1. g4 *', '1. d4 *'],
                ['1. c4 *', '1. b4 *'],
            ],
            [[]],
            [[], ['1. a4 *']],
        ]);
        expect(course.chapters?.[0].modules[0].pgns?.[1]).toBe(
            '[StudyKey "new0000001"]\n[StudyTitle "Chapter 2"]\n[StudyMode "solve"]\n\n1. g4 *',
        );
        expect(course.chapters?.[0].modules[1].pgns?.[1]).toBe(
            '[StudyKey "new0000002"]\n[StudyTitle "Polish"]\n[StudyMode "read"]\n\n1. b4 *',
        );
        expect(course.chapters?.[2].modules[1]).toMatchObject({
            id: 'module-3',
            type: 'PGN_VIEWER',
        });
        expect(readCourse(course).sections.map((s) => s.id)).toEqual(['A', 'V', 'E']);
        expect(item(course, 'Item 1').id).toBe('new0000003');
    });

    it('moves items in reading order and replaces a moved anchor with the next unmoved item', () => {
        const seal = sealer();
        const course = layout();
        const intoNext = ok(
            course,
            seal({
                type: 'moveItems',
                items: [id('A/1'), id('A/0')],
                to: { section: sid('A'), before: id('A/0') },
            }),
        );
        expect(pgnsOf(intoNext)[0]).toEqual([[], ['1. e4 *', '1. d4 *', '1. c4 *']]);
        const moved = ok(
            course,
            seal({
                type: 'moveItems',
                items: [id('B/0'), id('A/0')],
                to: { section: sid('A'), before: id('A/1') },
            }),
        );
        expect(pgnsOf(moved)[0]).toEqual([['1. e4 *', '1. c4 *', '1. d4 *'], []]);
        expect(moved.chapters?.[0].modules).toHaveLength(2);
    });

    it('keeps the draft item tags when saving board moves', () => {
        const seal = sealer();
        const course = ok(
            layout(),
            seal({ type: 'setItemSettings', items: [id('A/0')], settings: { mode: 'lesson' } }),
        );
        const edited = ok(course, { type: 'boardEdit', item: id('A/0'), pgn: BOARD_PGNS[0] });
        const view = items(readCourse(edited))[0];
        expect(view).toMatchObject({
            id: 'A/0',
            title: 'Openings 1',
            settings: { mode: 'lesson', side: 'auto' },
        });
        expect(movetext(view.pgn)).toBe('1. e4 { board } e5 *');
        expect(view.pgn).toContain('[Event "Board"]');
        expect(view.pgn).not.toContain('evil/1');
    });
});

describe('applyOp refusals', () => {
    it('names a missing target, ignores missing ids among present ones, and keeps locked sections', () => {
        const seal = sealer();
        const course = layout();
        expect(
            applyOp(course, seal({ type: 'renameItem', item: id('gone/1'), title: 'x' })),
        ).toEqual({
            ok: false,
            error: { kind: 'missingItem', item: 'gone/1' },
        });
        expect(
            applyOp(
                course,
                seal({
                    type: 'setItemSettings',
                    items: [id('gone/1'), id('gone/2')],
                    settings: { mode: 'solve' },
                }),
            ),
        ).toEqual({
            ok: false,
            error: { kind: 'missingItem', item: 'gone/1' },
        });
        expect(
            applyOp(
                course,
                seal({ type: 'moveItems', items: [id('A/0')], to: { section: sid('gone') } }),
            ),
        ).toEqual({
            ok: false,
            error: { kind: 'missingSection', section: 'gone' },
        });
        expect(applyOp(course, seal({ type: 'deleteSection', section: sid('V') }))).toEqual({
            ok: false,
            error: { kind: 'sectionLocked', section: 'V' },
        });
        const partly = ok(
            course,
            seal({
                type: 'setItemSettings',
                items: [id('gone/1'), id('A/1')],
                settings: { mode: 'solve' },
            }),
        );
        expect(item(partly, 'Openings 2').settings.mode).toBe('solve');
        expect(ok(course, seal({ type: 'deleteItems', items: [id('gone/1')] }))).toEqual(course);
    });

    it('maps the audience to status and removes a cleared default mode', () => {
        const seal = sealer();
        const course = layout();
        const draft = ok(
            course,
            seal({
                type: 'setCourseSettings',
                settings: { audience: 'editors', defaultMode: 'solve', kind: 'tactics' },
            }),
        );
        expect(draft).toMatchObject({ status: 'DRAFT', defaultMode: 'solve', kind: 'tactics' });
        const open = ok(
            draft,
            seal({
                type: 'setCourseSettings',
                settings: { audience: 'members', defaultMode: undefined },
            }),
        );
        expect(open.status).toBe('PUBLISHED');
        expect('defaultMode' in open).toBe(false);
        expect(
            ok(course, seal({ type: 'setCourseSettings', settings: { audience: 'members' } }))
                .status,
        ).toBe('PUBLISHED');
    });

    it('stores the status the server reads for a Dojo course without one, and none for a member course', () => {
        const study = { ...handBuilt(), status: undefined };
        const member = { ...handBuilt(), type: CourseType.Member, status: undefined };

        expect(adopt(study).status).toBe('PUBLISHED');
        expect(adopt(member).status).toBeUndefined();
    });
});

/** Include one sealed operation per kind for `layout()`. A missing kind fails the build. */
function oneOfEach(): Record<LoggedOp['type'], LoggedOp> {
    const seal = sealer();
    return {
        setCourseOrder: seal({
            type: 'setCourseOrder',
            order: {
                courses: ['OPENING/x', 'STUDY/other'],
                sections: [{ id: '0:A', items: ['0:A/1', '0:A/0'] }],
            },
        }),
        setCourseSettings: seal({
            type: 'setCourseSettings',
            settings: { name: 'New name', audience: 'editors' },
        }),
        setCourseAboutField: seal({
            type: 'setCourseAboutField',
            field: { key: 'introduction', text: 'Start here.' },
        }),
        setCourseAboutOrder: seal({
            type: 'setCourseAboutOrder',
            keys: ['introduction', 'references', 'steps', 'outcomes', 'whenToCheck'],
        }),
        setItemMilestone: seal({
            type: 'setItemMilestone',
            item: id('A/0'),
            milestone: { description: 'Evaluate.' },
        }),
        setSectionMilestone: seal({
            type: 'setSectionMilestone',
            section: sid('A'),
            milestone: { tasks: 'Annotate.' },
        }),
        setSectionSettings: seal({
            type: 'setSectionSettings',
            section: sid('A'),
            settings: { description: 'Start here.', defaultMode: 'solve', offeredModes: [] },
        }),
        addSection: seal({ type: 'addSection', name: 'Added', before: sid('V') }),
        renameSection: seal({ type: 'renameSection', section: sid('A'), name: 'Renamed' }),
        moveSection: seal({ type: 'moveSection', section: sid('E'), before: sid('A') }),
        deleteSection: seal({ type: 'deleteSection', section: sid('E') }),
        addItems: seal({
            type: 'addItems',
            to: { section: sid('A') },
            games: NEW_GAMES,
            untitled: 'Chapter',
        }),
        moveItems: seal({ type: 'moveItems', items: [id('A/0')], to: { section: sid('E') } }),
        deleteItems: seal({ type: 'deleteItems', items: [id('A/1')] }),
        renameItem: seal({ type: 'renameItem', item: id('B/0'), title: 'English' }),
        setItemSettings: seal({
            type: 'setItemSettings',
            items: [id('A/0'), id('B/0')],
            settings: { mode: 'memorize', side: 'black' },
        }),
        boardEdit: { type: 'boardEdit', item: id('A/0'), pgn: BOARD_PGNS[1] },
    };
}

describe('every op is safe to repeat', () => {
    for (const [kind, op] of Object.entries(oneOfEach())) {
        it(`${kind} applied twice equals ${kind} applied once`, () => {
            const once = ok(layout(), op);
            expect(once).not.toEqual(layout());
            expect(ok(once, op)).toEqual(once);
        });
    }
});

describe('fields the editor does not name', () => {
    function annotated(): AdoptedCourse {
        const course = structuredClone(layout()) as unknown as Course & Record<string, unknown>;
        course.futureField = { nested: [1, 2] };
        course.imageUrl = 'https://example.com/i.png';
        course.purchaseOptions = [
            { name: 'Buy', fullPrice: 500, currentPrice: 0, courseIds: ['a'] } as never,
        ];
        const chapter = course.chapters?.[0] as Chapter & Record<string, unknown>;
        chapter.thumbnailFen = '8/8/8/8/8/8/8/8 w - - 0 1';
        chapter.thumbnailOrientation = 'black';
        const held = chapter.modules[1] as CourseModule & Record<string, unknown>;
        held.extra = 'keep';
        held.positions = [
            { title: 'Spar', fen: 'x', limitSeconds: 60, incrementSeconds: 0, result: '' },
        ];
        held.videoUrls = ['https://example.com/v2'];
        return adopt(course);
    }

    for (const [kind, op] of Object.entries(oneOfEach())) {
        it(`survive ${kind}`, () => {
            const after = ok(annotated(), op) as AdoptedCourse & Record<string, unknown>;
            expect(after.futureField).toEqual({ nested: [1, 2] });
            expect(after.imageUrl).toBe('https://example.com/i.png');
            expect(after.purchaseOptions).toEqual([
                { name: 'Buy', fullPrice: 500, currentPrice: 0, courseIds: ['a'] },
            ]);
            const chapter = after.chapters?.find((c) => c.modules.some((m) => m.id === 'B'));
            expect(chapter).toMatchObject({
                thumbnailFen: '8/8/8/8/8/8/8/8 w - - 0 1',
                thumbnailOrientation: 'black',
            });
            expect(chapter?.modules.find((m) => m.id === 'B')).toMatchObject({
                extra: 'keep',
                positions: [
                    { title: 'Spar', fen: 'x', limitSeconds: 60, incrementSeconds: 0, result: '' },
                ],
                videoUrls: ['https://example.com/v2'],
                coach: '',
                description: '',
            });
        });
    }
});

describe('sealOp', () => {
    it('assigns IDs to operations that create items or sections and preserves other operations', () => {
        const seal = sealer();
        expect(
            seal({
                type: 'addItems',
                to: { section: sid('A') },
                games: NEW_GAMES.slice(0, 2),
                untitled: 'C',
            }),
        ).toMatchObject({
            ids: ['new0000001', 'new0000002'],
            moduleId: 'module-1',
        });
        expect(seal({ type: 'addSection', name: 'S' })).toMatchObject({ moduleId: 'module-2' });
        expect(
            seal({ type: 'moveItems', items: [id('A/0')], to: { section: sid('A') } }),
        ).toMatchObject({ moduleId: 'module-3' });
        const rename: EditOp = { type: 'renameItem', item: id('A/0'), title: 'T' };
        expect(seal(rename)).toEqual(rename);
    });

    it('seals the complete chapter a section delete would remove', () => {
        const course = adopt(handBuilt());
        const chapter = course.chapters?.[1];
        expect(chapter?.name).toBe('Games');

        expect(sealer(course)({ type: 'deleteSection', section: sid(UUID) })).toEqual({
            type: 'deleteSection',
            section: UUID,
            expected: chapter,
        });
    });
});

describe('rebase', () => {
    it('merges a new chapter side when the other author only adopted its legacy orientation', () => {
        const base = stored([
            {
                name: 'Games',
                modules: [mod({ id: 'M', boardOrientation: 'black', pgns: ['1. e4 *'] })],
            },
        ]);
        const theirs = adopt(base);
        const target = id('M/0');
        expect(readCourse(theirs).sections[0].items[0].settings.side).toBe('black');
        const side = sealer(theirs)({
            type: 'setItemSettings',
            items: [target],
            settings: { side: 'white' },
        });

        const result = rebase(base, theirs, [side]);

        expect(result.report).toEqual({ skipped: [], overwritten: [] });
        expect(readCourse(result.course).sections[0].items[0].settings.side).toBe('white');
    });

    it('reports only fields whose saved value differs from the final replayed value', () => {
        const base = layout();
        const seal = sealer(base);
        const target = id('A/0');
        const theirs = ok(
            ok(base, seal({ type: 'renameItem', item: target, title: 'Published title' })),
            seal({
                type: 'setItemSettings',
                items: [target],
                settings: { side: 'black', mode: 'lesson' },
            }),
        );
        const { report } = rebase(base, theirs, [
            seal({ type: 'renameItem', item: target, title: 'Temporary title' }),
            seal({
                type: 'setItemSettings',
                items: [target],
                settings: { mode: 'solve', side: 'white' },
            }),
            seal({ type: 'renameItem', item: target, title: 'Published title' }),
            seal({ type: 'setItemSettings', items: [target], settings: { mode: 'lesson' } }),
        ]);

        expect(report).toEqual({
            skipped: [],
            overwritten: [],
            overwrittenFields: [{ item: 'A/0', field: 'side', title: 'Published title' }],
        });
    });

    it("changes and clears one chapter's offered modes without touching its siblings", () => {
        const base = layout();
        const seal = sealer(base);
        const target = id('A/0');
        const set = (course: AdoptedCourse, settings: Partial<ItemSettings>) =>
            ok(course, seal({ type: 'setItemSettings', items: [target], settings }));
        const offered = (course: Course) =>
            items(readCourse(course)).map((i) => i.settings.offeredModes);

        const own = set(set(base, { offeredModes: [] }), { mode: 'book' });
        expect(offered(own)).toEqual([[], undefined, undefined]);
        const pgns = (course: Course) => items(readCourse(course)).map((i) => i.pgn);
        expect(pgns(own).slice(1)).toEqual(pgns(base).slice(1));

        const board = ok(own, { type: 'boardEdit', item: target, pgn: '1. e4 e5 *' });
        expect(offered(board)).toEqual([[], undefined, undefined]);
        const cleared = set(own, { mode: 'inherit', offeredModes: undefined });
        expect(cleared).toEqual(base);
    });

    it('imports offered modes from the game before the dialog defaults', () => {
        const course = layout();
        const op = sealer(course)({
            type: 'addItems',
            to: { section: section(course, 'Openings') },
            games: [
                { pgn: '1. b3 *', title: 'Own', settings: { offeredModes: [] } },
                { pgn: '1. g3 *', title: 'Default', settings: {} },
            ],
            defaults: { offeredModes: ['book'] },
            untitled: 'Game',
        });
        const next = ok(course, op);
        expect(item(next, 'Own').settings.offeredModes).toEqual([]);
        expect(item(next, 'Default').settings.offeredModes).toEqual(['book']);
    });

    it('reports an offered modes overwrite as a mode change and merges separate settings', () => {
        const base = layout();
        const seal = sealer(base);
        const target = id('A/0');
        const change = (settings: Partial<ItemSettings>) =>
            seal({ type: 'setItemSettings', items: [target], settings });
        const theirs = ok(base, change({ offeredModes: ['read'] }));

        const merged = rebase(base, theirs, [change({ mode: 'solve' })]);
        expect(merged.report).toEqual({ skipped: [], overwritten: [] });
        expect(readCourse(merged.course).sections[0].items[0].settings).toEqual({
            mode: 'solve',
            side: 'auto',
            offeredModes: ['read'],
        });
        expect(rebase(base, theirs, [change({ offeredModes: [] })]).report).toMatchObject({
            overwrittenFields: [{ item: 'A/0', field: 'mode' }],
        });
    });

    it('keeps a chapter when adoption hides a change to its stored PGN', () => {
        const base = stored([
            { name: 'Games', modules: [mod({ id: 'M', pgns: ['[StudyKey ""]\n\n1. e4 *'] })] },
        ]);
        const theirs = structuredClone(base);
        const pgns = theirs.chapters?.[0].modules[0].pgns;
        if (!pgns) throw new Error('expected opening games');
        const original = adopt(base);
        const target = readCourse(original).sections[0].items[0];
        pgns[0] = '1. e4 *';
        expect(adopt(theirs)).toEqual(original);
        const remove = sealer(original)({ type: 'deleteItems', items: [target.id] });

        const result = rebase(base, theirs, [remove]);

        expect(result.report.skipped).toEqual([
            {
                op: { type: 'deleteItems', items: [target.id] },
                error: { kind: 'itemChanged', item: target.id, title: target.title },
            },
        ]);
        expect(item(result.course, target.title).id).toBe(target.id);
    });

    it("keeps a section when adoption hides another author's change to a stored PGN slot", () => {
        const base = layout();
        const theirs = structuredClone(base);
        const pgns = theirs.chapters?.[0].modules[0].pgns;
        if (!pgns) throw new Error('expected opening games');
        pgns.push(' ');
        const remove = sealer(base)({ type: 'deleteSection', section: sid('A') });

        const result = rebase(base, theirs, [remove]);

        expect(result.report.skipped).toEqual([
            {
                op: { type: 'deleteSection', section: 'A' },
                error: { kind: 'sectionChanged', section: 'A' },
            },
        ]);
        expect(result.kept).toEqual([]);
        expect(readCourse(result.course).sections[0].id).toBe('A');
    });

    it('warns before replacing a different concurrent reading order', () => {
        const base = layout();
        const mine = oneOfEach().setCourseOrder;
        const theirs = ok(
            base,
            sealer()({
                type: 'setCourseOrder',
                order: {
                    courses: [base.type + '/' + base.id, 'STUDY/other'],
                    sections: [{ id: '0:A', items: ['0:A/0', '0:A/1'] }],
                },
            }),
        );
        expect(rebase(base, theirs, [mine]).report.overwrittenMilestones).toMatchObject([
            { field: 'courseOrder' },
        ]);
        expect(rebase(base, ok(base, mine), [mine]).report.overwrittenMilestones).toBeUndefined();
    });

    it('keeps my mode change on top of their reorder', () => {
        const base = handBuilt();
        const theirs = ok(
            adopt(base),
            sealer()({
                type: 'moveItems',
                items: [id(`${UUID}/2`)],
                to: { section: sid(UUID), before: id(`${UUID}/0`) },
            }),
        );
        const mine = [
            sealer()({
                type: 'setItemSettings',
                items: [id(`${UUID}/1`)],
                settings: { mode: 'solve' },
            }),
        ];
        const { course, kept, report } = rebase(base, theirs, mine);
        expect(report).toEqual({ skipped: [], overwritten: [] });
        expect(kept).toEqual(mine);
        expect(
            items(readCourse(course))
                .slice(0, 3)
                .map((i) => [i.title, i.plan.mode]),
        ).toEqual([
            ['Games 3', 'read'],
            ['Games 1', 'read'],
            ['Games 2', 'solve'],
        ]);
    });

    it.each([
        ['keyed', adopt(handBuilt()), 'missingItem'],
        [
            'never keyed, so a deleted item cannot be told from a changed one',
            handBuilt(),
            'unidentifiedItem',
        ],
    ] as const)(
        'skips and lists an op whose target they deleted, and applies the rest, on a base %s',
        (_name, base, kind) => {
            const theirs = ok(
                adopt(base),
                sealer()({ type: 'deleteItems', items: [id(`${UUID}/0`)] }),
            );
            const seal = sealer();
            const gone = seal({ type: 'renameItem', item: id(`${UUID}/0`), title: 'Gone' });
            const kept = seal({ type: 'renameItem', item: id(`${UUID}/1`), title: 'Kept' });
            const result = rebase(base, theirs, [gone, kept]);
            expect(result.report.skipped).toEqual([
                { op: gone, error: { kind, item: `${UUID}/0` } },
            ]);
            expect(result.kept).toEqual([kept]);
            expect(item(result.course, 'Kept').id).toBe(`${UUID}/1`);
        },
    );

    function bothEdited(base: Course) {
        let theirs = ok(adopt(base), {
            type: 'boardEdit',
            item: id(`${UUID}/0`),
            pgn: '1. e4 e5 *',
        });
        theirs = ok(
            theirs,
            sealer()({ type: 'renameItem', item: id(`${UUID}/1`), title: 'Their title' }),
        );
        const mine: LoggedOp[] = [
            { type: 'boardEdit', item: id(`${UUID}/0`), pgn: '1. e4 c5 *' },
            { type: 'boardEdit', item: id(`${UUID}/1`), pgn: '1. d4 d5 *' },
        ];
        return rebase(base, theirs, mine);
    }

    it('skips a board edit when another author changed the moves of a positional item', () => {
        const { course, report } = bothEdited(handBuilt());
        expect(report).toEqual({
            skipped: [
                {
                    op: { type: 'boardEdit', item: `${UUID}/0` },
                    error: { kind: 'unidentifiedItem', item: `${UUID}/0` },
                },
            ],
            overwritten: [],
        });
        expect(
            items(readCourse(course))
                .slice(0, 2)
                .map((i) => [i.title, movetext(i.pgn)]),
        ).toEqual([
            ['Games 1', '1. e4 e5 *'],
            ['Their title', '1. d4 d5 *'],
        ]);
    });

    it('reports a board overwrite for concurrent move changes but preserves concurrent renames', () => {
        const { course, report } = bothEdited(adopt(handBuilt()));
        expect(report).toEqual({ skipped: [], overwritten: [`${UUID}/0`] });
        expect(
            items(readCourse(course))
                .slice(0, 2)
                .map((i) => [i.title, movetext(i.pgn)]),
        ).toEqual([
            ['Games 1', '1. e4 c5 *'],
            ['Their title', '1. d4 d5 *'],
        ]);
    });

    it('preserves the IDs of locally added items on replay', () => {
        const base = handBuilt();
        const theirs = ok(adopt(base), sealer()({ type: 'moveSection', section: sid(UUID) }));
        const add = sealer()({
            type: 'addItems',
            to: { section: sid(UUID) },
            games: NEW_GAMES.slice(0, 2),
            untitled: 'Chapter',
        });
        const { course } = rebase(base, theirs, [add]);
        const games = readCourse(course).sections.find((s) => s.id === UUID);
        expect(games?.items.slice(-2).map((i) => i.key)).toEqual([
            'course:OPENING/x/new0000001',
            'course:OPENING/x/new0000002',
        ]);
    });
});

/** Id, title and movetext of every item, in reading order. */
function rows(course: Course): [string, string, string][] {
    return items(readCourse(course)).map((i) => [i.id, i.title, movetext(i.pgn)]);
}

describe('R2 rebase matches unkeyed items by text', () => {
    const legacy = (pgns: string[]) =>
        stored([{ name: 'Games', modules: [mod({ id: 'M', pgns })] }]);

    it('renames and deletes the original items after the admin form prepends a PGN', () => {
        const base = legacy(['1. e4 *', '1. d4 *', '1. c4 *']);
        const seal = sealer(adopt(base));
        const rename = seal({ type: 'renameItem', item: id('M/1'), title: 'Queen pawn' });
        const remove = seal({ type: 'deleteItems', items: [id('M/2')] });
        const theirs = legacy(['1. Nf3 *', '1. e4 *', '1. d4 *', '1. c4 *']);
        const result = rebase(base, theirs, [rename, remove]);
        expect(result.report).toEqual({ skipped: [], overwritten: [] });
        expect(rows(result.course)).toEqual([
            ['M/0', 'Games 1', '1. Nf3 *'],
            ['M/1', 'Games 2', '1. e4 *'],
            ['M/2', 'Queen pawn', '1. d4 *'],
        ]);
        expect(result.kept).toMatchObject([
            { ...rename, item: 'M/2' },
            { type: 'deleteItem', item: 'M/3' },
        ]);
        const again = rebasePending(theirs, adopt(theirs), result.kept);
        expect(again.report).toEqual({ skipped: [], overwritten: [] });
        expect(rows(again.course)).toEqual(rows(result.course));
    });

    it('skips and reports an op whose item or anchor has no unique text match, and applies the rest', () => {
        const base = legacy(['1. e4 *', '1. d4 *', '1. c4 *']);
        const seal = sealer();
        const twice = seal({ type: 'renameItem', item: id('M/1'), title: 'Which one' });
        const anchored = seal({
            type: 'moveItems',
            items: [id('M/2')],
            to: { section: sid('M'), before: id('M/1') },
        });
        const edited = seal({
            type: 'setItemSettings',
            items: [id('M/2')],
            settings: { mode: 'solve' },
        });
        const clear = seal({ type: 'renameItem', item: id('M/0'), title: 'King pawn' });
        const theirs = legacy(['1. e4 *', '1. d4 *', '1. c4 c5 *', '1. d4 *']);
        const result = rebase(base, theirs, [twice, anchored, edited, clear]);
        expect(result.report.skipped).toEqual([
            { op: twice, error: { kind: 'unidentifiedItem', item: 'M/1' } },
            { op: anchored, error: { kind: 'unidentifiedItem', item: 'M/2' } },
            { op: edited, error: { kind: 'unidentifiedItem', item: 'M/2' } },
        ]);
        expect(result.kept).toEqual([clear]);
        expect(rows(result.course)).toEqual([
            ['M/0', 'King pawn', '1. e4 *'],
            ['M/1', 'Games 2', '1. d4 *'],
            ['M/2', 'Games 3', '1. c4 c5 *'],
            ['M/3', 'Games 4', '1. d4 *'],
        ]);
        expect(items(readCourse(result.course)).every((i) => i.settings.mode === 'inherit')).toBe(
            true,
        );
    });

    it('skips ambiguous edits when only one of two identical items remains', () => {
        const base = legacy(['1. e4 *', '1. d4 *', '1. d4 *']);
        const rename = sealer()({ type: 'renameItem', item: id('M/2'), title: 'Second d4' });
        const theirs = legacy(['1. e4 *', '1. d4 *']);
        const result = rebase(base, theirs, [rename]);
        expect(result.report.skipped).toEqual([
            { op: rename, error: { kind: 'unidentifiedItem', item: 'M/2' } },
        ]);
        expect(rows(result.course)).toEqual(rows(adopt(theirs)));
    });

    it('does not trust a key another editor stamped after the admin form shifted the items', () => {
        const base = legacy(['1. e4 *', '1. d4 *', '1. c4 *']);
        const seal = sealer();
        const shifted = adopt(legacy(['1. Nf3 *', '1. e4 *', '1. d4 *', '1. c4 *']));
        const theirs = ok(
            shifted,
            sealer()({ type: 'renameItem', item: id('M/0'), title: 'Reti' }),
        );
        const rename = seal({ type: 'renameItem', item: id('M/1'), title: 'Queen pawn' });
        const result = rebase(base, theirs, [rename]);
        expect(result.report.skipped).toEqual([
            { op: rename, error: { kind: 'unidentifiedItem', item: 'M/1' } },
        ]);
        expect(rows(result.course)).toEqual(rows(theirs));
    });

    it('matches keyed items by key after a move', () => {
        const base = adopt(legacy(['1. e4 *', '1. d4 *', '1. c4 *']));
        const theirs = ok(base, { type: 'boardEdit', item: id('M/1'), pgn: '1. d4 d5 *' });
        const moved = ok(
            theirs,
            sealer()({ type: 'moveItems', items: [id('M/1')], to: { section: sid('M') } }),
        );
        const mine: LoggedOp[] = [
            sealer()({ type: 'renameItem', item: id('M/1'), title: 'Queen pawn' }),
            { type: 'boardEdit', item: id('M/1'), pgn: '1. d4 Nf6 *' },
        ];
        const result = rebase(base, moved, mine);
        expect(result.report).toEqual({ skipped: [], overwritten: ['M/1'] });
        expect(rows(result.course)).toEqual([
            ['M/0', 'Games 1', '1. e4 *'],
            ['M/2', 'Games 3', '1. c4 *'],
            ['M/1', 'Queen pawn', '1. d4 Nf6 *'],
        ]);
    });
});

describe('R3 a missing `before` moves nothing that is already in place', () => {
    it('replays "move the fourth before the second, delete the second" onto a version that holds both', () => {
        const base = adopt(
            stored([
                {
                    name: 'A',
                    modules: [mod({ id: 'M', pgns: ['1. e4 *', '1. d4 *', '1. c4 *', '1. f4 *'] })],
                },
            ]),
        );
        const seal = sealer(base);
        const pending = [
            seal({
                type: 'moveItems',
                items: [id('M/3')],
                to: { section: sid('M'), before: id('M/1') },
            }),
            seal({ type: 'deleteItems', items: [id('M/1')] }),
        ];
        const saved = pending.reduce(ok, base);
        expect(rows(saved).map(([, , text]) => text)).toEqual(['1. e4 *', '1. f4 *', '1. c4 *']);
        const result = rebase(base, saved, pending);
        expect(result.report).toEqual({ skipped: [], overwritten: [] });
        expect(result.course).toEqual(saved);
    });

    it('leaves items in the target section in place and appends items from other sections', () => {
        const course = adopt(
            stored([
                {
                    name: 'One',
                    modules: [mod({ id: 'A', pgns: ['1. e4 *', '1. d4 *', '1. c4 *'] })],
                },
                { name: 'Two', modules: [mod({ id: 'B', pgns: ['1. f4 *', '1. b3 *'] })] },
            ]),
        );
        for (const before of [id('B/1'), id('gone/1')]) {
            const moved = ok(
                course,
                sealer()({
                    type: 'moveItems',
                    items: [id('A/1'), id('B/0')],
                    to: { section: sid('A'), before },
                }),
            );
            expect(readCourse(moved).sections.map((s) => s.items.map((i) => i.id))).toEqual([
                ['A/0', 'A/1', 'A/2', 'B/0'],
                ['B/1'],
            ]);
        }
    });
});

describe('R4 adoption derives the section ID from the chapter position and name', () => {
    const idless = () =>
        stored([
            { name: 'One', modules: [mod({ pgns: ['1. e4 *'] })] },
            { name: 'Two', modules: [mod({ pgns: ['1. d4 *'] })] },
        ]);

    it('replays section edits after the admin form changes a PGN in the chapter', () => {
        const base = idless();
        const two = readCourse(adopt(base)).sections[1].id;
        const seal = sealer();
        const pending = [
            seal({ type: 'renameSection', section: two, name: 'Renamed by me' }),
            seal({
                type: 'addItems',
                to: { section: two },
                games: [{ pgn: '1. c4 *', settings: {} }],
                untitled: 'Item',
            }),
        ];
        const theirs = idless();
        theirs.chapters?.[1].modules[0].pgns?.splice(0, 1, '1. d4 d5 *');
        const result = rebase(base, theirs, pending);
        expect(result.report).toEqual({ skipped: [], overwritten: [] });
        expect(
            readCourse(result.course).sections.map((s) => [
                s.id,
                s.name,
                s.items.map((i) => movetext(i.pgn)),
            ]),
        ).toEqual([
            [readCourse(adopt(base)).sections[0].id, 'One', ['1. e4 *']],
            [two, 'Renamed by me', ['1. d4 d5 *', '1. c4 *']],
        ]);
    });

    it('does not let another chapter take the id when an earlier chapter without ids is inserted', () => {
        const base = idless();
        const two = readCourse(adopt(base)).sections[1].id;
        const rename = sealer()({ type: 'renameSection', section: two, name: 'Renamed by me' });
        const theirs = idless();
        theirs.chapters?.unshift({ name: 'Zero', modules: [mod({ pgns: ['1. c4 *'] })] });
        const result = rebase(base, theirs, [rename]);
        expect(readCourse(result.course).sections.map((s) => s.name)).toEqual([
            'Zero',
            'One',
            'Two',
        ]);
        expect(result.report.skipped).toEqual([
            { op: rename, error: { kind: 'missingSection', section: two } },
        ]);
    });
});

describe('R6 malformed entries contain no items and survive edits', () => {
    const odd = () =>
        stored([
            null,
            {
                name: 'Nulls',
                modules: [
                    null,
                    mod({ id: 'N', pgns: [null, 5, '1. e4 *', '1. d4 *'] as unknown as string[] }),
                ],
            },
            {
                name: 'No pgns',
                modules: [
                    mod({ id: 'P', pgns: undefined, videoUrls: [null] as unknown as string[] }),
                ],
            },
            { name: 'No modules' },
            { name: 'Only null', modules: [null] },
        ] as unknown as Chapter[]);

    it('reads, adopts and edits without throwing or changing malformed entries', () => {
        expect(keys(odd())).toEqual(['course:OPENING/x/N/0', 'course:OPENING/x/N/1']);
        expect(readCourse(odd()).sections.map((s) => [s.id, s.items.length])).toEqual([
            ['N', 2],
            ['P', 0],
            ['c3', 0],
            ['c4', 0],
        ]);
        const adopted = adopt(odd());
        const chapters = adopted.chapters as unknown as (Chapter | null)[];
        expect(chapters[0]).toBeNull();
        expect(chapters[1]?.modules[0]).toBeNull();
        expect(chapters[1]?.modules[1].pgns?.slice(0, 2)).toEqual([null, 5]);
        expect(chapters[2]?.modules[0].pgns).toBeUndefined();
        expect(chapters[4]?.modules[0]).toBeNull();
        expect(keys(adopted)).toEqual(keys(odd()));
        expect(adopt(adopted)).toEqual(adopted);
        expect(largestItems(odd(), 1)).toHaveLength(1);
        const deleted = ok(adopted, sealer()({ type: 'deleteItems', items: [id('N/0')] }));
        expect((deleted.chapters as unknown as Chapter[])[1].modules[1].pgns).toEqual([
            null,
            5,
            expect.stringContaining('1. d4 *'),
        ]);
    });
});

describe('R7 exercise progress depends on stable PGN indexes', () => {
    const PGNS = ['1. e4 *', '', '1. d4 *', '  ', '1. c4 *'];
    const bodyOrBlank = (pgn: string) => (pgn.trim() ? movetext(pgn) : pgn);
    const course = () =>
        adopt(
            stored([
                {
                    name: 'Drills',
                    modules: [mod({ id: 'X', type: CourseModuleType.Exercises, pgns: [...PGNS] })],
                },
                { name: 'Games', modules: [mod({ id: 'G', pgns: ['1. f4 *'] })] },
            ]),
        );

    it('adopts without dropping or moving an entry', () => {
        const pgns = course().chapters?.[0].modules[0].pgns ?? [];
        expect(pgns.map(bodyOrBlank)).toEqual(PGNS);
        expect(pgns[0]).toBe('[StudyKey "X/0"]\n[StudyTitle "Drills 1"]\n\n1. e4 *');
        expect(readCourse(course()).sections.map((s) => s.locked)).toEqual([true, false]);
    });

    it('blocks additions, moves and deletions but allows renames and settings changes', () => {
        const seal = sealer();
        const refused: EditOp[] = [
            {
                type: 'addItems',
                to: { section: sid('X') },
                games: [{ pgn: '1. b3 *', settings: {} }],
                untitled: 'Item',
            },
            { type: 'moveItems', items: [id('G/0')], to: { section: sid('X') } },
            { type: 'moveItems', items: [id('X/2')], to: { section: sid('G') } },
            { type: 'moveItems', items: [id('X/2')], to: { section: sid('X'), before: id('X/0') } },
            { type: 'deleteItems', items: [id('G/0'), id('X/1')] },
            { type: 'deleteSection', section: sid('X') },
        ];
        for (const op of refused) {
            expect(applyOp(course(), seal(op)), op.type).toEqual({
                ok: false,
                error: { kind: 'sectionLocked', section: 'X' },
            });
        }
        let edited = ok(course(), seal({ type: 'renameItem', item: id('X/1'), title: 'Second' }));
        edited = ok(
            edited,
            seal({
                type: 'setItemSettings',
                items: [id('X/2')],
                settings: { mode: 'solve', side: 'black' },
            }),
        );
        expect(edited.chapters?.[0].modules[0].pgns?.map(bodyOrBlank)).toEqual(PGNS);
        expect(items(readCourse(edited)).map((i) => [i.id, i.title, i.settings.mode])).toEqual([
            ['X/0', 'Drills 1', 'inherit'],
            ['X/1', 'Second', 'inherit'],
            ['X/2', 'Drills 3', 'solve'],
            ['G/0', 'Games', 'inherit'],
        ]);
    });
});
