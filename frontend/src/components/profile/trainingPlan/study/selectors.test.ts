import {
    CustomTask,
    Requirement,
    RequirementCategory,
    RequirementStatus,
    ScoreboardDisplay,
} from '@/database/requirement';
import { TimelineEntry } from '@/database/timeline';
import { ALL_COHORTS, User } from '@/database/user';
import { DateTime, Settings } from 'luxon';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { StudyItem } from './book';
import { ItemId, resolvePlan } from './courseEditor';
import {
    bookMapping,
    chooseCurrent,
    cohortSlice,
    countsItems,
    dayEntry,
    doneKeys,
    editDayEntry,
    isWorkbook,
    planMode,
    pointerDone,
    resolveMode,
    singularUnit,
    StudyMode,
    taskCohort,
    taskTitle,
} from './selectors';

const items: StudyItem[] = [
    {
        kind: 'canonical',
        key: 'k1',
        id: 'k1' as ItemId,
        name: 'One',
        pgn: '',
        plan: { mode: 'read', side: 'white' },
        allowExport: false,
    },
    {
        kind: 'canonical',
        key: 'k2',
        id: 'k2' as ItemId,
        name: 'Two',
        pgn: '',
        plan: { mode: 'read', side: 'white' },
        allowExport: false,
    },
    {
        kind: 'canonical',
        key: 'k3',
        id: 'k3' as ItemId,
        name: 'Three',
        pgn: '',
        plan: { mode: 'read', side: 'white' },
        allowExport: false,
    },
];
const copies = new Map([
    ['k1', { cohort: 'c', id: '1' }],
    ['k2', { cohort: 'c', id: '2' }],
]);

describe('chooseCurrent', () => {
    it('takes the URL item when it exists', () => {
        expect(chooseCurrent(items, 'k2', copies)?.key).toBe('k2');
    });

    it('falls back to the first item without a copy', () => {
        expect(chooseCurrent(items, null, copies)?.key).toBe('k3');
        expect(chooseCurrent(items, 'missing', copies)?.key).toBe('k3');
    });

    it('falls back to the first item when every item has a copy', () => {
        const all = new Map(copies);
        all.set('k3', { cohort: 'c', id: '3' });
        expect(chooseCurrent(items, null, all)?.key).toBe('k1');
    });

    it('treats own games as never started', () => {
        const own: StudyItem[] = [
            {
                kind: 'own',
                key: 'game:b543ca2f99b3',
                name: 'Mine',
                game: { cohort: 'c', id: '9' },
            },
        ];
        expect(chooseCurrent(own, null, new Map())?.key).toBe('game:b543ca2f99b3');
    });

    it('is undefined for an empty book', () => {
        expect(chooseCurrent([], 'k1', copies)).toBeUndefined();
    });
});

const studied = (key: string, minutes = 0, at = '2026-10-24T18:00:00.000Z') => ({
    key,
    name: key.toUpperCase(),
    minutes,
    at,
});

describe('doneKeys', () => {
    it('collects each item once across all entries for this task', () => {
        const entries = [
            { requirementId: 't', studyInfo: { items: [studied('k1'), studied('k2')] } },
            { requirementId: 't' },
            { requirementId: 'other', studyInfo: { items: [studied('k4')] } },
            { requirementId: 't', studyInfo: { items: [studied('k2'), studied('k3')] } },
        ] as TimelineEntry[];
        expect([...doneKeys(entries, 't')].sort()).toEqual(['k1', 'k2', 'k3']);
    });
});

/** Include sortPriority so isRequirement recognizes this fixture. */
function requirement(overrides: Partial<Requirement>): Requirement {
    return {
        id: 'r',
        status: RequirementStatus.Active,
        category: RequirementCategory.Tactics,
        name: 'Task',
        description: '',
        freeDescription: '',
        counts: { '1000-1100': 10 },
        startCount: 0,
        numberOfCohorts: 1,
        unitScore: 1,
        unitScoreOverride: {},
        totalScore: 0,
        videoUrls: [],
        positions: [],
        scoreboardDisplay: ScoreboardDisplay.ProgressBar,
        progressBarSuffix: '',
        updatedAt: '',
        sortPriority: '1',
        expirationDays: -1,
        isFree: false,
        blockers: [],
        atomic: false,
        expectedMinutes: 0,
        ...overrides,
    };
}

