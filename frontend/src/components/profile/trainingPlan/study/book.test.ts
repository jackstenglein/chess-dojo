import { Course, CourseModule, CourseModuleType, CourseType } from '@/database/course';
import {
    Directory,
    DirectoryItemTypes,
} from '@jackstenglein/chess-dojo-common/src/database/directory';
import { describe, expect, it } from 'vitest';
import {
    availableStudyModes,
    chapterOf,
    concatBooks,
    courseBook,
    directoryBook,
    inheritedMode,
    itemsOf,
    linkedCourseBook,
    neighbours,
    readerModes,
    sliceBook,
    StudyItem,
} from './book';
import { ItemId, ItemMode, ItemView, readCourse } from './courseEditor';
import { adopt, applyOp } from './courseEditor/courseDoc';
import { escapeText } from './courseEditor/itemPgn';
import { buildMilestones } from './milestoneModel';

function module(overrides: Partial<CourseModule>): CourseModule {
    return {
        id: 'm',
        name: '',
        type: CourseModuleType.PgnViewer,
        description: '',
        postscript: '',
        coach: '',
        videoUrls: [],
        pgns: [],
        positions: [],
        boardOrientation: 'white' as const,
        ...overrides,
    };
}

const course = {
    type: CourseType.Study,
    id: 'study-master-games-1500-1600',
    name: 'Master Games 1500-1600',
    allowExport: false,
    chapters: [
        {
            name: 'Keres vs Smyslov (1939)',
            modules: [module({ id: 'm1', pgns: ['[Event "A"]\n\n1. e4 *'] })],
        },
        {
            name: 'Two games',
            modules: [
                module({
                    id: 'm2',
                    name: 'Pair',
                    pgns: ['[Event "B"]\n\n1. d4 *', '[Event "C"]\n\n1. c4 *'],
                }),
                module({ id: '', pgns: ['[Event "D"]\n\n1. Nf3 *'], boardOrientation: 'black' }),
                module({ id: 'v', type: CourseModuleType.Video, videoUrls: ['x'] }),
            ],
        },
    ],
} as unknown as Course;

function ownedGame(id: string, owner: string, white: string, black: string) {
    return {
        type: DirectoryItemTypes.OWNED_GAME,
        id: `1500-1600/${id}`,
        metadata: {
            cohort: '1500-1600',
            id,
            owner,
            createdAt: '2026-01-01T00:00:00Z',
            white,
            black,
        },
    };
}

const directory = {
    owner: 'student',
    id: 'folder-1',
    parent: 'home',
    name: 'Kasparov',
    visibility: 'PRIVATE',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    itemIds: ['sub', '1500-1600/g1', '1500-1600/g2', '1500-1600/g3'],
    items: {
        sub: {
            type: DirectoryItemTypes.DIRECTORY,
            id: 'sub',
            metadata: {
                createdAt: '2026-01-01T00:00:00Z',
                updatedAt: '2026-01-01T00:00:00Z',
                visibility: 'PRIVATE',
                name: 'Sub',
            },
        },
        '1500-1600/g1': ownedGame('g1', 'student', 'Kasparov', 'Karpov'),
        '1500-1600/g2': ownedGame('g2', 'someone-else', 'Tal', 'Botvinnik'),
        '1500-1600/g3': ownedGame('g3', 'student', 'Fischer', 'Spassky'),
    },
} as unknown as Directory;