const polgarM2 = requirement({
    name: 'Solve Polgar M2s through Problem {{count}}',
    startCount: 306,
    progressBarSuffix: 'Exercises',
    counts: { '600-700': 340, '1000-1100': 650, '1800-1900': 2100, '2400+': 3718 },
});
const polgarM1 = requirement({
    name: 'Solve Polgar M1s through Problem {{count}}',
    progressBarSuffix: 'Exercises',
    counts: { '0-300': 50, '900-1000': 306 },
});
const silmanPart1 = requirement({
    name: 'Read Silman Endgame, Part 1',
    progressBarSuffix: ' Pages',
    counts: { '1000-1100': 30, '1100-1200': 30 },
});
const silmanPart2 = requirement({
    name: 'Read Silman Endgame, Part 2',
    startCount: 30,
    progressBarSuffix: ' Pages',
    counts: { '1000-1100': 54, '1100-1200': 54, '1200-1300': 54, '1300-1400': 54 },
});
const woodpecker = requirement({
    name: 'Read Woodpecker Method',
    progressBarSuffix: 'Exercises',
    counts: { '2000-2100': 984, '2100-2200': 1128 },
});
/**
 * The plain row has one count for one cohort. Only the "through Exercise" row carries a count
 * across cohorts.
 */
const efcwPlain = requirement({
    name: "Everyone's First Chess Workbook",
    progressBarSuffix: 'Exercises',
    counts: { '600-700': 692 },
});
const efcwThrough = requirement({
    name: "Read Everyone's First Chess Workbook through Exercise {{count}}",
    progressBarSuffix: 'Exercises',
    counts: { '0-300': 114, '300-400': 300, '400-500': 500, '500-600': 738 },
});
const masterGames = requirement({
    name: 'Study Master Games',
    counts: { '1500-1600': 45 },
});
const winningChessTactics = requirement({
    name: 'Read Winning Chess Tactics',
    progressBarSuffix: 'Chapters',
    counts: { '1000-1100': 23 },
});
const logicalChess = requirement({
    name: 'Read Logical Chess Move by Move',
    progressBarSuffix: 'Games',
    counts: { '1000-1100': 33, '1100-1200': 33 },
});
const steinitz = requirement({
    name: 'Memorize Steinitz - von Bardeleben',
    scoreboardDisplay: ScoreboardDisplay.Checkbox,
    counts: { '1000-1100': 1 },
});
const customTask = {
    id: 'c',
    owner: 'student',
    name: 'My folder',
    description: '',
    counts: { '1000-1100': 3, '1100-1200': 5 },
    scoreboardDisplay: ScoreboardDisplay.ProgressBar,
    category: RequirementCategory.Games,
    updatedAt: '',
    numberOfCohorts: 1,
    progressBarSuffix: 'Exercises',
    startCount: 2,
} as CustomTask;

function itemList(count: number): StudyItem[] {
    return Array.from({ length: count }, (_, i) => ({
        kind: 'canonical',
        key: `k${i + 1}`,
        id: `k${i + 1}` as ItemId,
        name: `Problem ${i + 1}`,
        pgn: '',
        plan: { mode: 'read', side: 'white' },
        allowExport: false,
    }));
}

describe('taskCohort', () => {
    const member = (dojoCohort: string) => ({ dojoCohort }) as User;

    it("takes the member's cohort when the task counts it, and the lowest cohort otherwise", () => {
        expect(taskCohort(polgarM2, member('1000-1100'))).toBe('1000-1100');
        expect(taskCohort(polgarM2, member('1500-1600'))).toBe('600-700');
    });

    it("takes the member's cohort for a task counted across all cohorts", () => {
        const everywhere = requirement({ counts: { [ALL_COHORTS]: 3 } });
        expect(taskCohort(everywhere, member('1500-1600'))).toBe('1500-1600');
    });
});