describe('courseBook', () => {
    const book = courseBook(course);

    it('reads a cross-course move in its new section with the original permissions and progress key', () => {
        const first = adopt({ ...course, id: 'x', owner: 'first' });
        const second = {
            ...course,
            id: 'y',
            owner: 'second',
            allowExport: true,
            defaultMode: 'lesson',
        };
        const saved = applyOp(first, {
            type: 'setCourseOrder',
            order: {
                courses: ['STUDY/x', 'STUDY/y'],
                sections: [{ id: '0:m2', items: ['1:m1/0', '0:m2/1'] }],
            },
        });
        if (!saved.ok) throw new Error('order refused');
        const combined = linkedCourseBook([saved.course, second]);
        const [moved, next] = itemsOf(combined);
        expect(combined.chapters[0]).toMatchObject({ name: 'Two games', course: { id: 'x' } });
        expect(moved).toMatchObject({
            id: 'm1/0',
            key: 'course:STUDY/y/m1/0',
            plan: { mode: 'lesson' },
            allowExport: true,
        });
        expect(chapterOf(combined, moved)?.course).toMatchObject({ id: 'y', owner: 'second' });
        expect(next.key).toBe('course:STUDY/x/m2/1');
        expect(chapterOf(combined, next)?.course).toMatchObject({ id: 'x', allowExport: false });
        expect(itemsOf(combined)).toHaveLength(8);
        expect(itemsOf(courseBook(saved.course))[0].key).toBe('course:STUDY/x/m1/0');
    });

    it('exposes the enabled course unit and its creator text to both Reader views', () => {
        const chapter = {
            name: 'Planning',
            milestoneDescription: 'Find the weakest square',
            milestoneTasks: 'Write a plan',
            modules: [
                module({
                    id: 'm',
                    pgns: [
                        '[StudyMilestoneDescription "Play the finish"]\n[StudyMilestoneTasks "Replay it"]\n\n1. e4 *',
                    ],
                }),
            ],
        };
        const stored = { ...course, chapters: [chapter] };
        for (const milestoneMode of [undefined, 'off']) {
            const disabled = courseBook({ ...stored, milestoneMode });
            expect(buildMilestones(disabled)).toBeUndefined();
            expect(disabled.chapters[0].milestones).toBeUndefined();
            expect(disabled.chapters[0].items[0]).not.toHaveProperty(
                'milestone',
                expect.anything(),
            );
        }
        expect(
            buildMilestones(courseBook({ ...stored, milestoneMode: 'section' }))?.milestones,
        ).toMatchObject([
            {
                mode: 'section',
                title: 'Planning',
                description: 'Find the weakest square',
                tasks: 'Write a plan',
            },
        ]);
        expect(
            buildMilestones(courseBook({ ...stored, milestoneMode: 'chapter' }))?.milestones,
        ).toMatchObject([{ mode: 'chapter', description: 'Play the finish', tasks: 'Replay it' }]);
    });

    it('keeps chapter names and emits one item per PGN, skipping non-PGN modules', () => {
        expect(book.title).toBe('Master Games 1500-1600');
        expect(book.chapters.map((c) => c.name)).toEqual(['Keres vs Smyslov (1939)', 'Two games']);
        expect(itemsOf(book).map((i) => i.name)).toEqual([
            'Keres vs Smyslov (1939)',
            'Pair 1',
            'Pair 2',
            'Two games',
        ]);
    });

    it('keeps the source course and owner on chapters of a combined book', () => {
        const personal = { ...course, type: CourseType.Member, id: 'owner.games', owner: 'owner' };
        const combined = concatBooks('Two courses', [book, courseBook(personal)]);
        const selected = combined.chapters[book.chapters.length].items[0];
        expect(chapterOf(combined, selected)?.course).toEqual({
            type: CourseType.Member,
            id: 'owner.games',
            owner: 'owner',
            allowExport: false,
        });
    });

    it('uses the module ID in each key and falls back to the module position', () => {
        expect(itemsOf(book).map((i) => i.key)).toEqual([
            'course:STUDY/study-master-games-1500-1600/m1/0',
            'course:STUDY/study-master-games-1500-1600/m2/0',
            'course:STUDY/study-master-games-1500-1600/m2/1',
            'course:STUDY/study-master-games-1500-1600/c1-m1/0',
        ]);
    });

    it('carries the PGN, the read side of its module and the export flag', () => {
        const items = itemsOf(book);
        expect(items[0]).toMatchObject({
            kind: 'canonical',
            pgn: '[Event "A"]\n\n1. e4 *',
            plan: { mode: 'read', side: 'white' },
            allowExport: false,
        });
        expect(items[3]).toMatchObject({ plan: { mode: 'read', side: 'black' } });
        expect(itemsOf(courseBook({ ...course, allowExport: true }))[0]).toMatchObject({
            allowExport: true,
        });
    });
});