describe('isWorkbook', () => {
    it('is true for a start above zero or a target that differs by cohort', () => {
        expect(isWorkbook(polgarM2)).toBe(true);
        expect(isWorkbook(polgarM1)).toBe(true);
        expect(isWorkbook(silmanPart2)).toBe(true);
        expect(isWorkbook(woodpecker)).toBe(true);
        expect(isWorkbook(efcwThrough)).toBe(true);
    });

    it('excludes a single-cohort task that starts at zero', () => {
        expect(isWorkbook(efcwPlain)).toBe(false);
    });

    it('excludes custom tasks and sets regardless of suffix', () => {
        expect(isWorkbook(masterGames)).toBe(false);
        expect(isWorkbook(winningChessTactics)).toBe(false);
        expect(isWorkbook(logicalChess)).toBe(false);
        expect(isWorkbook(steinitz)).toBe(false);
        expect(isWorkbook(customTask)).toBe(false);
    });

    it('is false when the count is kept per cohort', () => {
        expect(isWorkbook(requirement({ ...polgarM2, numberOfCohorts: 3 }))).toBe(false);
    });
});

describe('bookMapping', () => {
    it('maps a workbook with one item per unit', () => {
        expect(bookMapping(polgarM2, 3412)).toEqual({
            mapped: true,
            startCount: 306,
            unit: 'exercises',
        });
    });

    it('leaves a workbook unmapped when its item count differs from the number of units', () => {
        expect(bookMapping(silmanPart2, 49)).toEqual({
            mapped: false,
            startCount: 30,
            unit: 'pages',
        });
    });

    it('never maps a set', () => {
        expect(bookMapping(masterGames, 45)).toEqual({ mapped: false, startCount: 0, unit: '' });
    });
});

describe('countsItems', () => {
    it('counts the item for a custom task, a task without a suffix and a mapped workbook', () => {
        expect(countsItems(customTask, bookMapping(customTask, 3))).toBe(true);
        expect(countsItems(masterGames, bookMapping(masterGames, 45))).toBe(true);
        expect(countsItems(steinitz, bookMapping(steinitz, 1))).toBe(true);
        expect(countsItems(polgarM2, bookMapping(polgarM2, 3412))).toBe(true);
    });

    it('excludes minute goals from item counts', () => {
        const goal = requirement({ ...polgarM1, scoreboardDisplay: ScoreboardDisplay.Minutes });
        const custom = { ...customTask, scoreboardDisplay: ScoreboardDisplay.Minutes };
        expect(bookMapping(goal, 306).mapped).toBe(false);
        expect(countsItems(custom, bookMapping(custom, 5))).toBe(false);
    });

    it('leaves the count alone for a task counted in a named unit', () => {
        expect(countsItems(silmanPart1, bookMapping(silmanPart1, 30))).toBe(false);
        expect(countsItems(winningChessTactics, bookMapping(winningChessTactics, 422))).toBe(false);
        expect(countsItems(logicalChess, bookMapping(logicalChess, 79))).toBe(false);
        expect(countsItems(silmanPart2, bookMapping(silmanPart2, 49))).toBe(false);
        expect(countsItems(polgarM2, bookMapping(polgarM2, 100))).toBe(false);
    });
});