const GAME_1 = '[Event "Ruy Lopez"]\n[White "Keres"]\n[Black "Smyslov"]\n\n1. e4 e5 2. Nf3 *';
const GAME_2 = '[Event "Sicilian"]\n[White "Tal"]\n[Black "Botvinnik"]\n\n1. e4 c5 *';
const GAME_3 = '[Event "Queen\'s Gambit"]\n\n1. d4 d5 2. c4 *';
const WHITE_PUZZLE =
    '[Event "Mate in one"]\n[FEN "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1"]\n[SetUp "1"]\n\n1. Ra8# *';
const BLACK_PUZZLE =
    '[Event "Mate in one, black"]\n[FEN "r5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1"]\n[SetUp "1"]\n\n1... Ra1# *';
const MEMORIZE = '[Event "Line"]\n[StudyMode "memorize"]\n\n1. e4 e5 2. Nf3 Nc6 *';
const READ_POSITION =
    '[Event "Endgame"]\n[StudyMode "read"]\n[FEN "8/8/8/4k3/8/8/4P3/4K3 b - - 0 1"]\n[SetUp "1"]\n\n1... Kd5 *';
const SOLVE_GAME = '[Event "Find the plan"]\n[StudyMode "SOLVE"]\n\n1. e4 *';

/**
 * This legacy course includes modules with and without IDs, blank PGNs, several games per module
 * and a chapter without games. It covers both board orientations and every mode the reader
 * presets.
 */
const legacyCourse = {
    type: CourseType.Study,
    id: 'legacy-1',
    name: 'Legacy Course',
    allowExport: true,
    chapters: [
        {
            name: 'Openings',
            modules: [
                module({ id: 'open-a', name: 'Open games', pgns: [GAME_1, '', GAME_2] }),
                module({ id: '', pgns: ['  ', GAME_3], boardOrientation: 'black' }),
            ],
        },
        {
            name: 'Puzzles',
            modules: [
                module({
                    id: 'tac',
                    name: 'Tactics',
                    pgns: [WHITE_PUZZLE, BLACK_PUZZLE],
                    boardOrientation: 'black',
                }),
                module({ id: 'mem', pgns: [MEMORIZE] }),
            ],
        },
        {
            name: 'Videos only',
            modules: [module({ id: 'vid', type: CourseModuleType.Video, videoUrls: ['x'] })],
        },
        {
            name: 'Endgames',
            modules: [
                module({ id: 'end', pgns: [READ_POSITION, SOLVE_GAME], boardOrientation: 'black' }),
            ],
        },
    ],
} as unknown as Course;

describe('courseBook section settings', () => {
    it('applies the section before the course, item by item, and hides its storage', () => {
        const value = escapeText(
            JSON.stringify({ v: 1, s: { one: { d: 'Start here.', m: 'book', o: 'solve' } } }),
        );
        const pgns = [
            `[StudySectionSettings "${value}"]\n\n1. e4 *`,
            '[StudyMode "solve"]\n[StudyOfferedModes "own"]\n\n1. d4 *',
        ];
        const book = courseBook({
            ...course,
            defaultMode: 'lesson',
            offeredModes: ['read'],
            chapters: [
                { name: 'One', modules: [module({ id: 'one', pgns })] },
                { name: 'Two', modules: [module({ id: 'two', pgns: ['1. c4 *'] })] },
            ],
        });
        expect(book.chapters.map((c) => c.section)).toEqual([
            { id: 'one', description: 'Start here.' },
            { id: 'two' },
        ]);
        expect(itemsOf(book)).toMatchObject([
            { plan: { mode: 'book' }, offeredModes: ['solve', 'book'], pgn: '1. e4 *' },
            { plan: { mode: 'solve' }, offeredModes: ['solve'] },
            { plan: { mode: 'lesson' }, offeredModes: ['read', 'lesson'] },
        ]);
    });
});

describe('courseBook offered modes', () => {
    const offered = (tags: string[], offeredModes?: string[]) => {
        const pgns = tags.map((tag) => `${tag}\n\n1. e4 *`);
        const chapters = [{ name: 'One', modules: [module({ pgns })] }];
        const items = itemsOf(courseBook({ ...course, offeredModes, chapters }));
        return items.map((item) => availableStudyModes(item));
    };

    it("uses each chapter's own list and the course list for the rest", () => {
        const tags = [
            '[StudyMode "book"]\n[StudyOfferedModes "own"]',
            '[StudyMode "lesson"]\n[StudyOfferedModes "book"]',
            '[StudyMode "read"]\n[StudyOfferedModes "bogus"]',
            '[StudyMode "read"]',
        ];
        expect(offered(tags, ['solve'])).toEqual([
            ['book'],
            ['lesson', 'book'],
            ['read', 'solve'],
            ['read', 'solve'],
        ]);
        expect(offered(['[StudyOfferedModes "read,book"]', ''], [])).toEqual([
            ['read', 'book'],
            ['read'],
        ]);
    });

    it('offers exactly the modes a chapter names in its new list', () => {
        const tags = [
            '[StudyMode "lesson"]\n[StudyAllowedModes "solve,memorize"]',
            '[StudyMode "memorize"]\n[StudyAllowedModes "none"]',
            '[StudyMode "read"]\n[StudyAllowedModes "lesson"]\n[StudyOfferedModes "book"]',
        ];
        expect(offered(tags, ['book'])).toEqual([
            ['solve', 'memorize', 'lesson'],
            ['memorize'],
            ['read', 'lesson'],
        ]);
    });

    it('never adds Solve to an unedited chapter that opens in Lesson or Memorize', () => {
        const tags = ['[StudyMode "lesson"]', '[StudyMode "memorize"]'];
        for (const list of [undefined, ['read', 'solve']]) {
            expect(offered(tags, list)).toEqual([
                ['read', 'lesson'],
                ['read', 'memorize'],
            ]);
        }
    });

    it('takes the practice mode of an own game from its PGN', () => {
        const own: StudyItem = {
            kind: 'own',
            key: 'game:1',
            name: 'Mine',
            game: { cohort: '1500-1600', id: 'g1' },
        };
        expect(availableStudyModes(own)).toEqual(['read', 'solve']);
        expect(availableStudyModes(own, 'memorize')).toEqual(['read', 'memorize']);
    });
});

describe('readerModes', () => {
    const LESSON = '1. e4 e5 *';
    const chapter = (key: string, tags = ''): ItemView => {
        const pgn = `${tags}\n\n${LESSON}`;
        const [item] = readCourse({
            ...course,
            chapters: [{ name: 'One', modules: [module({ pgns: [pgn] })] }],
        }).sections[0].items;
        return { ...item, key };
    };

    it("uses the section's list and opening mode before the course's", () => {
        const section = { offeredModes: ['memorize'] as ItemMode[] };
        const course = { offeredModes: ['book'] as ItemMode[] };
        expect(readerModes(chapter('k'), section, course).offeredModes).toEqual([
            'read',
            'memorize',
        ]);
        expect(readerModes(chapter('k'), { offeredModes: [] }, course).offeredModes).toEqual([
            'read',
        ]);
        const own = chapter('k', '[StudyAllowedModes "solve"]');
        expect(readerModes(own, section, course).offeredModes).toEqual(['read', 'solve']);
        expect(
            inheritedMode(LESSON, { defaultMode: 'book' }, { defaultMode: 'solve' }, true),
        ).toEqual({ mode: 'book', from: 'section' });
        expect(inheritedMode(LESSON, undefined, { defaultMode: 'solve' }, true)).toEqual({
            mode: 'solve',
            from: 'course',
        });
        expect(inheritedMode(LESSON, undefined, undefined, true).mode).toBe('lesson');
        expect(inheritedMode(LESSON, undefined, undefined, false).mode).toBe('read');
    });
});