describe('dayEntry on the same local calendar day', () => {
    // At 23:30 on October 24 in New York, the UTC date is already October 25.
    beforeEach(() => {
        Settings.defaultZone = 'America/New_York';
    });
    afterEach(() => {
        Settings.defaultZone = 'system';
    });
    const now = DateTime.fromISO('2026-10-24T23:30:00', { zone: 'America/New_York' });
    const entry = (id: string, date: string, overrides: Partial<TimelineEntry> = {}) =>
        ({
            id,
            requirementId: 't',
            date,
            createdAt: date,
            studyInfo: { items: [studied('k1')] },
            ...overrides,
        }) as TimelineEntry;
    const tonight = entry('e3', '2026-10-25T03:00:00Z');
    const thisMorning = entry('e2', '2026-10-24T13:01:00+09:00');
    const lastNight = entry('e1', '2026-10-24T03:59:00Z');

    it('picks the newest Reader entry of the task, skipping other tasks and manual entries', () => {
        const entries = [
            entry('e5', '2026-10-25T03:20:00Z', { requirementId: 'other' }),
            entry('e4', '2026-10-25T03:10:00Z', { studyInfo: undefined }),
            tonight,
            thisMorning,
            lastNight,
        ];
        expect(dayEntry(entries, 't', now)?.id).toBe('e3');
        expect(dayEntry([thisMorning, lastNight], 't', now)?.id).toBe('e2');
    });

    it('adds items to a legacy single-item record without losing its time', () => {
        const date = '2026-10-25T03:00:00Z';
        const legacy = entry('legacy', date, {
            studyInfo: { itemKey: 'first', itemName: 'First chapter' },
            minutesSpent: 4,
        });
        expect(dayEntry([legacy], 't', now)).toMatchObject({
            id: 'legacy',
            studyInfo: { items: [{ key: 'first', name: 'First chapter', minutes: 4, at: date }] },
        });
    });

    it('picks the newest entry by creation time regardless of list order', () => {
        expect(dayEntry([thisMorning, tonight], 't', now)?.id).toBe('e3');
        expect(dayEntry([tonight, thisMorning], 't', now)?.id).toBe('e3');
    });

    it('is undefined when today has no Reader entry', () => {
        expect(dayEntry([lastNight], 't', now)).toBeUndefined();
        expect(dayEntry([entry('e6', '2026-10-25T04:01:00Z')], 't', now)).toBeUndefined();
    });

    it('reuses a saved Reader entry when the server omits its empty items list', () => {
        const empty = entry('e7', '2026-10-25T03:00:00Z', { studyInfo: { lastMark: 'undone' } });
        expect(dayEntry([empty], 't', now)).toEqual({
            ...empty,
            studyInfo: { items: [], lastMark: 'undone' },
        });
    });

    it('falls back to createdAt when the entry has no date', () => {
        expect(dayEntry([entry('e8', '2026-10-25T03:00:00Z', { date: '' })], 't', now)?.id).toBe(
            'e8',
        );
    });
});

describe('editDayEntry', () => {
    const at = '2026-10-24T18:30:00.000Z';
    const entry = {
        owner: 'student',
        id: '2026-10-24_e1',
        requirementId: 'r',
        cohort: '1000-1100',
        previousCount: 310,
        newCount: 311,
        dojoPoints: 1,
        totalDojoPoints: 5,
        minutesSpent: 7,
        totalMinutesSpent: 37,
        studyInfo: { items: [studied('k1', 7)] },
    } as TimelineEntry;
    const progress = {
        requirementId: 'r',
        counts: { ALL_COHORTS: 311 },
        minutesSpent: { '1000-1100': 37 },
        updatedAt: '2026-10-24T18:00:00.000Z',
    };

    it('adds an item and its minutes and scores the count against the entry start', () => {
        const edit = editDayEntry(entry, {
            studyInfo: { items: [studied('k1', 7), studied('k2', 5, at)] },
            newCount: 312,
            minutes: 5,
            task: polgarM2,
            cohort: '1000-1100',
            progress,
            at,
        });
        expect(edit.entry).toEqual({
            owner: 'student',
            id: '2026-10-24_e1',
            requirementId: 'r',
            cohort: '1000-1100',
            previousCount: 310,
            newCount: 312,
            dojoPoints: 2,
            totalDojoPoints: 6,
            minutesSpent: 12,
            totalMinutesSpent: 42,
            studyInfo: { items: [studied('k1', 7), studied('k2', 5, at)] },
        });
        expect(edit.progress).toEqual({
            requirementId: 'r',
            counts: { ALL_COHORTS: 312 },
            minutesSpent: { '1000-1100': 42 },
            updatedAt: at,
        });
    });

    it('keeps the entry and its minutes after removing the last item', () => {
        const edit = editDayEntry(
            { ...entry, createdAt: at },
            {
                studyInfo: { items: [], lastMark: 'undone' },
                newCount: 310,
                minutes: 0,
                task: polgarM2,
                cohort: '1000-1100',
                progress,
                at,
            },
        );
        expect(dayEntry([edit.entry], 'r', DateTime.fromISO(at))).toEqual({
            owner: 'student',
            id: '2026-10-24_e1',
            requirementId: 'r',
            createdAt: at,
            cohort: '1000-1100',
            previousCount: 310,
            newCount: 310,
            dojoPoints: 0,
            totalDojoPoints: 4,
            minutesSpent: 7,
            totalMinutesSpent: 37,
            studyInfo: { items: [], lastMark: 'undone' },
        });
        expect(edit.progress).toEqual({
            requirementId: 'r',
            counts: { ALL_COHORTS: 310 },
            minutesSpent: { '1000-1100': 37 },
            updatedAt: at,
        });
    });

    it('keys a per-cohort task by its cohort, and gives a custom task no points', () => {
        const perCohort = editDayEntry(entry, {
            studyInfo: { items: [studied('k1', 7)] },
            newCount: 312,
            minutes: 0,
            task: requirement({ ...polgarM2, numberOfCohorts: -1 }),
            cohort: '1000-1100',
            progress: {
                requirementId: 'r',
                counts: { '1000-1100': 311 },
                minutesSpent: {},
                updatedAt: '',
            },
            at,
        });
        expect(perCohort.progress.counts).toEqual({ '1000-1100': 312 });
        expect(perCohort.entry).toMatchObject({ dojoPoints: 2, totalDojoPoints: 6 });

        const custom = editDayEntry(entry, {
            studyInfo: { items: [studied('k1', 7)] },
            newCount: 4,
            minutes: 3,
            task: customTask,
            cohort: '1000-1100',
            progress: undefined,
            at,
        });
        expect(custom.entry).toMatchObject({
            dojoPoints: 0,
            totalDojoPoints: 0,
            minutesSpent: 10,
            totalMinutesSpent: 40,
        });
        expect(custom.progress).toEqual({
            requirementId: 'c',
            counts: { ALL_COHORTS: 4 },
            minutesSpent: { '1000-1100': 3 },
            updatedAt: at,
        });
    });
});