describe('courseBook for a legacy course', () => {
    const book = courseBook(legacyCourse);

    // The legacy reader used these keys for done marks and working copies.
    it('preserves the legacy chapters, keys and names', () => {
        expect(book.title).toBe('Legacy Course');
        expect(book.chapters.map((c) => c.name)).toEqual(['Openings', 'Puzzles', 'Endgames']);
        expect(itemsOf(book).map((i) => [i.key, i.name])).toEqual([
            ['course:STUDY/legacy-1/open-a/0', 'Open games 1'],
            ['course:STUDY/legacy-1/open-a/1', 'Open games 2'],
            ['course:STUDY/legacy-1/c0-m1/0', 'Openings'],
            ['course:STUDY/legacy-1/tac/0', 'Tactics 1'],
            ['course:STUDY/legacy-1/tac/1', 'Tactics 2'],
            ['course:STUDY/legacy-1/mem/0', 'Puzzles'],
            ['course:STUDY/legacy-1/end/0', 'Endgames 1'],
            ['course:STUDY/legacy-1/end/1', 'Endgames 2'],
        ]);
    });

    // Read uses the module orientation, Solve uses the side to move and Memorize uses White.
    it('preserves the legacy mode and board orientation for each item', () => {
        expect(
            itemsOf(book).map((i) =>
                i.kind === 'canonical' ? [i.id, i.plan.mode, i.plan.side] : [],
            ),
        ).toEqual([
            ['open-a/0', 'read', 'white'],
            ['open-a/1', 'read', 'white'],
            ['c0-m1/0', 'read', 'black'],
            ['tac/0', 'solve', 'white'],
            ['tac/1', 'solve', 'black'],
            ['mem/0', 'memorize', 'white'],
            ['end/0', 'read', 'black'],
            ['end/1', 'solve', 'white'],
        ]);
    });

    it('carries each PGN and the export flag unchanged', () => {
        expect(itemsOf(book).map((i) => (i.kind === 'canonical' ? i.pgn : ''))).toEqual([
            GAME_1,
            GAME_2,
            GAME_3,
            WHITE_PUZZLE,
            BLACK_PUZZLE,
            MEMORIZE,
            READ_POSITION,
            SOLVE_GAME,
        ]);
        expect(itemsOf(book).every((i) => i.kind === 'canonical' && i.allowExport)).toBe(true);
    });
});

describe('courseBook for items with their own IDs', () => {
    const tagged = (key: string, title: string, moves: string) =>
        `[Event "?"]\n[StudyKey "${key}"]\n[StudyTitle "${title}"]\n\n${moves} *`;
    const course = {
        type: CourseType.Member,
        id: 'mine-1',
        name: 'My openings',
        itemsKeyed: true,
        chapters: [
            {
                name: 'Moved around',
                modules: [
                    module({
                        id: 'c0-x',
                        pgns: [
                            tagged('k7Hq2ZpA1b', 'Italian', '1. e4'),
                            tagged('Q9wErTy0uI', 'London', '1. d4'),
                        ],
                    }),
                ],
            },
        ],
    } as unknown as Course;

    it('uses item tags for keys and names regardless of position', () => {
        const items = itemsOf(courseBook(course));
        expect(items.map((i) => (i.kind === 'canonical' ? [i.id, i.key, i.name] : []))).toEqual([
            ['k7Hq2ZpA1b', 'course:MEMBER/mine-1/k7Hq2ZpA1b', 'Italian'],
            ['Q9wErTy0uI', 'course:MEMBER/mine-1/Q9wErTy0uI', 'London'],
        ]);
    });
});

describe('directoryBook', () => {
    it("lists only the student's own games, in folder order, named by the players", async () => {
        const book = await directoryBook(directory, 'student');
        expect(book.title).toBe('Kasparov');
        expect(book.chapters).toHaveLength(1);
        expect(itemsOf(book)).toEqual([
            {
                kind: 'own',
                key: 'game:3df1b5ed34db',
                name: 'Kasparov vs Karpov',
                game: { cohort: '1500-1600', id: 'g1' },
            },
            {
                kind: 'own',
                key: 'game:56ba7b1ce10c',
                name: 'Fischer vs Spassky',
                game: { cohort: '1500-1600', id: 'g3' },
            },
        ]);
    });

    it("counts other members' games as skipped and ignores subfolders", async () => {
        const book = await directoryBook(directory, 'student');
        expect(book.skipped).toBe(1);
    });

    it('hashes the game key to hide the cohort and game ID', async () => {
        const [kasparov, fischer] = itemsOf(await directoryBook(directory, 'student'));
        const [again] = itemsOf(await directoryBook(directory, 'student'));
        expect(kasparov.key).toMatch(/^game:[0-9a-f]{12}$/);
        expect(kasparov.key).not.toMatch(/1500-1600|g1/);
        expect(again.key).toBe(kasparov.key);
        expect(fischer.key).not.toBe(kasparov.key);
    });

    it('has no chapters when nothing qualifies', async () => {
        const empty = await directoryBook(directory, 'stranger');
        expect(empty.chapters).toEqual([]);
        expect(empty.skipped).toBe(3);
    });
});

describe('concatBooks', () => {
    it('reads several books as one, in order, keeping every key', () => {
        const first = {
            title: 'Part 1',
            skipped: 0,
            chapters: [{ name: 'A', items: [item('course:STUDY/p1/m/0')] }],
        };
        const second = {
            title: 'Part 2',
            skipped: 2,
            chapters: [
                { name: 'B', items: [item('course:STUDY/p2/m/0'), item('course:STUDY/p2/m/1')] },
            ],
        };
        const book = concatBooks('Polgar M2', [first, second]);
        expect(book.title).toBe('Polgar M2');
        expect(book.chapters.map((c) => c.name)).toEqual(['A', 'B']);
        expect(itemsOf(book).map((i) => i.key)).toEqual([
            'course:STUDY/p1/m/0',
            'course:STUDY/p2/m/0',
            'course:STUDY/p2/m/1',
        ]);
        expect(book.skipped).toBe(2);
    });
});

function item(key: string): StudyItem {
    return {
        kind: 'canonical',
        key,
        id: key as ItemId,
        name: key,
        pgn: '',
        plan: { mode: 'read', side: 'white' },
        allowExport: false,
    };
}

describe('sliceBook', () => {
    it('keeps only the given items and drops emptied chapters', () => {
        const book = {
            title: 'T',
            skipped: 0,
            chapters: [
                { name: 'A', items: [item('a1'), item('a2')] },
                { name: 'B', items: [item('b1')] },
            ],
        };
        const sliced = sliceBook(book, [item('a1')]);
        expect(sliced.chapters).toEqual([{ name: 'A', items: [item('a1')] }]);
        expect(book.chapters[0].items).toHaveLength(2);
    });
});

describe('neighbours', () => {
    const book = {
        title: 'T',
        skipped: 0,
        chapters: [
            { name: 'A', items: [item('a1'), item('a2')] },
            { name: 'B', items: [item('b1')] },
        ],
    };

    it('has no prev on the first item and no next on the last', () => {
        expect(neighbours(book, item('a1'))).toEqual({ prev: undefined, next: item('a2') });
        expect(neighbours(book, item('b1'))).toEqual({ prev: item('a2'), next: undefined });
    });

    it('crosses chapters in reading order', () => {
        expect(neighbours(book, item('a2'))).toEqual({ prev: item('a1'), next: item('b1') });
    });

    it('is empty for a one-chapter, one-item book and for an unknown item', () => {
        const single = { title: 'S', skipped: 0, chapters: [{ name: 'S', items: [item('s1')] }] };
        expect(neighbours(single, item('s1'))).toEqual({ prev: undefined, next: undefined });
        expect(neighbours(book, item('zz'))).toEqual({});
    });

    it('skips completed items on Next and goes back one item on Prev', () => {
        const four = {
            ...book,
            chapters: [
                { name: 'A', items: [item('a1'), item('a2')] },
                { name: 'B', items: [item('b1'), item('b2')] },
            ],
        };
        expect(neighbours(four, item('a1'), new Set(['a2', 'b1']))).toEqual({
            prev: undefined,
            next: item('b2'),
        });
        expect(neighbours(four, item('a2'), new Set(['a1', 'b1']))).toEqual({
            prev: item('a1'),
            next: item('b2'),
        });
    });

    it('advances one item on Next when all remaining items are complete', () => {
        expect(neighbours(book, item('a1'), new Set(['a2', 'b1']))).toEqual({
            prev: undefined,
            next: item('a2'),
        });
        expect(neighbours(book, item('b1'), new Set(['a1', 'a2']))).toEqual({
            prev: item('a2'),
            next: undefined,
        });
    });
});

describe('chapterOf', () => {
    it('finds the chapter holding the item by key', () => {
        const book = {
            title: 'T',
            skipped: 0,
            chapters: [
                { name: 'A', items: [item('a1')] },
                { name: 'B', items: [item('b1'), item('b2')] },
            ],
        };
        expect(chapterOf(book, item('b2'))?.name).toBe('B');
        expect(chapterOf(book, item('a1'))?.name).toBe('A');
        expect(chapterOf(book, item('zz'))).toBeUndefined();
    });
});