describe('cohortSlice and pointerDone', () => {
    const items = itemList(3412);
    const mapping = bookMapping(polgarM2, items.length);

    it('cuts the book at the cohort target', () => {
        expect(cohortSlice(items, polgarM2, '1000-1100', mapping)).toHaveLength(344);
        expect(cohortSlice(items, polgarM2, '1800-1900', mapping)).toHaveLength(1794);
        expect(cohortSlice(items, polgarM2, '2400+', mapping)).toHaveLength(3412);
    });

    it('leaves an unmapped book whole', () => {
        const pages = itemList(49);
        expect(cohortSlice(pages, silmanPart2, '1000-1100', bookMapping(silmanPart2, 49))).toBe(
            pages,
        );
    });

    it('marks every item at or below the pointer when nothing is marked', () => {
        const done = pointerDone(items, 420, mapping, new Set());
        expect(done.size).toBe(114);
        expect(done.has('k114')).toBe(true);
        expect(done.has('k115')).toBe(false);
        expect(pointerDone(items, 306, mapping, new Set()).size).toBe(0);
        expect(pointerDone(items, 420, bookMapping(silmanPart2, 49), new Set()).size).toBe(0);
    });

    it('infers only the progress missing from explicit marks', () => {
        // With a starting count of 306, 312 means six completed items. One mark past the pointer
        // leaves five to infer from the start.
        expect([...pointerDone(items, 312, mapping, new Set(['k15']))]).toEqual([
            'k1',
            'k2',
            'k3',
            'k4',
            'k5',
        ]);
        // Skip the marked item and include the next unmarked one.
        expect([...pointerDone(items, 312, mapping, new Set(['k3']))]).toEqual([
            'k1',
            'k2',
            'k4',
            'k5',
            'k6',
        ]);
    });

    it('infers no extra progress when the marks account for the full count', () => {
        const skipped = new Set(['k1', 'k2', 'k8', 'k9', 'k10', 'k11', 'k12']);
        expect(pointerDone(items, 313, mapping, skipped).size).toBe(0);
        expect(pointerDone(items, 308, mapping, new Set(['k1', 'k2', 'k3'])).size).toBe(0);
    });
});

describe('taskTitle and singularUnit', () => {
    it('puts the cohort count into the name', () => {
        expect(taskTitle(polgarM2, '1000-1100')).toBe('Solve Polgar M2s through Problem 650');
        expect(taskTitle(polgarM2, '2400+')).toBe('Solve Polgar M2s through Problem 3718');
        expect(taskTitle(masterGames, '1500-1600')).toBe('Study Master Games');
    });

    it('returns the singular unit name', () => {
        expect(singularUnit('exercises')).toBe('exercise');
        expect(singularUnit('pages')).toBe('page');
        expect(singularUnit('')).toBe('');
    });
});

describe('planMode', () => {
    const POSITION =
        '[Event "Problem 307"]\n[White "Mate in two"]\n[Result "*"]\n' +
        '[FEN "r1bq3r/pp1nbkp1/2p1p2p/8/2BP4/1PN3P1/P3QP1P/3R1RK1 w - - 0 20"]\n[SetUp "1"]\n\n' +
        '20. Qxe6+ Kf8 21. Qf7# *\n';
    const GAME = '[Event "A"]\n[White "Keres"]\n[Black "Smyslov"]\n[Result "*"]\n\n1. e4 e5 *';
    const opens = (pgn: string) => planMode(resolvePlan(pgn, {}));

    it('opens a game with a custom starting position in Solve', () => {
        expect(opens(POSITION)).toEqual({ kind: 'solve', playBothSides: false });
    });

    it('opens a game from the initial position in Read', () => {
        expect(opens(GAME)).toEqual({ kind: 'read' });
        const startFen =
            '[FEN "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"]\n[SetUp "1"]\n\n1. e4 *';
        expect(opens(startFen)).toEqual({ kind: 'read' });
    });

    it('lets a StudyMode tag decide', () => {
        expect(opens('[StudyMode "solve"]\n' + GAME)).toEqual({
            kind: 'solve',
            playBothSides: false,
        });
        expect(opens('[StudyMode "read"]\n' + POSITION)).toEqual({ kind: 'read' });
        expect(opens('[StudyMode "memorize"]\n' + GAME)).toEqual({
            kind: 'memorize',
            playBothSides: true,
        });
    });

    it('opens a Book preset and can leave it for either Read or Solve', () => {
        const book = planMode({ mode: 'book', side: 'black' });
        expect(book).toEqual({ kind: 'book' });
        expect(resolveMode(book, 'read')).toEqual({ kind: 'read' });
        expect(resolveMode(book, 'solve')).toEqual({ kind: 'solve', playBothSides: false });
    });

    it('opens a lesson in the lesson player and allows Read', () => {
        const lesson = opens('[StudyMode "lesson"]\n' + GAME);
        expect(lesson).toEqual({ kind: 'lesson' });
        expect(resolveMode(lesson, 'read')).toEqual({ kind: 'read' });
        expect(resolveMode(lesson, 'lesson')).toEqual({ kind: 'lesson' });
    });

    it('reads a tag only from the header block', () => {
        const commented = GAME.replace('1. e4 e5 *', '1. e4 {\n[StudyMode "solve"]\n} e5 *');
        expect(opens(commented)).toEqual({ kind: 'read' });
    });

    it('plays a Solve item from the side to move', () => {
        expect(resolvePlan(POSITION, {}).side).toBe('white');
        expect(resolvePlan(POSITION.replace(' w - - 0 20', ' b - - 0 20'), {}).side).toBe('black');
        expect(resolvePlan(GAME, {}).side).toBe('white');
    });

    it('uses the selected mode over the preset', () => {
        const chosen: StudyMode[] = [
            { kind: 'read' },
            { kind: 'solve', playBothSides: false },
            { kind: 'memorize', playBothSides: true },
            { kind: 'lesson' },
            { kind: 'book' },
        ];
        for (const { kind: mode } of chosen) {
            const preset = planMode({ mode, side: 'white' });
            expect(resolveMode(preset, undefined)).toBe(preset);
            expect(chosen.map(({ kind }) => resolveMode(preset, kind))).toEqual(chosen);
        }
    });
});
