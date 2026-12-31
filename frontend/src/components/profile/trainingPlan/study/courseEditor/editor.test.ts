import { prepareCourseForSave } from '@/app/[locale]/(scoreboard)/admin/courses/courseEditor';
import { restorePgn } from '@/board/pgn/restorePgn';
import {
    Course,
    CourseModule,
    CourseModuleType,
    CourseStatus,
    CourseType,
} from '@/database/course';
import { GameInfo } from '@/database/game';
import { TimelineEntry } from '@/database/timeline';
import { SubscriptionStatus, User } from '@/database/user';
import { logger } from '@/logging/logger';
import { Chess, CommentType, Move } from '@jackstenglein/chess';
import type { CourseAboutKey } from '@jackstenglein/chess-dojo-common/src/database/course';
import { AxiosError, AxiosHeaders } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { courseBook, itemsOf } from '../book';
import { findCopies } from '../copies';
import { doneKeys } from '../selectors';
import { adopt, COURSE_BYTE_LIMIT, readCourse, storedBytes } from './courseDoc';
import { CourseChannel, CourseNotice, createCourseStore, WritableCourseStore } from './courseStore';
import {
    CourseEditor,
    deleteCourseVia,
    Mint,
    newCourseVia,
    openCourseVia,
    SessionEnv,
} from './editor';
import { CourseApi, CourseGateway, httpCourseGateway, WriteResult } from './gateway';
import { readMoveTexts, readPgnImport } from './itemPgn';
import { readLesson } from './lesson';
import { CourseRef, ItemId, SaveState, SectionId } from './model';
import { createFakeCourseServer, FakeCourseServer } from './testing/fakeCourseServer';
import { allowSubscriberCourses } from './testing/memberCourses';

beforeEach(allowSubscriberCourses);

const id = (value: string) => value as ItemId;
const sid = (value: string) => value as SectionId;

function user(username: string, fields: Partial<User> = {}): User {
    return {
        username,
        displayName: username,
        isAdmin: false,
        subscriptionStatus: SubscriptionStatus.Subscribed,
        ...fields,
    } as User;
}

const memberA = user('memberA');
const admin = user('admin', { isAdmin: true });

function item(key: string, title: string, moves: string, extraTags = ''): string {
    return `[StudyKey "${key}"]\n[StudyTitle "${title}"]${extraTags}\n\n${moves}`;
}

function module(
    moduleId: string,
    pgns: string[],
    fields: Partial<CourseModule> = {},
): CourseModule {
    return {
        id: moduleId,
        name: '',
        type: CourseModuleType.PgnViewer,
        description: '',
        postscript: '',
        pgns,
        coach: '',
        boardOrientation: 'white',
        ...fields,
    };
}

const MEMBER_REF: CourseRef = { type: 'MEMBER', id: 'memberA.course-0001' };

function memberCourse(): Course {
    return {
        type: CourseType.Member,
        id: MEMBER_REF.id,
        owner: 'memberA',
        ownerDisplayName: 'memberA',
        stripeId: '',
        name: 'Openings',
        description: '',
        color: 'None',
        cohorts: [],
        cohortRange: '',
        includedWithSubscription: false,
        availableForFreeUsers: false,
        status: CourseStatus.Draft,
        itemsKeyed: true,
        chapters: [
            {
                name: 'One',
                modules: [
                    module('s1', [
                        item('a', 'A', '1. e4 e5 *'),
                        item('b', 'B', '1. d4 d5 *'),
                        item('c', 'C', '1. c4 c5 *'),
                    ]),
                ],
            },
            { name: 'Two', modules: [module('s2', [item('d', 'D', '1. Nf3 Nf6 *')])] },
        ],
    };
}

const STUDY_REF: CourseRef = { type: 'STUDY', id: 'study-legacy' };

/** The admin form stores Dojo courses without item IDs. Positions determine the keys. */
function legacyStudy(): Course {
    return {
        type: CourseType.Study,
        id: STUDY_REF.id,
        owner: 'jesse',
        ownerDisplayName: 'Jesse',
        stripeId: '',
        name: 'Legacy study',
        description: 'Made in the admin form.',
        color: 'None',
        cohorts: ['1500-1600'],
        cohortRange: '1500-1600',
        includedWithSubscription: true,
        availableForFreeUsers: false,
        status: CourseStatus.Published,
        chapters: [
            {
                name: 'Games',
                modules: [
                    module('g1', [
                        '[Event "A"]\n\n1. e4 e5 *',
                        '[Event "B"]\n\n1. d4 d5 *',
                        '[Event "C"]\n\n1. c4 c5 *',
                    ]),
                ],
            },
            {
                name: 'Lessons',
                modules: [
                    module('g2', [
                        '[Event "L"]\n\n1. e4 { Take the centre. [%dojoHint Push%20the%20king pawn] } e5 *',
                    ]),
                ],
            },
        ],
    };
}

function counterMint(prefix: string): Mint {
    let items = 0;
    let modules = 0;
    let courses = 0;
    return {
        itemId: () => id(`${prefix}item${++items}`),
        moduleId: () => `${prefix}-module-${++modules}`,
        courseSuffix: () => `${prefix}-course-${String(++courses).padStart(4, '0')}`,
    };
}

function recording(gateway: CourseGateway) {
    const writes: WriteResult['kind'][] = [];
    const sent: Course[] = [];
    const wrapped: CourseGateway = {
        ...gateway,
        async write(course) {
            sent.push(structuredClone(course));
            const result = await gateway.write(course);
            writes.push(result.kind);
            return result;
        },
    };
    return { gateway: wrapped, writes, sent };
}

interface Fixture {
    server: FakeCourseServer;
    store: WritableCourseStore;
    open(who: User, ref?: CourseRef, prefix?: string, manual?: boolean): Promise<Opened>;
}

interface Opened {
    editor: CourseEditor;
    writes: WriteResult['kind'][];
    sent: Course[];
    states: SaveState['status'][];
}

function setup(initial: Course = memberCourse(), owner: User = memberA): Fixture {
    const server = createFakeCourseServer();
    const seeded = server.put(owner, initial);
    if (seeded.status !== 200) throw new Error(JSON.stringify(seeded.body));
    const store = createCourseStore({ channel: null, visibility: null });
    return {
        server,
        store,
        async open(
            who,
            ref = initial.type === CourseType.Study ? STUDY_REF : MEMBER_REF,
            prefix = 'x',
            manual = false,
        ) {
            const recorder = recording(httpCourseGateway(server.api(() => who)));
            const env: SessionEnv = { gateway: recorder.gateway, store, mint: counterMint(prefix) };
            const opened = await openCourseVia(env, { user: who, manual }, ref);
            if (!opened.ok) throw new Error(opened.error);
            const states: SaveState['status'][] = [];
            opened.editor.subscribe(() => states.push(opened.editor.getState().save.status));
            return { editor: opened.editor, writes: recorder.writes, sent: recorder.sent, states };
        },
    };
}

function storedOutline(server: FakeCourseServer, ref: CourseRef = MEMBER_REF) {
    const stored = server.stored(ref.type, ref.id);
    if (!stored) throw new Error('not stored');
    return readCourse(stored);
}

function titles(outline: ReturnType<typeof readCourse>): string[][] {
    return outline.sections.map((section) => section.items.map((view) => view.title));
}

function itemOf(outline: ReturnType<typeof readCourse>, itemId: string) {
    const found = outline.sections.flatMap((s) => s.items).find((view) => view.id === itemId);
    if (!found) throw new Error(`no item ${itemId}`);
    return found;
}

function move(editor: CourseEditor, item: string, section: string, before?: string) {
    const result = editor.apply({
        type: 'moveItems',
        items: [id(item)],
        to: { section: sid(section), before: before ? id(before) : undefined },
    });
    expect(result.ok).toBe(true);
}

function movetext(pgn: string): string {
    return pgn.replace(/^(\s*\[[^\]]*\]\s*)*/, '').trim();
}

function boardOf(editor: CourseEditor, itemId: string): Chess {
    return new Chess({ pgn: itemOf(editor.getState().outline, itemId).pgn });
}

/** Each test store broadcasts to every other store. */
function channelHub(): () => CourseChannel {
    const entries = new Set<{ from: object; listener: (notice: CourseNotice) => void }>();
    return () => {
        const self = {};
        return {
            post(notice) {
                for (const entry of entries) if (entry.from !== self) entry.listener(notice);
            },
            listen(listener) {
                const entry = { from: self, listener };
                entries.add(entry);
                return () => entries.delete(entry);
            },
        };
    };
}

function lastMove(chess: Chess): Move {
    const move = chess.lastMove();
    if (!move) throw new Error('no move');
    return move;
}

function firstMove(chess: Chess): Move {
    const move = chess.firstMove();
    if (!move) throw new Error('no move');
    return move;
}

/** Advance past the debounce delay to apply the last board edit to the draft. */
async function settleBoard() {
    await vi.advanceTimersByTimeAsync(300);
}

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
});

describe('Item identity across saves', () => {
    it('opens and closes a legacy course without saving', async () => {
        const fixture = setup(legacyStudy(), admin);
        const before = JSON.stringify(fixture.server.stored(STUDY_REF.type, STUDY_REF.id));
        const writes = fixture.server.writes;

        const { editor } = await fixture.open(admin);
        await editor.close();
        await vi.advanceTimersByTimeAsync(60_000);

        expect(fixture.server.writes).toBe(writes);
        expect(fixture.server.requests.map((request) => request.method)).toEqual(['GET']);
        expect(JSON.stringify(fixture.server.stored(STUDY_REF.type, STUDY_REF.id))).toBe(before);
    });

    it('keeps a done mark on the same item through inserts, moves and deletions', async () => {
        const fixture = setup(legacyStudy(), admin);
        const legacy = itemsOf(courseBook(legacyStudy()));
        const [keyA, keyB, keyC] = legacy.map((view) => view.key);
        expect([keyA, keyB, keyC]).toEqual([
            'course:STUDY/study-legacy/g1/0',
            'course:STUDY/study-legacy/g1/1',
            'course:STUDY/study-legacy/g1/2',
        ]);
        const entries = [keyA, keyB, keyC].map((itemKey) => ({
            requirementId: 'task',
            studyInfo: { itemKey, itemName: '' },
        })) as TimelineEntry[];
        const { editor } = await fixture.open(admin);
        const [a, b, c] = editor.getState().outline.sections[0].items.map((view) => view.id);
        const lessons = editor.getState().outline.sections[1].id;

        editor.apply({
            type: 'addItems',
            to: { section: sid('g1'), before: a },
            games: [{ pgn: '1. g3 *', settings: {} }],
            untitled: 'Game',
        });
        editor.apply({ type: 'moveItems', items: [b], to: { section: lessons } });
        editor.apply({ type: 'deleteItems', items: [c] });
        expect((await editor.flush()).status).toBe('saved');

        const book = storedOutline(fixture.server, STUDY_REF).sections.flatMap((s) => s.items);
        const keys = new Set(book.map((view) => view.key));
        const marked = [...doneKeys(entries, 'task')].filter((key) => keys.has(key));
        expect(marked).toEqual([keyA, keyB]);
        expect(movetext(book.find((view) => view.key === keyA)?.pgn ?? '')).toBe('1. e4 e5 *');
        expect(movetext(book.find((view) => view.key === keyB)?.pgn ?? '')).toBe('1. d4 d5 *');
    });

    it('finds the original working copy after a reorder', async () => {
        const fixture = setup(legacyStudy(), admin);
        const keyB = 'course:STUDY/study-legacy/g1/1';
        const games = [
            { cohort: '1500-1600', id: 'copy-1', headers: { StudyItem: keyB } },
        ] as unknown as GameInfo[];
        const { editor } = await fixture.open(admin);
        const [a, b] = editor.getState().outline.sections[0].items.map((view) => view.id);

        editor.apply({ type: 'moveItems', items: [b], to: { section: sid('g1'), before: a } });
        await editor.flush();

        const copies = findCopies(games);
        const book = storedOutline(fixture.server, STUDY_REF).sections.flatMap((s) => s.items);
        const resolved = book.filter((view) => copies.has(view.key));
        expect(resolved.map((view) => movetext(view.pgn))).toEqual(['1. d4 d5 *']);
        expect(copies.get(keyB)).toEqual({ cohort: '1500-1600', id: 'copy-1' });
        expect(book[0].key).toBe(keyB);
    });

    it('preserves the IDs of newly added items across a save conflict', async () => {
        const fixture = setup();
        const a = await fixture.open(memberA, MEMBER_REF, 'a');
        const b = await fixture.open(admin, MEMBER_REF, 'b');

        const added = a.editor.apply({
            type: 'addItems',
            to: { section: sid('s2') },
            games: [
                { pgn: '1. b3 *', settings: {} },
                { pgn: '1. g3 *', settings: {} },
            ],
            untitled: 'Game',
        });
        b.editor.apply({
            type: 'moveItems',
            items: [id('c')],
            to: { section: sid('s1'), before: id('a') },
        });
        await b.editor.flush();
        await a.editor.flush();

        expect(added.ok && added.created.items).toEqual(['aitem1', 'aitem2']);
        const stored = storedOutline(fixture.server);
        expect(stored.sections[1].items.map((view) => [view.id, movetext(view.pgn)])).toEqual([
            ['d', '1. Nf3 Nf6 *'],
            ['aitem1', '1. b3 *'],
            ['aitem2', '1. g3 *'],
        ]);
        expect(titles(stored)[0]).toEqual(['C', 'A', 'B']);
        expect(a.editor.getState().save.status).toBe('saved');
    });
});

describe('board snapshots and waiting saves', () => {
    it('replays two renames and two moves of one chapter across an unrelated save', async () => {
        const fixture = setup();
        const local = await fixture.open(memberA);
        const remote = await fixture.open(admin);
        remote.editor.apply({ type: 'setCourseSettings', settings: { name: 'New course name' } });
        expect((await remote.editor.flush()).status).toBe('saved');

        local.editor.apply({ type: 'renameItem', item: id('a'), title: 'A1' });
        move(local.editor, 'a', 's1');
        fixture.server.schedule({ kind: 'delay', ms: 1000 }, 'PUT');
        const flush = local.editor.flush();
        local.editor.apply({ type: 'renameItem', item: id('a'), title: 'A2' });
        move(local.editor, 'a', 's2');
        local.editor.apply({ type: 'deleteItems', items: [id('b')] });
        await vi.advanceTimersByTimeAsync(1000);

        expect((await flush).status).toBe('saved');
        expect(local.editor.getState().report).toEqual({ skipped: [], overwritten: [] });
        expect(local.writes).toEqual(['conflict', 'saved']);
        expect(titles(storedOutline(fixture.server))).toEqual([['C'], ['D', 'A2']]);
    });

    it.each([
        { response: 'saved', rename: 'b', remove: ['a', 'b'], remaining: ['C'] },
        { response: 'conflict', rename: 'a', remove: ['a'], remaining: ['B', 'C'] },
    ])(
        'deletes edited chapters while waiting for the $response response',
        async ({ response, rename, remove, remaining }) => {
            const fixture = setup();
            const { editor, writes } = await fixture.open(memberA);
            if (response === 'conflict') {
                const remote = await fixture.open(admin);
                remote.editor.apply({
                    type: 'setCourseSettings',
                    settings: { name: 'New course name' },
                });
                expect((await remote.editor.flush()).status).toBe('saved');
            }
            const board = boardOf(editor, 'a');
            editor.bindBoard(id('a'), board);
            board.move('Nf3');
            board.setComment('Develop the knight');
            await settleBoard();
            editor.apply({ type: 'renameItem', item: id(rename), title: 'Renamed' });
            fixture.server.schedule({ kind: 'delay', ms: 1000 }, 'PUT');
            const flush = editor.flush();
            editor.apply({ type: 'deleteItems', items: remove.map(id) });
            await vi.advanceTimersByTimeAsync(1000);

            expect((await flush).status).toBe('saved');
            expect(writes).toEqual([response, 'saved']);
            expect(editor.getState().report).toEqual({ skipped: [], overwritten: [] });
            expect(titles(storedOutline(fixture.server))).toEqual([remaining, ['D']]);
        },
    );

    it.each([
        { status: 400, flushAfterCorrection: false },
        { status: 400, flushAfterCorrection: true },
        { status: 413, flushAfterCorrection: false },
        { status: 413, flushAfterCorrection: true },
    ])(
        'flush waits for a board correction made before HTTP $status (later flush $flushAfterCorrection)',
        async ({ status, flushAfterCorrection }) => {
            const fixture = setup();
            const api = fixture.server.api(() => memberA);
            const { editor, writes } = await openOn(fixture, {
                ...api,
                async setCourse(course) {
                    if (itemOf(readCourse(course), 'a').pgn.includes('Too long for this fixture')) {
                        throw axiosError(status, { message: 'Board comment rejected' });
                    }
                    return api.setCourse(course);
                },
            });
            const chess = boardOf(editor, 'a');
            const handle = editor.bindBoard(id('a'), chess);
            const states: SaveState['status'][] = [];
            editor.subscribe(() => states.push(editor.getState().save.status));
            handle.setTexts(lastMove(chess), { comment: 'Too long for this fixture' });
            const first = editor.flush();
            const second = flushAfterCorrection ? undefined : editor.flush();
            handle.setTexts(lastMove(chess), { comment: 'OK' });
            const answers = await Promise.all([first, second ?? editor.flush()]);
            const immediateWrites = writes.slice();
            await vi.advanceTimersByTimeAsync(120000);
            expect(writes).toEqual([status === 400 ? 'invalid' : 'tooLarge', 'saved']);
            expect(states).not.toContain('blocked');
            expect(itemOf(storedOutline(fixture.server), 'a').pgn).toContain('{ OK }');
            expect({ answers: answers.map((state) => state.status), immediateWrites }).toEqual({
                answers: ['saved', 'saved'],
                immediateWrites: [status === 400 ? 'invalid' : 'tooLarge', 'saved'],
            });
        },
    );

    it('keeps four flushes pending across two delayed saves and intervening board moves', async () => {
        const fixture = setup();
        const { editor, writes } = await fixture.open(memberA);
        const chess = boardOf(editor, 'a');
        editor.bindBoard(id('a'), chess);
        for (let i = 0; i < 2; i++) fixture.server.schedule({ kind: 'delay', ms: 1000 }, 'PUT');
        editor.apply({ type: 'renameItem', item: id('b'), title: 'B2' });
        const answers: { status: string; moves: string }[] = [];
        const flush = () =>
            editor.flush().then((state) => {
                answers.push({
                    status: state.status,
                    moves: movetext(itemOf(storedOutline(fixture.server), 'a').pgn),
                });
            });
        const first = flush();
        await vi.advanceTimersByTimeAsync(750);
        chess.move('Nf3');
        const second = flush();
        chess.move('Nc6');
        await vi.advanceTimersByTimeAsync(250);
        expect(answers).toEqual([]);
        const third = flush();
        await vi.advanceTimersByTimeAsync(900);
        chess.move('Bb5');
        const fourth = flush();
        chess.move('a6');
        await vi.advanceTimersByTimeAsync(100);
        await Promise.all([first, second, third, fourth]);
        expect(answers).toEqual(
            Array(4).fill({ status: 'saved', moves: '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 *' }),
        );
        await vi.advanceTimersByTimeAsync(120000);
        expect(writes).toEqual(['saved', 'saved', 'saved']);
        expect(fixture.server.maxInFlight).toBe(1);
    });

    it('skips the write when the board returns to its initial position', async () => {
        const fixture = setup();
        const { editor, states, sent } = await fixture.open(memberA);
        const chess = boardOf(editor, 'a');
        editor.bindBoard(id('a'), chess);
        chess.move('Nf3');
        chess.delete(lastMove(chess));
        expect(states).toEqual(['unsaved', 'saved']);
        expect(await editor.flush()).toEqual({ status: 'saved' });
        await vi.advanceTimersByTimeAsync(120000);
        expect(sent).toHaveLength(0);
    });

    it('retries a rejected save with the board correction and resolves both flushes', async () => {
        const fixture = setup();
        const api = fixture.server.api(() => memberA);
        const { editor, writes } = await openOn(fixture, {
            ...api,
            async setCourse(course) {
                if (itemOf(readCourse(course), 'a').pgn.includes('{ Long }')) {
                    await new Promise((resolve) => setTimeout(resolve, 1000));
                    throw axiosError(413, { message: 'Refused' });
                }
                return api.setCourse(course);
            },
        });
        const chess = boardOf(editor, 'a');
        const handle = editor.bindBoard(id('a'), chess);
        handle.setTexts(lastMove(chess), { comment: 'Long' });
        const first = editor.flush();
        handle.setTexts(lastMove(chess), { comment: 'OK' });
        await settleBoard();
        const second = editor.flush();
        await vi.advanceTimersByTimeAsync(700);
        expect(await Promise.all([first, second])).toEqual([
            { status: 'saved' },
            { status: 'saved' },
        ]);
        expect(writes).toEqual(['tooLarge', 'saved']);
        expect(itemOf(storedOutline(fixture.server), 'a').pgn).toContain('{ OK }');
    });

    it('returns a conflict to all waiters and saves the latest board under keepMine', async () => {
        const fixture = setup();
        const mine = await fixture.open(memberA, MEMBER_REF, 'mine');
        const theirs = await fixture.open(admin, MEMBER_REF, 'theirs');
        const theirsBoard = boardOf(theirs.editor, 'a');
        theirs.editor.bindBoard(id('a'), theirsBoard);
        theirsBoard.move('Bc4');
        await theirs.editor.close();
        const chess = boardOf(mine.editor, 'a');
        mine.editor.bindBoard(id('a'), chess);
        mine.editor.apply({ type: 'renameItem', item: id('b'), title: 'Local' });
        fixture.server.schedule({ kind: 'delay', ms: 1000 }, 'PUT');
        const first = mine.editor.flush();
        await vi.advanceTimersByTimeAsync(900);
        chess.move('Nf3');
        chess.move('Nc6');
        const second = mine.editor.flush();
        await vi.advanceTimersByTimeAsync(100);
        const answers = await Promise.all([first, second]);
        expect(answers.map((value) => value.status)).toEqual(['conflict', 'conflict']);
        chess.move('Bb5');
        expect(await mine.editor.resolveConflict('keepMine')).toEqual({ status: 'saved' });
        expect(movetext(itemOf(storedOutline(fixture.server), 'a').pgn)).toBe(
            '1. e4 e5 2. Nf3 Nc6 3. Bb5 *',
        );
        expect(mine.writes).toEqual(['conflict', 'saved']);
    });

    it('removes the observer and rejects text edits when the binding ends', async () => {
        for (const exit of ['close', 'discard', 'release', 'load', 'replace'] as const) {
            const fixture = setup();
            const { editor } = await fixture.open(memberA);
            const chess = boardOf(editor, 'a');
            const before = chess.observers.slice();
            const handle = editor.bindBoard(id('a'), chess);
            expect(chess.observers).toHaveLength(before.length + 1);
            switch (exit) {
                case 'close':
                    await editor.close();
                    break;
                case 'discard':
                    editor.discardBoardEdits(id('a'));
                    break;
                case 'release':
                    handle.release();
                    break;
                case 'load':
                    chess.loadPgn(itemOf(editor.getState().outline, 'b').pgn);
                    break;
                case 'replace':
                    editor.bindBoard(id('b'), boardOf(editor, 'b'));
                    break;
            }
            expect(chess.observers).toEqual(before);
            const pgn = chess.renderPgn();
            expect(handle.setIntro('Stale')).toEqual({ ok: false, error: { kind: 'released' } });
            expect(handle.setTexts(lastMove(chess), { comment: 'Stale' })).toEqual({
                ok: false,
                error: { kind: 'released' },
            });
            expect(chess.renderPgn()).toBe(pgn);
            expect((await editor.flush()).status).toBe('saved');
            expect(putCount(fixture)).toBe(0);
        }
    });

    it('keeps the old handle inactive after rebinding the same board and chapter', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const chess = boardOf(editor, 'a');
        const old = editor.bindBoard(id('a'), chess);
        const live = editor.bindBoard(id('a'), chess);
        expect(old.release()).toBe(true);
        expect(old.setTexts(lastMove(chess), { comment: 'Old' })).toEqual({
            ok: false,
            error: { kind: 'released' },
        });
        expect(old.setIntro('Old')).toEqual({ ok: false, error: { kind: 'released' } });
        expect(live.setIntro('Live')).toEqual({ ok: true });
        expect((await editor.close()).status).toBe('saved');
        expect(itemOf(storedOutline(fixture.server), 'a').pgn).toContain('Live');
        expect(chess.observers).toHaveLength(0);
    });

    it('saves drawings made before close and ignores later changes', async () => {
        const fixture = setup();
        const { editor, writes } = await fixture.open(memberA);
        const chess = boardOf(editor, 'a');
        const handle = editor.bindBoard(id('a'), chess);
        fixture.server.schedule({ kind: 'delay', ms: 1000 }, 'PUT');
        editor.apply({ type: 'renameItem', item: id('b'), title: 'Changed' });
        const first = editor.flush();
        chess.setDrawables(['Ge2e4'], undefined, lastMove(chess));
        const closed = editor.close();
        expect(chess.observers).toHaveLength(0);
        chess.setDrawables(['Rd2d4'], undefined, lastMove(chess));
        expect(handle.setIntro('Stale')).toEqual({ ok: false, error: { kind: 'released' } });
        await vi.advanceTimersByTimeAsync(1000);
        expect(await Promise.all([first, closed])).toEqual([
            { status: 'saved' },
            { status: 'saved' },
        ]);
        const pgn = itemOf(storedOutline(fixture.server), 'a').pgn;
        expect(pgn).toContain('Ge2e4');
        expect(pgn).not.toContain('Rd2d4');
        await vi.advanceTimersByTimeAsync(120000);
        expect(writes).toEqual(['saved', 'saved']);
    });
});

describe('flushing from a subscriber', () => {
    it('saves moves made by a subscriber before flush resolves', async () => {
        const fixture = setup();
        const { editor, writes } = await fixture.open(memberA);
        const chess = boardOf(editor, 'a');
        editor.bindBoard(id('a'), chess);
        editor.apply({ type: 'renameItem', item: id('b'), title: 'B2' });
        const unsubscribe = editor.subscribe(() => {
            if (editor.getState().save.status === 'saved') {
                unsubscribe();
                chess.move('Nf3');
            }
        });
        const answer = await editor.flush();
        expect({
            status: answer.status,
            moves: movetext(itemOf(storedOutline(fixture.server), 'a').pgn),
            writes,
        }).toEqual({ status: 'saved', moves: '1. e4 e5 2. Nf3 *', writes: ['saved', 'saved'] });
    });

    it('resolves both flushes only after the server confirms the save', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const chess = boardOf(editor, 'a');
        editor.bindBoard(id('a'), chess);
        chess.move('Nf3');
        let inner: Promise<SaveState> | undefined;
        const unsubscribe = editor.subscribe(() => {
            if (editor.getState().save.status === 'unsaved') {
                unsubscribe();
                inner = editor.flush();
            }
        });
        fixture.server.schedule({ kind: 'delay', ms: 1000 }, 'PUT');
        const outer = editor.flush();
        expect(inner).toBeDefined();
        const answers: string[] = [];
        if (!inner) throw new Error('subscriber did not flush');
        for (const waiter of [outer, inner])
            void waiter.then((state) => answers.push(state.status));
        await vi.advanceTimersByTimeAsync(10);
        const early = answers.slice();
        await vi.advanceTimersByTimeAsync(1000);
        expect({ early, answers }).toEqual({ early: [], answers: ['saved', 'saved'] });
    });
});

describe('board bindings and retries', () => {
    it('releases the old board, move and intro writers after a conflict remount', async () => {
        const fixture = setup();
        const mine = await fixture.open(memberA, MEMBER_REF, 'mine');
        const theirs = await fixture.open(admin, MEMBER_REF, 'theirs');
        const chess = boardOf(mine.editor, 'a');
        const handle = mine.editor.bindBoard(id('a'), chess);
        const other = boardOf(theirs.editor, 'a');
        theirs.editor.bindBoard(id('a'), other);
        other.move('Bc4');
        expect(await theirs.editor.close()).toEqual({ status: 'saved' });
        chess.move('Nf3');
        expect((await mine.editor.flush()).status).toBe('conflict');
        expect((await mine.editor.resolveConflict('takeTheirs')).status).toBe('saved');
        expect(chess.observers).toHaveLength(0);
        expect(handle.setIntro('Wrong')).toEqual({ ok: false, error: { kind: 'released' } });
        expect(handle.setTexts(lastMove(chess), { comment: 'Wrong' })).toEqual({
            ok: false,
            error: { kind: 'released' },
        });
        expect(movetext(itemOf(storedOutline(fixture.server), 'a').pgn)).toBe('1. e4 e5 2. Bc4 *');
    });

    it('stops after two refusals and flushes pending comments on close', async () => {
        const fixture = setup();
        const { editor, writes } = await fixture.open(memberA);
        fixture.server.schedule({ kind: 'fail', status: 413 }, 'PUT');
        fixture.server.schedule({ kind: 'fail', status: 400 }, 'PUT');
        const chess = boardOf(editor, 'a');
        const handle = editor.bindBoard(id('a'), chess);
        handle.setIntro('First');
        const first = editor.flush();
        handle.setIntro('Second');
        const second = editor.flush();
        const closing = editor.close();
        const answers = await Promise.all([first, second, closing]);
        expect(answers).toEqual(
            Array(3).fill({
                status: 'blocked',
                reason: { kind: 'invalid', message: 'Temporary server error' },
            }),
        );
        expect(itemOf(editor.getState().outline, 'a').pgn).toContain('Second');
        await vi.advanceTimersByTimeAsync(120000);
        expect(writes).toEqual(['tooLarge', 'invalid']);
        expect(chess.observers).toHaveLength(0);
    });

    it('autosaves board drawings and their removal without other edits', async () => {
        const fixture = setup();
        const { editor, sent } = await fixture.open(memberA);
        const chess = boardOf(editor, 'a');
        editor.bindBoard(id('a'), chess);
        chess.setDrawables(['Ge2e4'], ['Rd4'], lastMove(chess));
        await vi.advanceTimersByTimeAsync(300 + 2000);
        const drawn = itemOf(storedOutline(fixture.server), 'a').pgn;
        expect(drawn).toContain('[%cal Ge2e4]');
        expect(drawn).toContain('Rd4');
        chess.setDrawables([], [], lastMove(chess));
        expect(editor.getState().save.status).toBe('unsaved');
        await vi.advanceTimersByTimeAsync(300 + 2000);
        const clean = itemOf(storedOutline(fixture.server), 'a').pgn;
        expect(clean).not.toContain('Ge2e4');
        expect(clean).not.toContain('Rd4');
        expect(sent).toHaveLength(2);
    });
});

describe('the board', () => {
    it('saves board moves with the item tags from the draft', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const chess = boardOf(editor, 'a');
        editor.bindBoard(id('a'), chess);

        editor.apply({ type: 'renameItem', item: id('a'), title: 'Open game' });
        editor.apply({ type: 'setItemSettings', items: [id('a')], settings: { mode: 'solve' } });
        chess.move('Nf3');
        await settleBoard();
        await editor.flush();

        let stored = itemOf(storedOutline(fixture.server), 'a');
        expect(stored.title).toBe('Open game');
        expect(stored.settings.mode).toBe('solve');
        expect(movetext(stored.pgn)).toBe('1. e4 e5 2. Nf3 *');

        const outline = editor.getState().outline;
        chess.setHeader('StudyMode', 'read');
        chess.setHeader('StudyTitle', 'x');
        chess.setHeader('StudyKey', 'zzz');
        chess.setHeader('Event', 'Casual game');
        chess.move('Nc6');
        await settleBoard();
        await editor.flush();

        stored = itemOf(storedOutline(fixture.server), 'a');
        expect(stored.title).toBe('Open game');
        expect(stored.settings.mode).toBe('solve');
        expect(stored.key).toBe('course:MEMBER/memberA.course-0001/a');
        expect(stored.pgn).toContain('[Event "Casual game"]');
        expect(movetext(stored.pgn)).toBe('1. e4 e5 2. Nf3 Nc6 *');
        expect(editor.getState().outline.sections.map((s) => s.items.map((v) => v.title))).toEqual(
            outline.sections.map((s) => s.items.map((v) => v.title)),
        );
        expect(itemOf(editor.getState().outline, 'a').settings).toEqual(
            itemOf(outline, 'a').settings,
        );
    });

    it('rejects an unreadable board PGN', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const chess = boardOf(editor, 'a');
        editor.bindBoard(id('a'), chess);
        const good = itemOf(editor.getState().outline, 'a').pgn;

        chess.setComment('has } brace', CommentType.After, chess.lastMove());
        await settleBoard();

        expect(itemOf(editor.getState().outline, 'a').pgn).toBe(good);
        const save = editor.getState().save;
        expect(save.status).toBe('blocked');
        expect(save.status === 'blocked' && save.reason.kind).toBe('unreadableItem');
        expect(save.status === 'blocked' && save.reason).toMatchObject({ item: 'a' });
        expect((await editor.flush()).status).toBe('blocked');
        expect(fixture.server.requests.filter((r) => r.method === 'PUT')).toHaveLength(0);

        chess.setComment('has no brace', CommentType.After, chess.lastMove());
        await settleBoard();
        expect((await editor.flush()).status).toBe('saved');
        expect(itemOf(storedOutline(fixture.server), 'a').pgn).toContain('has no brace');
    });

    it('rejects unsafe comments without changing or saving the draft', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const chess = boardOf(editor, 'a');
        const bound = editor.bindBoard(id('a'), chess);
        const rendered = chess.renderPgn();

        const result = bound.setTexts(lastMove(chess), { comment: 'has } brace', hint: 'x' });
        const intro = bound.setIntro('looks like [%cal Ge2e4]');
        await settleBoard();
        await vi.advanceTimersByTimeAsync(10_000);

        expect(result).toEqual({ ok: false, error: { kind: 'unsafeText', found: '}' } });
        expect(intro).toEqual({ ok: false, error: { kind: 'unsafeText', found: '[%' } });
        expect(chess.renderPgn()).toBe(rendered);
        expect(editor.getState().save.status).toBe('saved');
        expect(fixture.server.requests.filter((r) => r.method === 'PUT')).toHaveLength(0);
    });

    it('saves lesson text on the corresponding move', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const chess = boardOf(editor, 'a');
        const bound = editor.bindBoard(id('a'), chess);
        const e5 = lastMove(chess);

        expect(
            bound.setTexts(e5, { comment: 'Symmetry.', hint: 'Mirror (it)', wrong: 'Not that' }),
        ).toEqual({ ok: true });
        expect(bound.setIntro('The open game.')).toEqual({ ok: true });
        bound.release();
        await editor.flush();

        const stored = new Chess({ pgn: itemOf(storedOutline(fixture.server), 'a').pgn });
        expect(readMoveTexts(lastMove(stored))).toEqual({
            comment: 'Symmetry.',
            hint: 'Mirror (it)',
            wrong: 'Not that',
        });
        expect(stored.getComment(CommentType.After, null)).toBe('The open game.');
    });

    it('imports a guided lesson and restores its questions and start after a reload', async () => {
        const RUY =
            '{Welcome} 1. e4 {Center [%cal Ge2e4]} e5 (1... c5) 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 *';
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const added = editor.apply({
            type: 'addItems',
            to: { section: sid('s1') },
            games: readPgnImport(RUY).games,
            defaults: { mode: 'lesson', side: 'white', defaultStep: 'guided' },
            untitled: 'Lesson',
        });
        if (!added.ok) throw new Error(added.error.kind);
        const [key] = added.created.items;
        expect(itemOf(editor.getState().outline, key).pgn).toContain('{Center [%cal Ge2e4]}');

        const chess = boardOf(editor, key);
        const bound = editor.bindBoard(key, chess);
        const moves = chess.history();
        for (const ply of [8, 10]) bound.setTexts(moves[ply], { step: 'question' });
        bound.release();
        await editor.flush();

        const reopened = (await fixture.open(memberA, MEMBER_REF, 'y')).editor;
        const stored = boardOf(reopened, key);
        const steps = () => {
            const lesson = readLesson(stored, { mode: 'lesson', side: 'white' });
            const kinds = [];
            for (let step = lesson.after(null); step; step = lesson.after(step.expected)) {
                if (step.by === 'student') kinds.push(step.guided ? 'guided' : 'question');
            }
            return kinds;
        };
        expect(itemOf(reopened.getState().outline, key).settings.defaultStep).toBe('guided');
        expect(steps()).toEqual([
            ...Array<string>(4).fill('guided'),
            'question',
            'question',
            'guided',
        ]);

        const rebound = reopened.bindBoard(key, stored);
        rebound.setStart(stored.history()[7], true);
        rebound.setGuidedArrows(true);
        rebound.release();
        await reopened.flush();
        const final = new Chess({ pgn: itemOf(storedOutline(fixture.server), key).pgn });
        const lesson = readLesson(final, { mode: 'lesson', side: 'white' });
        expect(lesson).toMatchObject({ start: { san: 'Nf6' }, arrows: true });
        expect(lesson.leadIn).toBeUndefined();
        expect(lesson.after(null)?.expected.san).toBe('O-O');
        expect(final.history()).toHaveLength(14);
        expect(final.history()[1].variations).toHaveLength(1);
        expect(final.getComment(CommentType.After, null)).toBe('Welcome');
    });

    it('saves, undoes and removes the mark on an accepted alternative', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const chess = boardOf(editor, 'a');
        const bound = editor.bindBoard(id('a'), chess);
        const c5 = (game: Chess) => game.history()[1].variations[0][0];
        const saved = async () => {
            await editor.flush();
            const { pgn } = itemOf(storedOutline(fixture.server), 'a');
            return readMoveTexts(c5(new Chess({ pgn })));
        };
        const texts = { comment: 'Also good.', hint: 'Fight for d4', wrong: '' };
        chess.seek(firstMove(chess));
        chess.move('c5');
        bound.setTexts(c5(chess), texts);
        const unmarked = chess.renderPgn();

        expect(bound.setTexts(c5(chess), { accepted: true })).toEqual({ ok: true });
        expect(await saved()).toStrictEqual({ ...texts, accepted: true });

        restorePgn(chess, unmarked);
        expect(await saved()).toStrictEqual(texts);

        bound.setTexts(c5(chess), { accepted: true });
        expect(await saved()).toStrictEqual({ ...texts, accepted: true });
        bound.setTexts(c5(chess), { accepted: false });
        expect(await saved()).toStrictEqual(texts);
    });

    it('stops taking edits from a released board', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const chess = boardOf(editor, 'a');
        const bound = editor.bindBoard(id('a'), chess);

        bound.release();
        chess.move('Nf3');
        await settleBoard();

        expect(movetext(itemOf(editor.getState().outline, 'a').pgn)).toBe('1. e4 e5 *');
    });
});

describe('course settings', () => {
    it.each([
        { course: memberCourse(), author: memberA, ref: MEMBER_REF },
        { course: legacyStudy(), author: admin, ref: STUDY_REF },
    ])(
        'saves mode choices and export permission for $ref.type',
        async ({ course, author, ref }) => {
            const fixture = setup(course, author);
            const { editor } = await fixture.open(author, ref);
            expect(editor.getState().outline.settings.offeredModes).toBeUndefined();
            expect(editor.getState().outline.settings.allowExport).toBe(false);

            editor.apply({
                type: 'setCourseSettings',
                settings: { offeredModes: ['solve'], allowExport: true },
            });
            await editor.flush();
            expect(storedOutline(fixture.server, ref).settings).toMatchObject({
                offeredModes: ['solve'],
                allowExport: true,
            });

            editor.apply({
                type: 'setCourseSettings',
                settings: { offeredModes: [], allowExport: false },
            });
            await editor.flush();
            expect(storedOutline(fixture.server, ref).settings).toMatchObject({
                offeredModes: [],
                allowExport: false,
            });

            editor.apply({ type: 'setCourseSettings', settings: { offeredModes: undefined } });
            await editor.flush();
            expect(fixture.server.stored(ref.type, ref.id)).not.toHaveProperty('offeredModes');
        },
    );

    it('saves the default mode and applies it only to items that inherit it', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);

        editor.apply({ type: 'setItemSettings', items: [id('b')], settings: { mode: 'read' } });
        editor.apply({ type: 'setCourseSettings', settings: { defaultMode: 'solve' } });
        let outline = editor.getState().outline;
        expect(itemOf(outline, 'a').plan.mode).toBe('solve');
        expect(itemOf(outline, 'b').plan.mode).toBe('read');

        await editor.flush();
        const stored = storedOutline(fixture.server);
        expect(stored.settings.defaultMode).toBe('solve');
        expect(itemOf(stored, 'a').plan.mode).toBe('solve');

        editor.apply({ type: 'setCourseSettings', settings: { defaultMode: undefined } });
        outline = editor.getState().outline;
        expect(itemOf(outline, 'a').plan.mode).toBe('read');
        await editor.flush();
        expect(fixture.server.stored(MEMBER_REF.type, MEMBER_REF.id)).not.toHaveProperty(
            'defaultMode',
        );
    });

    it('saves the course status for the selected audience', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);

        editor.apply({ type: 'setCourseSettings', settings: { audience: 'members' } });
        await editor.flush();

        expect(fixture.server.stored(MEMBER_REF.type, MEMBER_REF.id)?.status).toBe('PUBLISHED');
    });

    it('keeps a Dojo study published on first edit if it had no stored status', async () => {
        const fixture = setup(legacyStudy(), admin);
        fixture.server.seed({ ...legacyStudy(), status: undefined });
        const { editor, sent } = await fixture.open(admin);
        expect(editor.getState().outline.settings.audience).toBe('members');
        expect(fixture.server.get(memberA, STUDY_REF.type, STUDY_REF.id).status).toBe(200);

        editor.apply({ type: 'setCourseSettings', settings: { name: 'Just a rename' } });

        expect((await editor.flush()).status).toBe('saved');
        expect(sent[0].status).toBe('PUBLISHED');
        expect(editor.getState().outline.settings.audience).toBe('members');
        expect(fixture.server.get(memberA, STUDY_REF.type, STUDY_REF.id).status).toBe(200);
    });
});

/** A course `under` bytes below the limit, with three big items and one small one. */
function nearLimit(under: number): Course {
    const big = (key: string, title: string, length: number) => {
        const head = item(key, title, '1. e4 { ');
        const tail = ' } *';
        return head + 'x'.repeat(length - head.length - tail.length) + tail;
    };
    const course = memberCourse();
    const filler = (length: number) => big('fill', 'Filler', length);
    course.chapters = [
        {
            name: 'One',
            modules: [
                module('s1', [
                    big('big1', 'Big 1', 150_000),
                    big('big2', 'Big 2', 120_000),
                    big('big3', 'Big 3', 100_000),
                    item('small', 'Small', '1. d4 *'),
                    filler(1000),
                ]),
            ],
        },
    ];
    const measured = storedBytes(adopt(course));
    const pgns = course.chapters[0].modules[0].pgns ?? [];
    pgns[4] = filler(1000 + COURSE_BYTE_LIMIT - under - measured);
    if (storedBytes(adopt(course)) !== COURSE_BYTE_LIMIT - under) throw new Error('setup');
    return course;
}

describe('Course size limit', () => {
    it('counts pending board comments when checking whether an import fits', async () => {
        const { editor } = await setup(nearLimit(2000)).open(memberA);
        const chess = boardOf(editor, 'small');
        editor.bindBoard(id('small'), chess);
        chess.setComment('x'.repeat(1200), CommentType.After, lastMove(chess));
        const added = editor.apply({
            type: 'addItems',
            to: { section: sid('s1') },
            games: [{ pgn: `1. e4 { ${'y'.repeat(1200)} } *`, settings: {} }],
            untitled: 'Game',
        });

        expect(added).toMatchObject({ ok: false, error: { kind: 'tooLarge' } });
        expect((await editor.flush()).status).toBe('saved');
    });

    it.each([200, 413])(
        'includes required Dojo fields in the size after naming a blank study (HTTP %i)',
        async (status) => {
            const fixture = setup();
            const gateway = httpCourseGateway(fixture.server.api(() => admin));
            const write = vi.spyOn(gateway, 'write');
            const result = newCourseVia(
                { gateway, store: fixture.store, mint: counterMint('size') },
                { user: admin },
                { family: 'dojo', name: '' },
            );
            if (!result.ok) throw new Error(result.error);
            const { editor } = result;
            const name = 'A study of early development';
            editor.apply({ type: 'setCourseSettings', settings: { name } });
            const bytes = editor.getState().outline.size.bytes;
            if (status === 413) fixture.server.schedule({ kind: 'fail', status }, 'PUT');
            const answer = await editor.flush();
            if (status === 413) {
                expect(answer).toMatchObject({
                    status: 'blocked',
                    reason: { kind: 'tooLarge', bytes },
                });
            } else {
                expect(answer.status).toBe('saved');
            }
            expect(write).toHaveBeenCalledOnce();
            expect(bytes).toBe(storedBytes(write.mock.calls[0][0]));
        },
    );

    it('rejects an addition over the limit and names the largest items', async () => {
        const fixture = setup(nearLimit(1000));
        const { editor } = await fixture.open(memberA);
        const outline = editor.getState().outline;

        const added = editor.apply({
            type: 'addItems',
            to: { section: sid('s1') },
            games: [{ pgn: `1. e4 { ${'y'.repeat(5000)} } *`, settings: {} }],
            untitled: 'Game',
        });

        expect(added.ok).toBe(false);
        if (added.ok || added.error.kind !== 'tooLarge') throw new Error('not refused');
        expect(added.error.limit).toBe(400_000);
        expect(added.error.bytes).toBeGreaterThan(400_000);
        expect(added.error.bytes).toBeLessThan(405_000);
        expect(added.error.largest).toEqual([
            { item: 'big1', title: 'Big 1', bytes: 150_000 },
            { item: 'big2', title: 'Big 2', bytes: 120_000 },
            { item: 'big3', title: 'Big 3', bytes: 100_000 },
        ]);
        expect(editor.getState().outline).toBe(outline);
        await vi.advanceTimersByTimeAsync(10_000);
        expect(fixture.server.requests.filter((r) => r.method === 'PUT')).toHaveLength(0);
    });

    it('keeps an oversized board edit and saves it after a deletion frees space', async () => {
        const fixture = setup(nearLimit(1000));
        const { editor } = await fixture.open(memberA);
        const chess = boardOf(editor, 'big1');
        const bound = editor.bindBoard(id('big1'), chess);

        bound.setTexts(lastMove(chess), { hint: 'z'.repeat(3000) });
        await settleBoard();
        const flushed = await editor.flush();

        expect(itemOf(editor.getState().outline, 'big1').pgn).toContain('z'.repeat(3000));
        expect(flushed.status).toBe('blocked');
        if (flushed.status !== 'blocked' || flushed.reason.kind !== 'tooLarge') throw new Error();
        expect(flushed.reason.largest[0].item).toBe('big1');
        expect(fixture.server.requests.filter((r) => r.method === 'PUT')).toHaveLength(0);

        expect(editor.apply({ type: 'deleteItems', items: [id('big2')] }).ok).toBe(true);
        expect((await editor.flush()).status).toBe('saved');
        const stored = storedOutline(fixture.server);
        expect(itemOf(stored, 'big1').pgn).toContain('z'.repeat(3000));
        expect(stored.sections[0].items.map((view) => view.id)).not.toContain('big2');
    });
});

describe('replaying chapter order', () => {
    function moveB(editor: CourseEditor, before?: ItemId, section = sid('s1')) {
        editor.apply({ type: 'moveItems', items: [id('b')], to: { section, before } });
    }

    it('asks before replacing a saved reorder with a different order', async () => {
        const fixture = setup();
        const local = await fixture.open(memberA);
        const remote = await fixture.open(admin);
        moveB(local.editor);
        moveB(remote.editor, id('a'));
        expect((await remote.editor.flush()).status).toBe('saved');

        expect(await local.editor.flush()).toMatchObject({
            status: 'conflict',
            report: { overwrittenFields: [{ item: 'b', field: 'placement', title: 'B' }] },
        });
        expect(titles(storedOutline(fixture.server))[0]).toEqual(['B', 'A', 'C']);
        expect((await local.editor.resolveConflict('takeTheirs')).status).toBe('saved');
        expect(titles(local.editor.getState().outline)[0]).toEqual(['B', 'A', 'C']);
    });

    it.each([
        { section: 's1', before: 'a', expected: [['B', 'A', 'C'], ['D']] },
        {
            section: 's2',
            before: 'd',
            expected: [
                ['A', 'C'],
                ['B', 'D'],
            ],
        },
    ])(
        'merges matching moves before $before in $section without asking',
        async ({ section, before, expected }) => {
            const fixture = setup();
            const local = await fixture.open(memberA);
            const remote = await fixture.open(admin);
            moveB(local.editor);
            moveB(local.editor, id(before), sid(section));
            moveB(remote.editor, id(before), sid(section));
            expect((await remote.editor.flush()).status).toBe('saved');

            expect((await local.editor.flush()).status).toBe('saved');
            expect(titles(storedOutline(fixture.server))).toEqual(expected);
        },
    );

    it('moves a chapter across sections while another chapter changes position', async () => {
        const fixture = setup();
        const local = await fixture.open(memberA);
        const remote = await fixture.open(admin);
        move(remote.editor, 'c', 's1', 'a');
        expect((await remote.editor.flush()).status).toBe('saved');
        move(local.editor, 'b', 's2');
        expect((await local.editor.flush()).status).toBe('saved');
        expect(titles(storedOutline(fixture.server))).toEqual([
            ['C', 'A'],
            ['D', 'B'],
        ]);
    });

    it('merges independent chapter reorders', async () => {
        const fixture = setup();
        const local = await fixture.open(memberA);
        const remote = await fixture.open(admin);
        move(remote.editor, 'c', 's1', 'a');
        expect((await remote.editor.flush()).status).toBe('saved');
        move(local.editor, 'a', 's1');
        expect((await local.editor.flush()).status).toBe('saved');
        expect(titles(storedOutline(fixture.server))[0]).toEqual(['C', 'B', 'A']);
    });

    it('asks when both authors moved the same chapter within its section', async () => {
        const fixture = setup();
        const local = await fixture.open(memberA);
        const remote = await fixture.open(admin);
        move(remote.editor, 'c', 's1', 'b');
        expect((await remote.editor.flush()).status).toBe('saved');
        move(local.editor, 'c', 's1', 'a');
        expect(await local.editor.flush()).toMatchObject({
            status: 'conflict',
            report: { overwrittenFields: [{ item: 'c', field: 'placement' }] },
        });
    });

    it('moves a chapter after another editor moved its neighbor out of the section', async () => {
        const fixture = setup();
        const local = await fixture.open(memberA);
        const remote = await fixture.open(admin);
        move(remote.editor, 'a', 's2');
        expect((await remote.editor.flush()).status).toBe('saved');
        move(local.editor, 'c', 's1', 'b');
        expect((await local.editor.flush()).status).toBe('saved');
        expect(titles(storedOutline(fixture.server))).toEqual([
            ['C', 'B'],
            ['D', 'A'],
        ]);
    });

    it('merges a move after the preceding chapter was deleted and another was inserted', async () => {
        const fixture = setup();
        const local = await fixture.open(memberA);
        const remote = await fixture.open(admin);
        moveB(local.editor);
        remote.editor.apply({ type: 'deleteItems', items: [id('a')] });
        remote.editor.apply({
            type: 'addItems',
            to: { section: sid('s1'), before: id('c') },
            games: [{ pgn: '1. g3 *', title: 'X', settings: {} }],
            untitled: 'Chapter',
        });
        expect((await remote.editor.flush()).status).toBe('saved');

        expect((await local.editor.flush()).status).toBe('saved');
        expect(titles(storedOutline(fixture.server))[0]).toEqual(['X', 'C', 'B']);
    });
});

describe('two editors', () => {
    it.each([
        { course: memberCourse(), author: memberA, ref: MEMBER_REF },
        { course: legacyStudy(), author: admin, ref: STUDY_REF },
    ])(
        'rebases and reloads mode and export choices for $ref.type',
        async ({ course, author, ref }) => {
            const fixture = setup(course, author);
            const chapters = await fixture.open(author, ref, 'chapters');
            const settings = await fixture.open(author, ref, 'settings');
            const item = chapters.editor.getState().outline.sections[0].items[0].id;
            chapters.editor.apply({ type: 'renameItem', item, title: 'First chapter' });
            expect((await chapters.editor.flush()).status).toBe('saved');

            settings.editor.apply({
                type: 'setCourseSettings',
                settings: { offeredModes: [], allowExport: true },
            });
            expect((await settings.editor.flush()).status).toBe('saved');
            expect(settings.writes).toEqual(['conflict', 'saved']);

            const reopened = await fixture.open(author, ref, 'reopened');
            const { outline } = reopened.editor.getState();
            expect(outline.sections[0].items[0].title).toBe('First chapter');
            expect(outline.settings).toMatchObject({ offeredModes: [], allowExport: true });

            chapters.editor.apply({ type: 'renameItem', item, title: 'Revised chapter' });
            expect((await chapters.editor.flush()).status).toBe('saved');
            reopened.editor.apply({
                type: 'setCourseSettings',
                settings: { offeredModes: undefined },
            });
            expect((await reopened.editor.flush()).status).toBe('saved');
            expect(reopened.writes).toEqual(['conflict', 'saved']);
            expect(fixture.server.stored(ref.type, ref.id)).not.toHaveProperty('offeredModes');
        },
    );

    it('replays later edits after an acknowledged move and an unrelated save', async () => {
        const fixture = setup();
        const local = await fixture.open(memberA, MEMBER_REF, 'local');
        const remote = await fixture.open(admin, MEMBER_REF, 'remote');
        local.editor.apply({ type: 'renameItem', item: id('a'), title: 'A1' });
        move(local.editor, 'a', 's2');
        expect((await local.editor.flush()).status).toBe('saved');
        remote.editor.apply({ type: 'renameItem', item: id('d'), title: 'D1' });
        expect((await remote.editor.flush()).status).toBe('saved');
        local.editor.apply({ type: 'renameItem', item: id('a'), title: 'A2' });
        local.editor.apply({
            type: 'setItemSettings',
            items: [id('a')],
            settings: { mode: 'lesson' },
        });
        move(local.editor, 'a', 's1');
        expect((await local.editor.flush()).status).toBe('saved');
        expect(local.editor.getState().report).toEqual({ skipped: [], overwritten: [] });
        local.editor.apply({ type: 'deleteItems', items: [id('a')] });
        expect((await local.editor.flush()).status).toBe('saved');
        expect(local.editor.getState().report).toEqual({ skipped: [], overwritten: [] });
        expect(titles(storedOutline(fixture.server))).toEqual([['B', 'C'], ['D1']]);
    });

    it('merges edits to different fields and chapters from two tabs of the same user', async () => {
        const fixture = setup();
        const tab1 = await fixture.open(memberA, MEMBER_REF, 'one');
        const tab2 = await fixture.open(memberA, MEMBER_REF, 'two');
        tab1.editor.apply({ type: 'renameItem', item: id('a'), title: 'A1' });
        move(tab1.editor, 'c', 's1', 'a');
        expect((await tab1.editor.flush()).status).toBe('saved');
        tab2.editor.apply({
            type: 'setItemSettings',
            items: [id('a')],
            settings: { mode: 'lesson' },
        });
        tab2.editor.apply({ type: 'deleteItems', items: [id('b')] });
        move(tab2.editor, 'd', 's1');
        expect((await tab2.editor.flush()).status).toBe('saved');
        expect(tab2.editor.getState().report).toEqual({ skipped: [], overwritten: [] });
        expect(titles(storedOutline(fixture.server))).toEqual([['C', 'A1', 'D'], []]);
    });

    it('asks before deleting a chapter renamed in another tab of the same user', async () => {
        const fixture = setup();
        const tab1 = await fixture.open(memberA, MEMBER_REF, 'one');
        const tab2 = await fixture.open(memberA, MEMBER_REF, 'two');
        tab1.editor.apply({ type: 'renameItem', item: id('a'), title: 'A1' });
        expect((await tab1.editor.flush()).status).toBe('saved');
        tab2.editor.apply({ type: 'deleteItems', items: [id('a')] });
        expect(await tab2.editor.flush()).toMatchObject({
            status: 'conflict',
            report: { skipped: [{ error: { kind: 'itemChanged', item: 'a', title: 'A1' } }] },
        });
        expect(itemOf(storedOutline(fixture.server), 'a').title).toBe('A1');
    });

    it('merges edits to different items without a prompt', async () => {
        const fixture = setup();
        const a = await fixture.open(memberA, MEMBER_REF, 'a');
        const b = await fixture.open(admin, MEMBER_REF, 'b');
        const requestsBefore = fixture.server.requests.length;

        a.editor.apply({ type: 'setItemSettings', items: [id('a')], settings: { mode: 'solve' } });
        await a.editor.flush();
        b.editor.apply({
            type: 'moveItems',
            items: [id('c')],
            to: { section: sid('s1'), before: id('a') },
        });
        const end = await b.editor.flush();

        expect(b.writes).toEqual(['conflict', 'saved']);
        const bRequests = fixture.server.requests
            .slice(requestsBefore)
            .filter((request) => request.caller === 'admin');
        expect(bRequests.map((request) => request.method)).toEqual(['PUT', 'PUT']);
        expect(end.status).toBe('saved');
        expect(b.states).not.toContain('conflict');
        const stored = storedOutline(fixture.server);
        expect(itemOf(stored, 'a').settings.mode).toBe('solve');
        expect(titles(stored)[0]).toEqual(['C', 'A', 'B']);
    });

    async function sameItemOnTwoBoards() {
        const fixture = setup();
        const a = await fixture.open(memberA, MEMBER_REF, 'a');
        const b = await fixture.open(admin, MEMBER_REF, 'b');
        const boardA = boardOf(a.editor, 'a');
        const boardB = boardOf(b.editor, 'a');
        a.editor.bindBoard(id('a'), boardA);
        b.editor.bindBoard(id('a'), boardB);

        boardA.move('Nf3');
        a.editor.apply({ type: 'renameItem', item: id('d'), title: 'Renamed by A' });
        await settleBoard();
        await a.editor.flush();
        boardB.move('Bc4');
        await settleBoard();
        const conflict = await b.editor.flush();
        expect(conflict).toMatchObject({ status: 'conflict', report: { overwritten: ['a'] } });
        return { fixture, b };
    }

    it('takeTheirs shows the stored course and remounts the board', async () => {
        const { fixture, b } = await sameItemOnTwoBoards();
        const epoch = b.editor.getState().epoch;

        expect((await b.editor.resolveConflict('takeTheirs')).status).toBe('saved');

        const stored = storedOutline(fixture.server);
        const mine = b.editor.getState().outline;
        expect(mine.sections.map((s) => s.items.map((v) => [v.id, v.title, v.pgn]))).toEqual(
            stored.sections.map((s) => s.items.map((v) => [v.id, v.title, v.pgn])),
        );
        expect(movetext(itemOf(mine, 'a').pgn)).toBe('1. e4 e5 2. Nf3 *');
        expect(b.editor.getState().epoch).toBeGreaterThan(epoch);
    });

    it("keepMine saves local moves and preserves the other editor's unrelated changes", async () => {
        const { fixture, b } = await sameItemOnTwoBoards();

        expect((await b.editor.resolveConflict('keepMine')).status).toBe('saved');

        const stored = storedOutline(fixture.server);
        expect(movetext(itemOf(stored, 'a').pgn)).toBe('1. e4 e5 2. Bc4 *');
        expect(itemOf(stored, 'd').title).toBe('Renamed by A');
    });

    it('reports deleted targets and saves the remaining edits on keepMine', async () => {
        const fixture = setup();
        const a = await fixture.open(memberA, MEMBER_REF, 'a');
        const b = await fixture.open(admin, MEMBER_REF, 'b');

        a.editor.apply({ type: 'deleteItems', items: [id('a')] });
        await a.editor.flush();
        b.editor.apply({ type: 'renameItem', item: id('a'), title: 'Gone' });
        b.editor.apply({ type: 'setItemSettings', items: [id('b')], settings: { side: 'black' } });
        const conflict = await b.editor.flush();

        expect(conflict.status).toBe('conflict');
        if (conflict.status !== 'conflict') return;
        expect(conflict.report.skipped).toEqual([
            {
                op: { type: 'renameItem', item: 'a', title: 'Gone' },
                error: { kind: 'missingItem', item: 'a' },
            },
        ]);
        expect((await b.editor.resolveConflict('keepMine')).status).toBe('saved');
        const stored = storedOutline(fixture.server);
        expect(stored.sections[0].items.map((view) => view.id)).toEqual(['b', 'c']);
        expect(itemOf(stored, 'b').settings.side).toBe('black');
    });

    it('keeps a chapter with a saved board annotation when replaying its deletion', async () => {
        const fixture = setup();
        const local = await fixture.open(memberA, MEMBER_REF, 'local');
        const remote = await fixture.open(memberA, MEMBER_REF, 'remote');
        const board = boardOf(remote.editor, 'a');
        remote.editor.bindBoard(id('a'), board);
        board.move('Nf3');
        board.setComment('Play for the center');
        await settleBoard();
        expect((await remote.editor.flush()).status).toBe('saved');
        const annotated = itemOf(storedOutline(fixture.server), 'a').pgn;
        expect(annotated).toContain('Play for the center');

        local.editor.apply({ type: 'deleteItems', items: [id('a')] });
        expect.soft(await local.editor.flush()).toMatchObject({
            status: 'conflict',
            report: {
                skipped: [
                    {
                        op: { type: 'deleteItems', items: ['a'] },
                        error: { kind: 'itemChanged', item: 'a' },
                    },
                ],
            },
        });
        expect(titles(storedOutline(fixture.server))).toEqual([['A', 'B', 'C'], ['D']]);
        expect((await local.editor.resolveConflict('keepMine')).status).toBe('saved');
        expect(itemOf(storedOutline(fixture.server), 'a').pgn).toBe(annotated);
        expect(local.writes).toEqual(['conflict']);
    });

    it('deletes only unchanged chapters when a selected chapter was renamed', async () => {
        const fixture = setup();
        const local = await fixture.open(memberA, MEMBER_REF, 'local');
        const remote = await fixture.open(memberA, MEMBER_REF, 'remote');
        remote.editor.apply({ type: 'renameItem', item: id('b'), title: 'Renamed and kept' });
        remote.editor.apply({
            type: 'setItemSettings',
            items: [id('b')],
            settings: { mode: 'lesson' },
        });
        expect((await remote.editor.flush()).status).toBe('saved');
        const renamed = itemOf(storedOutline(fixture.server), 'b').pgn;

        local.editor.apply({ type: 'deleteItems', items: [id('a'), id('b')] });
        expect.soft(await local.editor.flush()).toMatchObject({
            status: 'conflict',
            report: {
                skipped: [
                    {
                        op: { type: 'deleteItems', items: ['b'] },
                        error: { kind: 'itemChanged', item: 'b', title: 'Renamed and kept' },
                    },
                ],
            },
        });
        expect(titles(storedOutline(fixture.server))).toEqual([
            ['A', 'Renamed and kept', 'C'],
            ['D'],
        ]);
        expect((await local.editor.resolveConflict('keepMine')).status).toBe('saved');
        const stored = storedOutline(fixture.server);
        expect(titles(stored)).toEqual([['Renamed and kept', 'C'], ['D']]);
        expect(itemOf(stored, 'b').pgn).toBe(renamed);

        local.editor.apply({ type: 'deleteItems', items: [id('b')] });
        expect((await local.editor.flush()).status).toBe('saved');
        expect(titles(storedOutline(fixture.server))).toEqual([['C'], ['D']]);
    });

    it('requires a fresh delete even if an earlier local edit masks the saved change', async () => {
        const fixture = setup();
        const local = await fixture.open(memberA, MEMBER_REF, 'local');
        const remote = await fixture.open(memberA, MEMBER_REF, 'remote');
        local.editor.apply({ type: 'renameItem', item: id('a'), title: 'Local A' });
        local.editor.apply({ type: 'deleteItems', items: [id('a')] });
        remote.editor.apply({ type: 'renameItem', item: id('a'), title: 'Remote A' });
        expect((await remote.editor.flush()).status).toBe('saved');

        expect(await local.editor.flush()).toMatchObject({
            status: 'conflict',
            report: { skipped: [{ error: { kind: 'itemChanged', item: 'a', title: 'Remote A' } }] },
        });
        expect((await local.editor.resolveConflict('keepMine')).status).toBe('saved');
        expect(storedOutline(fixture.server).sections[0].items.map((item) => item.id)).toContain(
            'a',
        );
    });

    it('keeps a section with a saved board edit when replaying its deletion', async () => {
        const fixture = setup();
        const local = await fixture.open(memberA, MEMBER_REF, 'local');
        const remote = await fixture.open(memberA, MEMBER_REF, 'remote');
        const board = boardOf(remote.editor, 'a');
        remote.editor.bindBoard(id('a'), board);
        board.move('Nf3');
        await settleBoard();
        expect((await remote.editor.flush()).status).toBe('saved');

        local.editor.apply({ type: 'deleteSection', section: sid('s1') });
        expect(await local.editor.flush()).toMatchObject({
            status: 'conflict',
            report: { skipped: [{ error: { kind: 'sectionChanged', section: 's1' } }] },
        });
        expect(movetext(itemOf(storedOutline(fixture.server), 'a').pgn)).toBe('1. e4 e5 2. Nf3 *');
    });

    it('skips a section deletion if a chapter has moved into it', async () => {
        const seed = memberCourse();
        (seed.chapters ?? [])[1].modules[0].pgns = [];
        const fixture = setup(seed);
        const a = await fixture.open(memberA, MEMBER_REF, 'a');
        const b = await fixture.open(admin, MEMBER_REF, 'b');
        b.editor.apply({ type: 'moveItems', items: [id('b')], to: { section: sid('s2') } });
        expect((await b.editor.flush()).status).toBe('saved');

        a.editor.apply({ type: 'deleteSection', section: sid('s2') });
        const conflict = await a.editor.flush();

        expect(conflict).toMatchObject({
            status: 'conflict',
            report: {
                skipped: [
                    {
                        op: { type: 'deleteSection', section: 's2' },
                        error: { kind: 'sectionChanged', section: 's2' },
                    },
                ],
            },
        });
        expect(titles(storedOutline(fixture.server))).toEqual([['A', 'C'], ['B']]);
        expect((await a.editor.resolveConflict('keepMine')).status).toBe('saved');
        expect(titles(storedOutline(fixture.server))).toEqual([['A', 'C'], ['B']]);
    });

    it('skips a section deletion if another editor changed a chapter in it', async () => {
        const fixture = setup();
        const a = await fixture.open(memberA, MEMBER_REF, 'a');
        const b = await fixture.open(admin, MEMBER_REF, 'b');
        b.editor.apply({ type: 'renameItem', item: id('d'), title: 'D by B' });
        await b.editor.flush();

        a.editor.apply({ type: 'deleteSection', section: sid('s2') });

        expect(await a.editor.flush()).toMatchObject({ status: 'conflict' });
        expect(titles(storedOutline(fixture.server))[1]).toEqual(['D by B']);
    });

    it('deletes a section that still matches the original draft', async () => {
        const fixture = setup();
        const a = await fixture.open(memberA, MEMBER_REF, 'a');
        const b = await fixture.open(admin, MEMBER_REF, 'b');
        b.editor.apply({ type: 'renameItem', item: id('a'), title: 'A by B' });
        await b.editor.flush();

        a.editor.apply({ type: 'renameItem', item: id('d'), title: 'D before the delete' });
        a.editor.apply({ type: 'deleteSection', section: sid('s2') });

        expect((await a.editor.flush()).status).toBe('saved');
        expect(titles(storedOutline(fixture.server))).toEqual([['A by B', 'B', 'C']]);
    });

    it('reports deleted chapters and applies the bulk edit to the rest on keepMine', async () => {
        const fixture = setup();
        const a = await fixture.open(memberA, MEMBER_REF, 'a');
        const b = await fixture.open(admin, MEMBER_REF, 'b');
        a.editor.apply({ type: 'deleteItems', items: [id('a')] });
        await a.editor.flush();

        b.editor.apply({
            type: 'setItemSettings',
            items: [id('a'), id('b')],
            settings: { mode: 'solve' },
        });
        const conflict = await b.editor.flush();

        expect(conflict).toMatchObject({
            status: 'conflict',
            report: {
                skipped: [
                    {
                        op: { type: 'setItemSettings', items: ['a'], settings: { mode: 'solve' } },
                        error: { kind: 'missingItem', item: 'a' },
                    },
                ],
            },
        });
        expect(itemOf(storedOutline(fixture.server), 'b').settings.mode).toBe('inherit');
        expect((await b.editor.resolveConflict('keepMine')).status).toBe('saved');
        expect(itemOf(storedOutline(fixture.server), 'b').settings.mode).toBe('solve');
    });

    it('reports the chapters of a bulk move that the other editor deleted', async () => {
        const fixture = setup();
        const a = await fixture.open(memberA, MEMBER_REF, 'a');
        const b = await fixture.open(admin, MEMBER_REF, 'b');
        a.editor.apply({ type: 'deleteItems', items: [id('a')] });
        await a.editor.flush();

        b.editor.apply({
            type: 'moveItems',
            items: [id('a'), id('b')],
            to: { section: sid('s2') },
        });

        expect(await b.editor.flush()).toMatchObject({
            status: 'conflict',
            report: {
                skipped: [
                    {
                        op: { type: 'moveItems', items: ['a'], to: { section: 's2' } },
                        error: { kind: 'missingItem', item: 'a' },
                    },
                ],
            },
        });
    });
});

describe('manual sessions', () => {
    const open = (fixture: Fixture) => fixture.open(memberA, MEMBER_REF, 'm', true);
    const rename = (editor: CourseEditor, itemId: string, title: string) =>
        expect(editor.apply({ type: 'renameItem', item: id(itemId), title }).ok).toBe(true);
    const titleOf = (editor: CourseEditor, itemId: string) =>
        itemOf(editor.getState().outline, itemId).title;

    it('writes only on flush and includes the board as the author sees it', async () => {
        const fixture = setup();
        const { editor, sent } = await open(fixture);
        const chess = boardOf(editor, 'a');
        editor.bindBoard(id('a'), chess);
        rename(editor, 'a', 'Local');
        await vi.advanceTimersByTimeAsync(60_000);
        expect(sent).toEqual([]);

        chess.seek(lastMove(chess));
        chess.move('Nf3');
        expect(editor.getState().save.status).toBe('unsaved');
        expect((await editor.flush()).status).toBe('saved');
        expect(sent).toHaveLength(1);
        const stored = itemOf(storedOutline(fixture.server), 'a');
        expect(stored.title).toBe('Local');
        expect(movetext(stored.pgn)).toContain('2. Nf3');

        expect((await editor.flush()).status).toBe('saved');
        expect(sent).toHaveLength(1);
    });

    it('releases its board without saving when it closes', async () => {
        const fixture = setup();
        const { editor, sent } = await open(fixture);
        const chess = boardOf(editor, 'a');
        editor.bindBoard(id('a'), chess);
        chess.seek(lastMove(chess));
        chess.move('Nf3');
        expect((await editor.close()).status).toBe('unsaved');
        await vi.advanceTimersByTimeAsync(60_000);
        expect(sent).toEqual([]);
        expect(movetext(itemOf(editor.getState().outline, 'a').pgn)).toContain('2. Nf3');
    });

    it('repeats an unconfirmed save only on the next flush, then sends later edits', async () => {
        const fixture = setup();
        const { editor, sent, writes } = await open(fixture);
        fixture.server.schedule({ kind: 'drop' }, 'PUT');
        rename(editor, 'a', 'First');
        expect(await editor.flush()).toMatchObject({ status: 'failed', retrying: false });
        rename(editor, 'b', 'Second');
        await vi.advanceTimersByTimeAsync(120_000);
        expect(writes).toEqual(['unavailable']);
        expect(titleOf(editor, 'a')).toBe('First');

        expect((await editor.flush()).status).toBe('saved');
        expect(writes).toEqual(['unavailable', 'saved', 'saved']);
        expect(sent[1]).toEqual(sent[0]);
        expect(titles(storedOutline(fixture.server))[0]).toEqual(['First', 'Second', 'C']);
    });

    it('asks the server again when the author saves a refused draft', async () => {
        const fixture = setup();
        const { editor, writes } = await open(fixture);
        fixture.server.schedule({ kind: 'fail', status: 403 }, 'PUT');
        rename(editor, 'a', 'Local');
        expect((await editor.flush()).status).toBe('blocked');
        await vi.advanceTimersByTimeAsync(60_000);
        expect(writes).toEqual(['forbidden']);
        expect((await editor.flush()).status).toBe('saved');
    });

    it('sends nothing while the board cannot be read', async () => {
        const fixture = setup();
        const { editor, sent } = await open(fixture);
        const chess = boardOf(editor, 'a');
        editor.bindBoard(id('a'), chess);
        rename(editor, 'b', 'Local');
        chess.setComment('broken }');
        expect(await editor.flush()).toMatchObject({
            status: 'blocked',
            reason: { kind: 'unreadableItem' },
        });
        expect(sent).toEqual([]);
    });

    it('rebases an explicit save on a version saved elsewhere', async () => {
        const fixture = setup();
        const { editor, writes } = await open(fixture);
        const remote = await fixture.open(admin);
        rename(remote.editor, 'b', 'Theirs');
        await remote.editor.flush();
        rename(editor, 'a', 'Mine');
        expect((await editor.flush()).status).toBe('saved');
        expect(writes).toEqual(['conflict', 'saved']);
        expect(titles(storedOutline(fixture.server))[0]).toEqual(['Mine', 'Theirs', 'C']);
    });

    it('discards edits without a request, even after a conflict', async () => {
        const fixture = setup();
        const { editor, writes } = await open(fixture);
        const chess = boardOf(editor, 'a');
        editor.bindBoard(id('a'), chess);
        chess.seek(lastMove(chess));
        chess.move('Nf3');
        rename(editor, 'a', 'Mine');
        const { epoch } = editor.getState();
        editor.discardDraft();
        expect(editor.getState()).toMatchObject({ epoch: epoch + 1, save: { status: 'saved' } });
        expect(titleOf(editor, 'a')).toBe('A');
        expect(movetext(itemOf(editor.getState().outline, 'a').pgn)).toBe('1. e4 e5 *');
        expect(writes).toEqual([]);

        const remote = await fixture.open(admin);
        rename(remote.editor, 'a', 'Theirs');
        await remote.editor.flush();
        rename(editor, 'a', 'Mine');
        expect((await editor.flush()).status).toBe('conflict');
        editor.discardDraft();
        expect(editor.getState().save.status).toBe('saved');
        expect(titleOf(editor, 'a')).toBe('Theirs');
        await vi.advanceTimersByTimeAsync(60_000);
        expect(writes).toEqual(['conflict']);
    });

    describe('restoring a draft', () => {
        it('continues with the same edits, including a cleared setting', async () => {
            const course = memberCourse();
            course.chapters?.[0].modules[0].pgns?.splice(
                0,
                1,
                item('a', 'A', '1. e4 e5 *', '\n[StudyOfferedModes "book"]'),
            );
            const fixture = setup(course);
            const first = await open(fixture);
            expect(first.editor.takeDraft()).toBeUndefined();
            rename(first.editor, 'b', 'Local');
            first.editor.apply({
                type: 'setItemSettings',
                items: [id('a')],
                settings: { offeredModes: undefined },
            });
            const draft = first.editor.takeDraft();
            if (!draft) throw new Error('no draft');

            const { editor, sent } = await open(fixture);
            expect(editor.checkDraft(draft)).toBe('current');
            expect(editor.restoreDraft(draft)).toBe(true);
            expect(editor.getState()).toMatchObject({ epoch: 1, save: { status: 'unsaved' } });
            expect(titleOf(editor, 'b')).toBe('Local');
            expect(itemOf(editor.getState().outline, 'a').settings.offeredModes).toBeUndefined();
            await vi.advanceTimersByTimeAsync(60_000);
            expect(sent).toEqual([]);

            expect((await editor.flush()).status).toBe('saved');
            const stored = storedOutline(fixture.server);
            expect(itemOf(stored, 'b').title).toBe('Local');
            expect(itemOf(stored, 'a').settings.offeredModes).toBeUndefined();
        });

        it('checks for conflicts and shows the latest saved course on discard', async () => {
            const fixture = setup();
            const first = await open(fixture);
            rename(first.editor, 'a', 'Mine');
            const draft = first.editor.takeDraft() ?? '';
            const remote = await fixture.open(admin);
            rename(remote.editor, 'a', 'Theirs');
            await remote.editor.flush();

            const discarded = await open(fixture);
            expect(discarded.editor.checkDraft(draft)).toBe('changed');
            expect(discarded.editor.restoreDraft(draft)).toBe(true);
            discarded.editor.discardDraft();
            expect(titleOf(discarded.editor, 'a')).toBe('Theirs');
            expect(discarded.sent).toEqual([]);

            const { editor } = await open(fixture);
            editor.restoreDraft(draft);
            expect((await editor.flush()).status).toBe('conflict');
            expect(itemOf(storedOutline(fixture.server), 'a').title).toBe('Theirs');
            expect((await editor.resolveConflict('keepMine')).status).toBe('saved');
            expect(itemOf(storedOutline(fixture.server), 'a').title).toBe('Mine');
        });

        it('refuses text that is not a draft of this course', async () => {
            const fixture = setup();
            const { editor } = await open(fixture);
            rename(editor, 'a', 'Mine');
            const draft = editor.takeDraft() ?? '';
            editor.discardDraft();
            for (const text of ['', 'null', '{}', draft.replaceAll(MEMBER_REF.id, 'memberA.x')]) {
                expect(editor.checkDraft(text)).toBe('unusable');
                expect(editor.restoreDraft(text)).toBe(false);
            }
            expect(editor.getState().save.status).toBe('saved');
        });
    });
});

describe('interrupted saves', () => {
    it('retries the same request body after a lost response', async () => {
        const fixture = setup();
        const b = await fixture.open(memberA);
        fixture.server.schedule({ kind: 'drop' }, 'PUT');

        b.editor.apply({ type: 'renameItem', item: id('a'), title: 'Once' });
        const flushed = b.editor.flush();
        await vi.advanceTimersByTimeAsync(0);
        expect(b.editor.getState().save).toMatchObject({ status: 'failed', retrying: true });
        await vi.advanceTimersByTimeAsync(2000);
        await flushed;
        await vi.advanceTimersByTimeAsync(0);

        expect(b.writes).toEqual(['unavailable', 'saved']);
        expect(b.sent[1]).toEqual(b.sent[0]);
        expect(b.editor.getState().save.status).toBe('saved');
        expect(b.states).not.toContain('conflict');
        expect(itemOf(storedOutline(fixture.server), 'a').title).toBe('Once');
    });

    it('retries the original request after an outage before sending later edits', async () => {
        const fixture = setup();
        const b = await fixture.open(memberA);
        for (let i = 0; i < 3; i++) fixture.server.schedule({ kind: 'fail', status: 500 }, 'PUT');

        b.editor.apply({ type: 'renameItem', item: id('a'), title: 'Before the outage' });
        void b.editor.flush();
        await vi.advanceTimersByTimeAsync(0);
        expect(b.editor.getState().save).toMatchObject({ status: 'failed', retrying: true });
        b.editor.apply({ type: 'renameItem', item: id('b'), title: 'During the outage' });
        await vi.advanceTimersByTimeAsync(2000);
        b.editor.apply({ type: 'renameItem', item: id('c'), title: 'Later in the outage' });
        await vi.advanceTimersByTimeAsync(8000);
        expect(titles(b.editor.getState().outline)[0]).toEqual([
            'Before the outage',
            'During the outage',
            'Later in the outage',
        ]);
        expect(b.editor.getState().save).toMatchObject({ status: 'failed', retrying: true });
        await vi.advanceTimersByTimeAsync(30_000);

        expect(b.writes).toEqual(['unavailable', 'unavailable', 'unavailable', 'saved', 'saved']);
        expect(b.sent.slice(1, 4)).toEqual([b.sent[0], b.sent[0], b.sent[0]]);
        expect(titles(storedOutline(fixture.server))[0]).toEqual([
            'Before the outage',
            'During the outage',
            'Later in the outage',
        ]);
        expect(b.editor.getState().save.status).toBe('saved');
    });

    it('sends one request at a time', async () => {
        const fixture = setup();
        const b = await fixture.open(memberA);
        for (let i = 0; i < 60; i++) fixture.server.schedule({ kind: 'delay', ms: 150 }, 'PUT');

        for (let i = 0; i < 50; i++) {
            b.editor.apply({
                type: 'renameItem',
                item: id(['a', 'b', 'c', 'd'][i % 4]),
                title: `T${i}`,
            });
            if (i % 5 === 0) void b.editor.flush();
            await vi.advanceTimersByTimeAsync(20);
        }
        const done = b.editor.flush();
        await vi.advanceTimersByTimeAsync(5000);
        await done;

        expect(fixture.server.maxInFlight).toBe(1);
        expect(b.writes.length).toBeGreaterThan(1);
        expect(storedOutline(fixture.server).sections).toEqual(
            b.editor.getState().outline.sections,
        );
    });

    it('creates a new course once even if the first response is lost', async () => {
        const fixture = setup();
        const recorder = recording(httpCourseGateway(fixture.server.api(() => memberA)));
        const env: SessionEnv = {
            gateway: recorder.gateway,
            store: fixture.store,
            mint: counterMint('n'),
        };
        const created = newCourseVia(env, { user: memberA }, { family: 'personal', name: 'Mine' });
        if (!created.ok) throw new Error(created.error);
        const editor = created.editor;
        expect(editor.ref).toEqual({ type: 'MEMBER', id: 'memberA.n-course-0001' });
        await vi.advanceTimersByTimeAsync(10_000);
        expect(fixture.server.requests.filter((r) => r.method === 'PUT')).toHaveLength(0);
        fixture.server.schedule({ kind: 'drop' }, 'PUT');

        editor.apply({ type: 'addSection', name: 'Chapter I' });
        expect((await editor.flush()).status).toBe('failed');
        await vi.advanceTimersByTimeAsync(2000);
        expect(editor.getState().save.status).toBe('saved');

        expect(recorder.writes).toEqual(['unavailable', 'saved']);
        const mine = await recorder.gateway.listMember();
        expect(mine.kind === 'ok' && mine.courses.map((row) => row.ref.id)).toEqual([
            'memberA.course-0001',
            'memberA.n-course-0001',
        ]);
        expect(fixture.server.stored('MEMBER', 'memberA.n-course-0001')?.chapters?.[0].name).toBe(
            'Chapter I',
        );
    });

    it('refuses a new course for a member without a subscription', () => {
        const fixture = setup();
        const lapsed = user('lapsed', { subscriptionStatus: SubscriptionStatus.Canceled });
        const env: SessionEnv = {
            gateway: httpCourseGateway(fixture.server.api(() => lapsed)),
            store: fixture.store,
            mint: counterMint('n'),
        };

        expect(newCourseVia(env, { user: lapsed }, { family: 'personal', name: 'Mine' })).toEqual({
            ok: false,
            error: 'forbidden',
        });
    });
});

describe('Rejected saves', () => {
    async function refused(prepare: (fixture: Fixture, caller: User) => void) {
        const fixture = setup();
        const caller = user('memberA');
        const opened = await fixture.open(caller);
        prepare(fixture, caller);
        opened.editor.apply({ type: 'renameItem', item: id('a'), title: 'Refused' });
        const state = await opened.editor.flush();
        const puts = fixture.server.requests.filter((r) => r.method === 'PUT').length;
        await vi.advanceTimersByTimeAsync(120_000);
        return { fixture, ...opened, state, puts };
    }

    it('shows a 403 as blocked, keeps the draft and sends nothing more until the next edit', async () => {
        const run = await refused((_fixture, caller) => {
            caller.subscriptionStatus = SubscriptionStatus.Canceled;
        });

        expect(run.state).toEqual({ status: 'blocked', reason: { kind: 'forbidden' } });
        expect(itemOf(run.editor.getState().outline, 'a').title).toBe('Refused');
        expect(run.fixture.server.requests.filter((r) => r.method === 'PUT')).toHaveLength(
            run.puts,
        );

        run.editor.apply({ type: 'renameItem', item: id('b'), title: 'Next edit' });
        await run.editor.flush();
        expect(run.fixture.server.requests.filter((r) => r.method === 'PUT')).toHaveLength(
            run.puts + 1,
        );
    });

    it('shows a 400 with the server message', async () => {
        const run = await refused((fixture) =>
            fixture.server.schedule({ kind: 'fail', status: 400 }, 'PUT'),
        );

        expect(run.state).toEqual({
            status: 'blocked',
            reason: { kind: 'invalid', message: 'Temporary server error' },
        });
        expect(itemOf(run.editor.getState().outline, 'a').title).toBe('Refused');
        expect(run.fixture.server.requests.filter((r) => r.method === 'PUT')).toHaveLength(
            run.puts,
        );
    });

    it('shows a 413 as too large, with the largest items', async () => {
        const run = await refused((fixture) =>
            fixture.server.schedule({ kind: 'fail', status: 413 }, 'PUT'),
        );

        expect(run.state.status).toBe('blocked');
        if (run.state.status !== 'blocked' || run.state.reason.kind !== 'tooLarge')
            throw new Error();
        expect(run.state.reason.largest.map((entry) => entry.item)).toHaveLength(3);
        expect(itemOf(run.editor.getState().outline, 'a').title).toBe('Refused');
        expect(run.fixture.server.requests.filter((r) => r.method === 'PUT')).toHaveLength(
            run.puts,
        );
    });

    it('shows a 404 for a course deleted since it was opened', async () => {
        const run = await refused((fixture) => {
            fixture.server.delete(memberA, MEMBER_REF.type, MEMBER_REF.id);
        });

        expect(run.state).toEqual({ status: 'blocked', reason: { kind: 'notFound' } });
        expect(run.editor.getState().stored).toBe(false);
        expect(itemOf(run.editor.getState().outline, 'a').title).toBe('Refused');
        expect(run.fixture.server.requests.filter((r) => r.method === 'PUT')).toHaveLength(
            run.puts,
        );
    });

    it('sends nothing after a refusal when the board was edited just before the save', async () => {
        const fixture = setup();
        const caller = user('memberA');
        const { editor } = await fixture.open(caller);
        const chess = boardOf(editor, 'a');
        editor.bindBoard(id('a'), chess);
        caller.subscriptionStatus = SubscriptionStatus.Canceled;

        chess.move('Nf3');
        const state = await editor.flush();
        await vi.advanceTimersByTimeAsync(120_000);

        expect(state).toEqual({ status: 'blocked', reason: { kind: 'forbidden' } });
        expect(fixture.server.requests.filter((r) => r.method === 'PUT')).toHaveLength(1);
        expect(movetext(itemOf(editor.getState().outline, 'a').pgn)).toBe('1. e4 e5 2. Nf3 *');
    });

    it('sends corrections made during a rejected save without waiting for another edit', async () => {
        const fixture = setup();
        const { editor, sent } = await fixture.open(memberA);
        fixture.server.schedule({ kind: 'fail', status: 413 }, 'PUT');
        editor.apply({ type: 'renameItem', item: id('a'), title: 'Longer first version' });
        const saving = editor.flush();
        editor.apply({ type: 'renameItem', item: id('a'), title: 'OK' });

        expect(await saving).toEqual({ status: 'saved' });
        expect(sent).toHaveLength(2);
        expect(itemOf(storedOutline(fixture.server), 'a').title).toBe('OK');
    });

    it('sends the newer draft once, and blocks when it is refused too', async () => {
        const fixture = setup();
        const { editor, sent } = await fixture.open(memberA);
        fixture.server.schedule({ kind: 'fail', status: 400 }, 'PUT');
        fixture.server.schedule({ kind: 'fail', status: 400 }, 'PUT');
        editor.apply({ type: 'renameItem', item: id('a'), title: 'First' });
        const saving = editor.flush();
        editor.apply({ type: 'renameItem', item: id('a'), title: 'Second' });

        expect((await saving).status).toBe('blocked');
        await vi.advanceTimersByTimeAsync(120_000);
        expect((await editor.flush()).status).toBe('blocked');
        expect(sent).toHaveLength(2);
    });

    it('rejects invalid courses before sending them to the server', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);

        editor.apply({ type: 'setCourseSettings', settings: { name: '' } });
        const state = await editor.flush();

        expect(state).toEqual({
            status: 'blocked',
            reason: { kind: 'invalid', message: 'The course needs a name of 1 to 100 characters.' },
        });
        expect(fixture.server.requests.filter((r) => r.method === 'PUT')).toHaveLength(0);
    });
});

describe('open readers', () => {
    it('shows saved edits in this tab and other tabs', async () => {
        const fixture = setup();
        const hub = channelHub();
        const tab = createCourseStore({ channel: hub(), visibility: null });
        const otherTab = createCourseStore({ channel: hub(), visibility: null });
        const otherDevice = createCourseStore({ channel: null, visibility: null });
        const readerApi = fixture.server.api(() => memberA);
        const book = async (store: typeof tab) =>
            readCourse((await store.load(readerApi, MEMBER_REF)).course);
        const before = await book(tab);
        await book(otherTab);
        await book(otherDevice);
        const current = itemOf(before, 'b').key;
        const done = new Set([itemOf(before, 'a').key, current]);
        let rebuilt: ReturnType<typeof readCourse> | undefined;
        tab.subscribe(MEMBER_REF, () => void book(tab).then((next) => (rebuilt = next)));

        const env: SessionEnv = {
            gateway: httpCourseGateway(fixture.server.api(() => memberA)),
            store: tab,
            mint: counterMint('e'),
        };
        const opened = await openCourseVia(env, { user: memberA }, MEMBER_REF);
        if (!opened.ok) throw new Error(opened.error);
        opened.editor.apply({ type: 'renameItem', item: id('b'), title: 'Renamed' });
        opened.editor.apply({
            type: 'moveItems',
            items: [id('c')],
            to: { section: sid('s1'), before: id('a') },
        });
        await opened.editor.flush();
        await vi.advanceTimersByTimeAsync(0);

        const expected = [['C', 'A', 'Renamed'], ['D']];
        expect(rebuilt && titles(rebuilt)).toEqual(expected);
        expect(rebuilt && itemOf(rebuilt, 'b').key).toBe(current);
        const keys = new Set(rebuilt?.sections.flatMap((s) => s.items.map((v) => v.key)));
        expect([...done].every((key) => keys.has(key))).toBe(true);
        expect(titles(await book(otherTab))).toEqual(expected);
        await otherDevice.refresh(readerApi, MEMBER_REF);
        expect(titles(await book(otherDevice))).toEqual(expected);
    });
});

describe('Concurrent edits in the admin form and course editor', () => {
    it('rejects a stale form submission and preserves lesson edits after a reload', async () => {
        const fixture = setup(legacyStudy(), admin);
        const form = fixture.server.api(() => admin);
        const loaded = (await form.getCourse(STUDY_REF.type, STUDY_REF.id)).data.course;
        const { editor } = await fixture.open(admin);
        const lesson = editor.getState().outline.sections[1].items[0].id;
        editor.apply({ type: 'renameItem', item: lesson, title: 'The centre' });
        editor.apply({
            type: 'setItemSettings',
            items: [lesson],
            settings: { mode: 'lesson', side: 'white' },
        });
        await editor.flush();
        const edited = storedOutline(fixture.server, STUDY_REF);

        const stale = form.setCourse(
            prepareCourseForSave({ ...loaded, description: 'Stale' }, CourseStatus.Published),
        );
        await expect(stale).rejects.toSatisfy(
            (error: { response?: { status: number } }) => error.response?.status === 409,
        );
        expect(itemOf(storedOutline(fixture.server, STUDY_REF), lesson).title).toBe('The centre');

        const reloaded = (await form.getCourse(STUDY_REF.type, STUDY_REF.id)).data.course;
        await form.setCourse(
            prepareCourseForSave({ ...reloaded, description: 'Fresh' }, CourseStatus.Published),
        );

        const after = storedOutline(fixture.server, STUDY_REF);
        expect(fixture.server.stored(STUDY_REF.type, STUDY_REF.id)?.description).toBe('Fresh');
        const view = (outline: typeof after) =>
            outline.sections.flatMap((s) =>
                s.items.map((v) => {
                    const chess = new Chess({ pgn: v.pgn });
                    return [v.key, v.title, v.plan, readMoveTexts(firstMove(chess))];
                }),
            );
        expect(view(after)).toEqual(view(edited));
        expect(readMoveTexts(firstMove(new Chess({ pgn: itemOf(after, lesson).pgn }))).hint).toBe(
            'Push the king pawn',
        );
    });
});

function axiosError(status: number, data: unknown): AxiosError {
    const config = { headers: new AxiosHeaders() };
    return new AxiosError(
        'failed',
        'ERR_BAD_RESPONSE',
        config,
        {},
        {
            status,
            statusText: '',
            data,
            headers: {},
            config,
        },
    );
}

async function openOn(fixture: Fixture, api: CourseApi, who: User = memberA, ref = MEMBER_REF) {
    const recorder = recording(httpCourseGateway(api));
    const env: SessionEnv = {
        gateway: recorder.gateway,
        store: fixture.store,
        mint: counterMint('a'),
    };
    const opened = await openCourseVia(env, { user: who }, ref);
    if (!opened.ok) throw new Error(opened.error);
    return { editor: opened.editor, writes: recorder.writes, sent: recorder.sent };
}

const putCount = (fixture: Fixture) =>
    fixture.server.requests.filter((request) => request.method === 'PUT').length;

describe('concurrent course About edits', () => {
    it.each(['author', 'sourceLabel', 'sourceUrl'] as const)(
        'keeps the draft when an older server saves the course without %s',
        async (key) => {
            const fixture = setup();
            const api = fixture.server.api(() => memberA);
            const { editor, sent } = await openOn(fixture, {
                ...api,
                setCourse(course) {
                    const copy = structuredClone(course);
                    const intro = copy.about?.[0];
                    if (intro?.key === 'introduction') intro[key] = undefined;
                    return api.setCourse(copy);
                },
            });
            const field = {
                key: 'introduction' as const,
                text: 'Find the plan.',
                author: 'A. Player',
                sourceLabel: 'Chess',
                sourceUrl: 'https://example.org/study',
            };
            editor.apply({ type: 'setCourseAboutField', field });
            editor.apply({ type: 'setCourseSettings', settings: { name: 'New name' } });
            expect(await editor.flush()).toEqual({
                status: 'blocked',
                reason: { kind: 'creditsNotSaved' },
            });
            expect(editor.getState().outline.settings.about?.[0]).toEqual(field);
            await vi.advanceTimersByTimeAsync(60_000);
            expect(sent).toHaveLength(1);

            const saved = (await fixture.store.load(api, MEMBER_REF)).course;
            expect(saved.name).toBe('New name');
            expect(saved.about?.[0]).not.toHaveProperty(key);
            const draft = editor.takeDraft();
            if (!draft) throw new Error('Missing credits draft');
            const reopened = await fixture.open(memberA);
            expect(reopened.editor.checkDraft(draft)).toBe('current');
            expect(reopened.editor.restoreDraft(draft)).toBe(true);
            expect((await reopened.editor.flush()).status).toBe('saved');
            expect(reopened.sent.map((c) => c.revision)).toEqual([saved.revision]);
            expect(storedOutline(fixture.server).settings.about?.[0]).toEqual(field);
        },
    );

    it('honors a credit cleared while an older server saves the course', async () => {
        const fixture = setup();
        const api = fixture.server.api(() => memberA);
        const { editor, sent } = await openOn(fixture, {
            ...api,
            setCourse: (course) => api.setCourse({ ...course, about: [] }),
        });
        editor.apply({
            type: 'setCourseAboutField',
            field: { key: 'introduction', author: 'A. Player' },
        });
        const saving = editor.flush();
        editor.apply({ type: 'setCourseAboutField', field: { key: 'introduction' } });
        expect((await saving).status).toBe('saved');
        expect(sent.at(-1)?.about).toEqual([]);
        expect(editor.takeDraft()).toBeUndefined();
    });

    it("keeps the other tab's About edit after a conflict merge", async () => {
        const fixture = setup();
        const first = await fixture.open(memberA);
        const second = await openOn(
            { ...fixture, store: createCourseStore({ channel: null, visibility: null }) },
            fixture.server.api(() => memberA),
        );
        first.editor.apply({
            type: 'setCourseAboutField',
            field: { key: 'outcomes', title: 'Skills' },
        });
        expect((await first.editor.flush()).status).toBe('saved');
        second.editor.apply({
            type: 'setCourseAboutField',
            field: { key: 'introduction', text: 'Find the plan.' },
        });
        expect((await second.editor.flush()).status).toBe('saved');
        expect(second.writes).toEqual(['conflict', 'saved']);
        expect(storedOutline(fixture.server).settings.about).toEqual(
            expect.arrayContaining([
                { key: 'introduction', text: 'Find the plan.' },
                { key: 'outcomes', title: 'Skills' },
            ]),
        );
    });

    it('replays a reorder over a saved hidden field without restoring the stale answer', async () => {
        const fixture = setup();
        const local = (await fixture.open(memberA)).editor;
        const remote = (await fixture.open(memberA)).editor;
        const keys: CourseAboutKey[] = [
            'introduction',
            'outcomes',
            'steps',
            'whenToCheck',
            'references',
        ];
        local.apply({ type: 'setCourseAboutOrder', keys });
        remote.apply({
            type: 'setCourseAboutField',
            field: { key: 'outcomes', hidden: true, outcomes: ['Keep the opposition'] },
        });
        expect((await remote.flush()).status).toBe('saved');
        expect((await local.flush()).status).toBe('saved');
        const fields = storedOutline(fixture.server).settings.about;
        expect(fields?.map((field) => field.key)).toEqual(keys);
        expect(fields?.[1]).toEqual({
            key: 'outcomes',
            hidden: true,
            outcomes: ['Keep the opposition'],
        });
    });

    it('reports competing orders, keeps the selected order and preserves other fields', async () => {
        const fixture = setup();
        const local = (await fixture.open(memberA)).editor;
        const remote = (await fixture.open(memberA)).editor;
        const keys: CourseAboutKey[] = [
            'introduction',
            'references',
            'outcomes',
            'whenToCheck',
            'steps',
        ];
        local.apply({ type: 'setCourseAboutOrder', keys });
        remote.apply({
            type: 'setCourseAboutOrder',
            keys: ['introduction', 'references', 'steps', 'outcomes', 'whenToCheck'],
        });
        remote.apply({ type: 'setCourseAboutField', field: { key: 'steps', title: 'Approach' } });
        expect((await remote.flush()).status).toBe('saved');
        expect(await local.flush()).toMatchObject({
            status: 'conflict',
            report: { overwrittenAbout: ['order'] },
        });
        expect((await local.resolveConflict('keepMine')).status).toBe('saved');
        const fields = storedOutline(fixture.server).settings.about;
        expect(fields?.map((f) => f.key)).toEqual(keys);
        expect(fields).toContainEqual({ key: 'steps', title: 'Approach' });
    });

    it('asks again when a later local edit would overwrite another saved About field', async () => {
        const fixture = setup();
        const local = (await fixture.open(memberA)).editor;
        const remote = (await fixture.open(memberA)).editor;
        remote.apply({ type: 'setCourseAboutField', field: { key: 'steps', hidden: true } });
        remote.apply({ type: 'setCourseAboutField', field: { key: 'outcomes', title: 'Skills' } });
        local.apply({
            type: 'setCourseAboutField',
            field: { key: 'steps', steps: ['Start here'] },
        });
        expect((await remote.flush()).status).toBe('saved');
        expect(await local.flush()).toMatchObject({
            status: 'conflict',
            report: { overwrittenAbout: ['steps'] },
        });
        local.apply({ type: 'setCourseAboutField', field: { key: 'outcomes', hidden: true } });
        expect(await local.resolveConflict('keepMine')).toMatchObject({
            status: 'conflict',
            report: { overwrittenAbout: ['steps', 'outcomes'] },
        });
        expect(storedOutline(fixture.server).settings.about).toContainEqual({
            key: 'outcomes',
            title: 'Skills',
        });
        expect((await local.resolveConflict('keepMine')).status).toBe('saved');
        expect(local.getState().report.overwrittenAbout).toEqual(['steps', 'outcomes']);
        expect(storedOutline(fixture.server).settings.about).toContainEqual({
            key: 'outcomes',
            hidden: true,
        });
    });

    it('saves matching changes to the same field without a conflict prompt', async () => {
        const fixture = setup();
        const local = (await fixture.open(memberA)).editor;
        const remote = (await fixture.open(memberA)).editor;
        for (const editor of [local, remote]) {
            editor.apply({ type: 'setCourseAboutField', field: { key: 'steps', hidden: true } });
        }
        expect((await remote.flush()).status).toBe('saved');
        expect((await local.flush()).status).toBe('saved');
    });
});

describe('cover revisions', () => {
    it('replays settings typed during upload on the returned cover revision', async () => {
        const fixture = setup();
        const inner = fixture.server.api(() => memberA);
        let release!: () => void;
        const gate = new Promise<void>((resolve) => {
            release = resolve;
        });
        const setCourseCover: NonNullable<CourseApi['setCourseCover']> = async (
            type,
            id,
            revision,
        ) => {
            await gate;
            const { data, ...response } = await inner.getCourse(type, id);
            expect(data.course.revision).toBe(revision);
            const updated = { ...data.course, coverUrl: '/cover/1', revision: 'cover-1' };
            fixture.server.seed(updated);
            return { ...response, data: updated };
        };
        const { editor, sent } = await openOn(fixture, { ...inner, setCourseCover });
        const saving = editor.setCover('iVBOR');
        await Promise.resolve();
        expect(editor.getState().save.status).toBe('saving');
        editor.apply({
            type: 'setCourseAboutField',
            field: { key: 'introduction', text: 'Find the plan.' },
        });
        const flushed = editor.flush();
        release();
        expect(await saving).toBe('saved');
        expect((await flushed).status).toBe('saved');
        expect(sent.map((c) => c.revision)).toEqual(['cover-1']);
        const stored = (await fixture.store.load(inner, MEMBER_REF)).course;
        expect(stored.coverUrl).toBe('/cover/1');
        expect(stored.about).toContainEqual({ key: 'introduction', text: 'Find the plan.' });

        editor.apply({ type: 'setCourseAboutField', field: { key: 'introduction' } });
        expect((await editor.flush()).status).toBe('saved');
        expect(sent.at(-1)?.about).toEqual([]);
        expect((await fixture.store.load(inner, MEMBER_REF)).course.about).toBeUndefined();
    });

    it('adopts a conflicting cover and retries only when requested', async () => {
        const fixture = setup();
        const inner = fixture.server.api(() => memberA);
        const setCourseCover = vi.fn<NonNullable<CourseApi['setCourseCover']>>(
            async (type, id, revision) => {
                const { data, ...response } = await inner.getCourse(type, id);
                if (revision !== data.course.revision)
                    throw axiosError(409, { course: data.course });
                const updated = { ...data.course, coverUrl: '/cover/next', revision: 'next' };
                fixture.server.seed(updated);
                return { ...response, data: updated };
            },
        );
        const { editor } = await openOn(fixture, { ...inner, setCourseCover });
        const { data } = await inner.getCourse(MEMBER_REF.type, MEMBER_REF.id);
        fixture.server.seed({
            ...data.course,
            name: 'Changed elsewhere',
            coverUrl: '/cover/remote',
            revision: 'remote',
        });
        expect(await editor.setCover('iVBOR')).toBe('conflict');
        expect(setCourseCover).toHaveBeenCalledTimes(1);
        expect(editor.getState().outline).toMatchObject({
            coverUrl: '/cover/remote',
            settings: { name: 'Changed elsewhere' },
        });
        expect(await editor.setCover('iVBOR')).toBe('saved');
        expect(setCourseCover.mock.calls[1][2]).toBe('remote');
    });
});

describe('Retries after a lost response', () => {
    it('stores edits once when the server saves the course but returns 500', async () => {
        const fixture = setup();
        const inner = fixture.server.api(() => memberA);
        let storeThenFail = false;
        const api: CourseApi = {
            ...inner,
            async setCourse(course) {
                if (!storeThenFail) return inner.setCourse(course);
                storeThenFail = false;
                expect(fixture.server.put(memberA, course).status).toBe(200);
                throw axiosError(500, { code: 500, message: 'Temporary server error' });
            },
        };
        const { editor, writes, sent } = await openOn(fixture, api);
        const chess = boardOf(editor, 'a');
        editor.bindBoard(id('a'), chess);
        chess.move('Nf3');
        storeThenFail = true;

        expect((await editor.flush()).status).toBe('failed');
        chess.move('Nc6');
        await settleBoard();
        await vi.advanceTimersByTimeAsync(2000);

        expect(writes).toEqual(['unavailable', 'saved', 'saved']);
        expect(sent[1]).toEqual(sent[0]);
        expect(editor.getState().save.status).toBe('saved');
        expect(movetext(itemOf(storedOutline(fixture.server), 'a').pgn)).toBe(
            '1. e4 e5 2. Nf3 Nc6 *',
        );
    });

    it('retries the original request before sending later edits', async () => {
        const fixture = setup();
        const b = await fixture.open(memberA);
        fixture.server.schedule({ kind: 'drop' }, 'PUT');
        b.editor.apply({ type: 'renameItem', item: id('a'), title: 'First' });
        expect((await b.editor.flush()).status).toBe('failed');

        b.editor.apply({ type: 'renameItem', item: id('b'), title: 'Meanwhile' });
        await b.editor.flush();
        await vi.advanceTimersByTimeAsync(0);

        expect(b.writes).toEqual(['unavailable', 'saved', 'saved']);
        expect(b.sent[1]).toEqual(b.sent[0]);
        expect(titles(storedOutline(fixture.server))[0]).toEqual(['First', 'Meanwhile', 'C']);
    });

    it('keeps board edits made while waiting to retry a request', async () => {
        const fixture = setup();
        const b = await fixture.open(memberA);
        const chess = boardOf(b.editor, 'a');
        b.editor.bindBoard(id('a'), chess);
        chess.move('Nf3');
        await settleBoard();
        fixture.server.schedule({ kind: 'drop' }, 'PUT');
        expect((await b.editor.flush()).status).toBe('failed');

        chess.move('Nc6');
        await settleBoard();
        await vi.advanceTimersByTimeAsync(2000);
        await vi.advanceTimersByTimeAsync(5000);

        expect(b.sent[1]).toEqual(b.sent[0]);
        expect(movetext(itemOf(storedOutline(fixture.server), 'a').pgn)).toBe(
            '1. e4 e5 2. Nf3 Nc6 *',
        );
    });
});

describe('HTTP 409 on retry', () => {
    it('keeps a new chapter renamed after its first save response was lost', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        fixture.server.schedule({ kind: 'drop' }, 'PUT');
        const added = editor.apply({
            type: 'addItems',
            to: { section: sid('s2') },
            games: [{ pgn: '1. b3 *', settings: {}, title: 'New chapter' }],
            untitled: 'Chapter',
        });
        if (!added.ok) throw new Error(added.error.kind);
        expect((await editor.flush()).status).toBe('failed');
        const [item] = added.created.items;
        const remote = await fixture.open(admin);
        remote.editor.apply({ type: 'renameItem', item, title: 'Saved title' });
        expect((await remote.editor.flush()).status).toBe('saved');
        editor.apply({ type: 'deleteItems', items: [item] });

        expect(await editor.flush()).toMatchObject({
            status: 'conflict',
            uncertain: true,
            report: { skipped: [{ error: { kind: 'itemChanged', item, title: 'Saved title' } }] },
        });
        expect((await editor.resolveConflict('keepMine')).status).toBe('saved');
        expect(titles(storedOutline(fixture.server))[1]).toEqual(['D', 'Saved title']);
    });

    async function lostThenDeleted() {
        const fixture = setup();
        const a = await fixture.open(memberA, MEMBER_REF, 'a');
        fixture.server.schedule({ kind: 'drop' }, 'PUT');
        a.editor.apply({
            type: 'addItems',
            to: { section: sid('s2') },
            games: [{ pgn: '1. b3 *', settings: {}, title: 'X' }],
            untitled: 'Game',
        });
        expect((await a.editor.flush()).status).toBe('failed');
        const b = await fixture.open(admin, MEMBER_REF, 'b');
        expect(itemOf(b.editor.getState().outline, 'aitem1').title).toBe('X');
        b.editor.apply({ type: 'deleteItems', items: [id('aitem1')] });
        b.editor.apply({ type: 'renameItem', item: id('d'), title: 'D2' });
        expect((await b.editor.flush()).status).toBe('saved');
        await vi.advanceTimersByTimeAsync(2000);
        return { fixture, a };
    }

    it('marks the conflict as uncertain and keeps local edits without saving', async () => {
        const { fixture, a } = await lostThenDeleted();

        expect(a.editor.getState().save).toEqual({
            status: 'conflict',
            uncertain: true,
            report: { skipped: [], overwritten: [] },
        });
        expect(a.writes).toEqual(['unavailable', 'conflict']);
        expect(storedOutline(fixture.server).sections[1].items.map((view) => view.id)).toEqual([
            'd',
        ]);
        expect(itemOf(a.editor.getState().outline, 'aitem1').title).toBe('X');
    });

    it('loads the saved version without writing on takeTheirs', async () => {
        const { fixture, a } = await lostThenDeleted();
        const puts = putCount(fixture);

        expect((await a.editor.resolveConflict('takeTheirs')).status).toBe('saved');

        expect(putCount(fixture)).toBe(puts);
        expect(titles(a.editor.getState().outline)).toEqual(titles(storedOutline(fixture.server)));
    });

    it('applies local edits to the saved version on keepMine', async () => {
        const { fixture, a } = await lostThenDeleted();

        expect((await a.editor.resolveConflict('keepMine')).status).toBe('saved');

        const stored = storedOutline(fixture.server);
        expect(titles(stored)[1]).toEqual(['D2', 'X']);
    });
    it('preserves uncertainty after a rejected retry and a later 409', async () => {
        const fixture = setup();
        const caller = user('memberA');
        const a = await fixture.open(caller, MEMBER_REF, 'a');
        fixture.server.schedule({ kind: 'drop' }, 'PUT');
        a.editor.apply({ type: 'renameItem', item: id('a'), title: 'Lost answer' });
        expect((await a.editor.flush()).status).toBe('failed');
        caller.subscriptionStatus = SubscriptionStatus.Canceled;
        expect((await a.editor.flush()).status).toBe('blocked');
        const b = await fixture.open(admin, MEMBER_REF, 'b');
        b.editor.apply({ type: 'renameItem', item: id('a'), title: 'Changed by B' });
        await b.editor.flush();

        caller.subscriptionStatus = SubscriptionStatus.Subscribed;
        a.editor.apply({ type: 'renameItem', item: id('b'), title: 'Next' });

        expect(await a.editor.flush()).toMatchObject({ status: 'conflict', uncertain: true });
        expect(itemOf(storedOutline(fixture.server), 'a').title).toBe('Changed by B');
    });
});

describe('accumulated conflict reports', () => {
    it('asks again and lists both skipped edits when keepMine would skip another edit', async () => {
        const fixture = setup();
        const a = await fixture.open(memberA, MEMBER_REF, 'a');
        const b = await fixture.open(admin, MEMBER_REF, 'b');
        a.editor.apply({ type: 'deleteItems', items: [id('a'), id('c')] });
        await a.editor.flush();
        b.editor.apply({ type: 'renameItem', item: id('a'), title: 'Gone' });
        const first = await b.editor.flush();
        expect(first.status === 'conflict' && first.report.skipped.map((s) => s.op)).toEqual([
            { type: 'renameItem', item: 'a', title: 'Gone' },
        ]);

        expect(b.editor.apply({ type: 'renameItem', item: id('c'), title: 'C by B' }).ok).toBe(
            true,
        );
        const second = await b.editor.resolveConflict('keepMine');

        expect(second.status === 'conflict' && second.report.skipped.map((s) => s.op)).toEqual([
            { type: 'renameItem', item: 'a', title: 'Gone' },
            { type: 'renameItem', item: 'c', title: 'C by B' },
        ]);
        expect((await b.editor.resolveConflict('keepMine')).status).toBe('saved');
        expect(b.editor.getState().report.skipped.map((s) => s.op)).toEqual([
            { type: 'renameItem', item: 'a', title: 'Gone' },
            { type: 'renameItem', item: 'c', title: 'C by B' },
        ]);
        b.editor.dismissReport();
        expect(b.editor.getState().report).toEqual({ skipped: [], overwritten: [] });
    });

    it('asks again when keepMine would overwrite previously unreported moves', async () => {
        const fixture = setup();
        const a = await fixture.open(memberA, MEMBER_REF, 'a');
        const b = await fixture.open(admin, MEMBER_REF, 'b');
        const boardA = boardOf(a.editor, 'd');
        a.editor.bindBoard(id('d'), boardA);
        boardA.move('c4');
        a.editor.apply({ type: 'deleteItems', items: [id('a')] });
        await a.editor.flush();
        const boardB = boardOf(b.editor, 'd');
        b.editor.bindBoard(id('d'), boardB);
        b.editor.apply({ type: 'renameItem', item: id('a'), title: 'Gone' });
        expect((await b.editor.flush()).status).toBe('conflict');

        boardB.move('g3');
        const second = await b.editor.resolveConflict('keepMine');

        expect(second.status === 'conflict' && second.report.overwritten).toEqual(['d']);
        expect(movetext(itemOf(storedOutline(fixture.server), 'd').pgn)).toBe('1. Nf3 Nf6 2. c4 *');
        expect((await b.editor.resolveConflict('keepMine')).status).toBe('saved');
        expect(b.editor.getState().report.overwritten).toEqual(['d']);
    });

    it('reports a board edit of an item I deleted instead of dropping it', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const chess = boardOf(editor, 'a');
        editor.bindBoard(id('a'), chess);
        editor.apply({ type: 'deleteItems', items: [id('a')] });

        chess.move('Nf3');
        await settleBoard();

        expect(editor.getState().report.skipped).toEqual([
            { op: { type: 'boardEdit', item: 'a' }, error: { kind: 'missingItem', item: 'a' } },
        ]);
    });
});

describe('unreadable board PGNs', () => {
    it('saves the last valid move and keeps the board blocked after release', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const chess = boardOf(editor, 'a');
        const bound = editor.bindBoard(id('a'), chess);
        fixture.server.schedule({ kind: 'delay', ms: 1000 }, 'PUT');
        editor.apply({ type: 'renameItem', item: id('b'), title: 'B2' });
        void editor.flush();
        await vi.advanceTimersByTimeAsync(10);

        chess.move('Nf3');
        chess.setComment('a } b', CommentType.After, lastMove(chess));
        await settleBoard();
        const blocked = { status: 'blocked', reason: { kind: 'unreadableItem', item: 'a' } };
        expect(editor.getState().save).toMatchObject(blocked);
        expect(bound.release()).toBe(false);
        await vi.advanceTimersByTimeAsync(5000);

        const stored = storedOutline(fixture.server);
        expect(movetext(itemOf(stored, 'a').pgn)).toBe('1. e4 e5 2. Nf3 *');
        expect(itemOf(stored, 'b').title).toBe('B2');
        expect(await editor.flush()).toMatchObject(blocked);

        editor.discardBoardEdits(id('a'));
        expect(editor.getState().save.status).toBe('saved');
    });

    it('stays blocked until the bound board produces a readable snapshot', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const chess = boardOf(editor, 'a');
        editor.bindBoard(id('a'), chess);

        chess.setComment('a } b', CommentType.After, lastMove(chess));
        await vi.advanceTimersByTimeAsync(60_000);
        expect(editor.getState().save.status).toBe('blocked');

        chess.setComment('a b', CommentType.After, lastMove(chess));
        expect((await editor.flush()).status).toBe('saved');
        expect(itemOf(storedOutline(fixture.server), 'a').pgn).toContain('a b');
    });

    it('discards the unreadable edits on request and remounts the board', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const chess = boardOf(editor, 'a');
        editor.bindBoard(id('a'), chess);
        const epoch = editor.getState().epoch;
        chess.setComment('a } b', CommentType.After, lastMove(chess));

        editor.discardBoardEdits(id('a'));
        chess.setComment('later', CommentType.After, lastMove(chess));
        await settleBoard();

        expect(editor.getState().epoch).toBe(epoch + 1);
        expect((await editor.flush()).status).toBe('saved');
        expect(putCount(fixture)).toBe(0);
    });

    it('confirms on release that the draft includes the readable board snapshot', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const chess = boardOf(editor, 'a');
        const bound = editor.bindBoard(id('a'), chess);
        chess.move('Nf3');

        expect(bound.release()).toBe(true);
        expect(movetext(itemOf(editor.getState().outline, 'a').pgn)).toBe('1. e4 e5 2. Nf3 *');
    });
});

describe('Reusing a Chess instance across items', () => {
    it('saves an undo as the final edit to a chapter', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const chess = boardOf(editor, 'a');
        editor.bindBoard(id('a'), chess);
        const original = chess.renderPgn();
        chess.delete(lastMove(chess));
        await editor.flush();

        restorePgn(chess, original);
        expect(editor.getState().save.status).toBe('unsaved');
        await editor.close();
        expect(movetext(itemOf(storedOutline(fixture.server), 'a').pgn)).toBe('1. e4 e5 *');
    });

    it('keeps edits made after undoing a move deletion on the same chapter', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const chess = boardOf(editor, 'a');
        const handle = editor.bindBoard(id('a'), chess);
        chess.move('Nf3');
        chess.move('Nc6');
        await editor.flush();

        const beforeDelete = chess.renderPgn();
        chess.delete(lastMove(chess));
        restorePgn(chess, beforeDelete);
        chess.seek(lastMove(chess));
        expect(handle.setTexts(lastMove(chess), { comment: 'Develops the knight.' })).toEqual({
            ok: true,
        });
        chess.move('Bb5');
        expect(await editor.close()).toEqual({ status: 'saved' });
        expect(movetext(itemOf(storedOutline(fixture.server), 'a').pgn)).toBe(
            '1. e4 e5 2. Nf3 Nc6 { Develops the knight. } 3. Bb5 *',
        );
    });

    it('ends the binding and keeps earlier edits when the board loads another game', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const chess = boardOf(editor, 'a');
        editor.bindBoard(id('a'), chess);
        chess.move('Nf3');

        chess.loadPgn(itemOf(editor.getState().outline, 'b').pgn);
        editor.bindBoard(id('b'), chess);
        chess.move('Bf4');
        await editor.flush();

        const stored = storedOutline(fixture.server);
        expect(movetext(itemOf(stored, 'a').pgn)).toBe('1. e4 e5 2. Nf3 *');
        expect(movetext(itemOf(stored, 'b').pgn)).toBe('1. d4 d5 2. Bf4 *');
    });

    it("ignores the new game when releasing the previous item's board", async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const chess = boardOf(editor, 'a');
        const bound = editor.bindBoard(id('a'), chess);

        chess.loadPgn(itemOf(editor.getState().outline, 'b').pgn);
        expect(bound.release()).toBe(true);
        await editor.flush();

        expect(putCount(fixture)).toBe(0);
        expect(movetext(itemOf(editor.getState().outline, 'a').pgn)).toBe('1. e4 e5 *');
    });

    it('saves nothing when the same item is bound again after a reload', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const chess = new Chess();
        chess.loadPgn(itemOf(editor.getState().outline, 'a').pgn);
        editor.bindBoard(id('a'), chess);
        chess.loadPgn(itemOf(editor.getState().outline, 'a').pgn);
        editor.bindBoard(id('a'), chess);
        await vi.advanceTimersByTimeAsync(5000);

        expect(putCount(fixture)).toBe(0);
        expect(editor.getState().save.status).toBe('saved');
    });

    it('never stores a board PGN whose StudyKey names another item of the course', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const chess = boardOf(editor, 'b');
        editor.bindBoard(id('a'), chess);

        chess.move('Bf4');
        await settleBoard();

        expect(editor.getState().save).toMatchObject({
            status: 'blocked',
            reason: { kind: 'unreadableItem', item: 'a' },
        });
        expect(movetext(itemOf(editor.getState().outline, 'a').pgn)).toBe('1. e4 e5 *');
        expect(movetext(itemOf(editor.getState().outline, 'b').pgn)).toBe('1. d4 d5 *');
    });

    it('writes only into the item a board is bound to at that moment', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const first = boardOf(editor, 'a');
        const second = boardOf(editor, 'b');
        editor.bindBoard(id('a'), first);
        editor.bindBoard(id('b'), second);

        first.move('Nf3');
        second.move('Bf4');
        await editor.flush();

        const stored = storedOutline(fixture.server);
        expect(movetext(itemOf(stored, 'a').pgn)).toBe('1. e4 e5 *');
        expect(movetext(itemOf(stored, 'b').pgn)).toBe('1. d4 d5 2. Bf4 *');
    });

    it('rejects text edits through an old handle after binding the next item', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const chess = boardOf(editor, 'a');
        const first = editor.bindBoard(id('a'), chess);
        chess.loadPgn(itemOf(editor.getState().outline, 'b').pgn);
        editor.bindBoard(id('b'), chess);

        expect(first.setIntro('A only')).toEqual({ ok: false, error: { kind: 'released' } });
        expect(first.setTexts(firstMove(chess), { comment: 'A only' })).toEqual({
            ok: false,
            error: { kind: 'released' },
        });
        await editor.flush();

        expect(chess.renderPgn()).not.toContain('A only');
        expect(putCount(fixture)).toBe(0);
    });

    it('rejects text edits through a released handle', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const chess = boardOf(editor, 'a');
        const bound = editor.bindBoard(id('a'), chess);

        bound.release();

        expect(bound.setIntro('After release')).toEqual({ ok: false, error: { kind: 'released' } });
        expect(chess.renderPgn()).not.toContain('After release');
    });
});

describe('synchronizing pending board edits', () => {
    it('captures the current board before binding another', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const chess = boardOf(editor, 'a');
        editor.bindBoard(id('a'), chess);

        chess.move('Nf3');
        editor.bindBoard(id('b'), boardOf(editor, 'b'));
        await editor.flush();

        expect(movetext(itemOf(storedOutline(fixture.server), 'a').pgn)).toBe('1. e4 e5 2. Nf3 *');
    });

    it('captures the board on close', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const chess = boardOf(editor, 'a');
        editor.bindBoard(id('a'), chess);

        chess.move('Nf3');

        expect((await editor.close()).status).toBe('saved');
        expect(movetext(itemOf(storedOutline(fixture.server), 'a').pgn)).toBe('1. e4 e5 2. Nf3 *');
    });

    it('ignores board edits after the session closes', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const chess = boardOf(editor, 'a');
        editor.bindBoard(id('a'), chess);
        await editor.close();

        chess.move('Nf3');
        await vi.advanceTimersByTimeAsync(10_000);

        expect(putCount(fixture)).toBe(0);
        expect(movetext(itemOf(editor.getState().outline, 'a').pgn)).toBe('1. e4 e5 *');
    });

    it('shows a board move as unsaved before it reaches the draft', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const chess = boardOf(editor, 'a');
        editor.bindBoard(id('a'), chess);

        chess.move('Nf3');

        expect(editor.getState().save.status).toBe('unsaved');
    });

    it('resolves flushes only after saving the board move made during the request', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const chess = boardOf(editor, 'a');
        editor.bindBoard(id('a'), chess);
        fixture.server.schedule({ kind: 'delay', ms: 1000 }, 'PUT');
        editor.apply({ type: 'renameItem', item: id('b'), title: 'Changed' });
        const first = editor.flush();
        await vi.advanceTimersByTimeAsync(800);

        chess.move('Nf3');
        const second = editor.flush();
        const answers: unknown[] = [];
        for (const flushed of [first, second]) {
            void flushed.then((state) =>
                answers.push({
                    status: state.status,
                    moves: movetext(itemOf(storedOutline(fixture.server), 'a').pgn),
                }),
            );
        }
        await vi.advanceTimersByTimeAsync(2500);

        const answer = { status: 'saved', moves: '1. e4 e5 2. Nf3 *' };
        expect(answers).toEqual([answer, answer]);
    });

    it('captures a board edit made during the request before rebasing on a 409', async () => {
        const fixture = setup();
        const a = await fixture.open(memberA, MEMBER_REF, 'a');
        const b = await fixture.open(admin, MEMBER_REF, 'b');
        const boardA = boardOf(a.editor, 'a');
        a.editor.bindBoard(id('a'), boardA);
        boardA.move('Nf3');
        await a.editor.flush();
        const boardB = boardOf(b.editor, 'a');
        b.editor.bindBoard(id('a'), boardB);
        fixture.server.schedule({ kind: 'delay', ms: 1000 }, 'PUT');
        b.editor.apply({ type: 'renameItem', item: id('d'), title: 'D by B' });
        const flushed = b.editor.flush();
        await vi.advanceTimersByTimeAsync(800);

        boardB.move('Bc4');
        await vi.advanceTimersByTimeAsync(200);

        expect(await flushed).toMatchObject({ status: 'conflict', report: { overwritten: ['a'] } });
    });

    it('remounts the board after a merge changes its moves and ignores the old board', async () => {
        const fixture = setup();
        const a = await fixture.open(memberA, MEMBER_REF, 'a');
        const b = await fixture.open(admin, MEMBER_REF, 'b');
        const boardA = boardOf(a.editor, 'a');
        a.editor.bindBoard(id('a'), boardA);
        boardA.move('Nf3');
        await a.editor.close();
        const boardB = boardOf(b.editor, 'a');
        b.editor.bindBoard(id('a'), boardB);
        b.editor.apply({ type: 'renameItem', item: id('d'), title: 'D by B' });
        const epoch = b.editor.getState().epoch;

        expect((await b.editor.flush()).status).toBe('saved');
        expect(b.editor.getState().epoch).toBe(epoch + 1);
        boardB.move('Bc4');
        await settleBoard();
        await b.editor.flush();

        expect(movetext(itemOf(storedOutline(fixture.server), 'a').pgn)).toBe('1. e4 e5 2. Nf3 *');
    });
});

describe('editing and saving a session', () => {
    it('sends edits made during a save in the next request', async () => {
        const fixture = setup();
        const b = await fixture.open(memberA);
        fixture.server.schedule({ kind: 'delay', ms: 500 }, 'PUT');
        b.editor.apply({ type: 'renameItem', item: id('a'), title: 'First' });
        void b.editor.flush();
        await vi.advanceTimersByTimeAsync(100);

        b.editor.apply({ type: 'renameItem', item: id('b'), title: 'During' });
        await vi.advanceTimersByTimeAsync(10_000);

        expect(titles(storedOutline(fixture.server))[0]).toEqual(['First', 'During', 'C']);
    });

    it('separates pending board changes from the board edit already in flight', async () => {
        const fixture = setup();
        const b = await fixture.open(memberA);
        const chess = boardOf(b.editor, 'a');
        b.editor.bindBoard(id('a'), chess);
        chess.move('Nf3');
        fixture.server.schedule({ kind: 'delay', ms: 500 }, 'PUT');
        void b.editor.flush();
        await vi.advanceTimersByTimeAsync(10);

        chess.move('Nc6');
        await settleBoard();
        await vi.advanceTimersByTimeAsync(10_000);

        expect(movetext(itemOf(storedOutline(fixture.server), 'a').pgn)).toBe(
            '1. e4 e5 2. Nf3 Nc6 *',
        );
    });

    it('autosaves two seconds after the last edit', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);

        editor.apply({ type: 'renameItem', item: id('a'), title: 'Auto' });
        await vi.advanceTimersByTimeAsync(1999);
        expect(putCount(fixture)).toBe(0);
        await vi.advanceTimersByTimeAsync(1);

        expect(putCount(fixture)).toBe(1);
        expect(itemOf(storedOutline(fixture.server), 'a').title).toBe('Auto');
    });

    it('allows edits that shrink an oversized course and rejects edits that enlarge it', async () => {
        const fixture = setup(nearLimit(1000));
        const { editor } = await fixture.open(memberA);
        const chess = boardOf(editor, 'big1');
        const bound = editor.bindBoard(id('big1'), chess);
        bound.setTexts(lastMove(chess), { hint: 'z'.repeat(3000) });
        await settleBoard();
        expect((await editor.flush()).status).toBe('blocked');

        const grow = editor.apply({
            type: 'renameItem',
            item: id('small'),
            title: 'A longer title',
        });
        const shrink = editor.apply({ type: 'deleteItems', items: [id('small')] });

        expect(grow.ok).toBe(false);
        expect(shrink.ok).toBe(true);
    });

    it('sends the refused edit again with the next one', async () => {
        const fixture = setup();
        const caller = user('memberA');
        const mine = await fixture.open(caller, MEMBER_REF, 'a');
        caller.subscriptionStatus = SubscriptionStatus.Canceled;
        mine.editor.apply({ type: 'renameItem', item: id('a'), title: 'Refused once' });
        expect((await mine.editor.flush()).status).toBe('blocked');
        const other = await fixture.open(admin, MEMBER_REF, 'b');
        other.editor.apply({ type: 'renameItem', item: id('d'), title: 'Theirs' });
        await other.editor.flush();

        caller.subscriptionStatus = SubscriptionStatus.Subscribed;
        mine.editor.apply({ type: 'renameItem', item: id('b'), title: 'Second' });
        expect((await mine.editor.flush()).status).toBe('saved');

        expect(titles(storedOutline(fixture.server))).toEqual([
            ['Refused once', 'Second', 'C'],
            ['Theirs'],
        ]);
    });

    it('refuses to open the editor for a reader without edit access', async () => {
        const fixture = setup();
        const owner = await fixture.open(memberA);
        owner.editor.apply({ type: 'setCourseSettings', settings: { audience: 'members' } });
        await owner.editor.flush();
        const env: SessionEnv = {
            gateway: httpCourseGateway(fixture.server.api(() => user('memberB'))),
            store: fixture.store,
            mint: counterMint('b'),
        };

        expect(await openCourseVia(env, { user: user('memberB') }, MEMBER_REF)).toEqual({
            ok: false,
            error: 'forbidden',
        });
    });

    it('refuses to open the editor for a caller without access to the course content', async () => {
        const fixture = setup();
        fixture.server.seed({ ...legacyStudy(), type: 'OPENING', id: 'paid' });
        const free = user('free', { subscriptionStatus: SubscriptionStatus.NotSubscribed });
        const env: SessionEnv = {
            gateway: httpCourseGateway(fixture.server.api(() => free)),
            store: fixture.store,
            mint: counterMint('f'),
        };

        expect(await openCourseVia(env, { user: free }, { type: 'OPENING', id: 'paid' })).toEqual({
            ok: false,
            error: 'blocked',
        });
    });
});

describe('Course cache after a save conflict', () => {
    async function conflictOverDeletedItem() {
        const fixture = setup();
        const readerApi = fixture.server.api(() => memberA);
        await fixture.store.load(readerApi, MEMBER_REF);
        const a = await fixture.open(memberA, MEMBER_REF, 'a');
        const b = await fixture.open(admin, MEMBER_REF, 'b');
        a.editor.apply({ type: 'deleteItems', items: [id('a')] });
        await a.editor.flush();
        b.editor.apply({ type: 'renameItem', item: id('a'), title: 'Gone' });
        expect((await b.editor.flush()).status).toBe('conflict');
        const held = async () =>
            readCourse((await fixture.store.load(readerApi, MEMBER_REF)).course);
        return { fixture, a, b, held };
    }

    it('caches the saved version on takeTheirs', async () => {
        const fixture = setup();
        const readerApi = fixture.server.api(() => admin);
        const store = createCourseStore({ channel: null, visibility: null });
        await store.load(readerApi, MEMBER_REF);
        const a = await fixture.open(memberA, MEMBER_REF, 'a');
        const env: SessionEnv = {
            gateway: httpCourseGateway(readerApi),
            store,
            mint: counterMint('b'),
        };
        const opened = await openCourseVia(env, { user: admin }, MEMBER_REF);
        if (!opened.ok) throw new Error(opened.error);
        a.editor.apply({ type: 'deleteItems', items: [id('a')] });
        await a.editor.flush();
        opened.editor.apply({ type: 'renameItem', item: id('a'), title: 'Gone' });
        expect((await opened.editor.flush()).status).toBe('conflict');

        await opened.editor.resolveConflict('takeTheirs');

        const held = readCourse((await store.load(readerApi, MEMBER_REF)).course);
        expect(titles(held)).toEqual([['B', 'C'], ['D']]);
    });

    it('updates the reader when every chapter in a stale delete is already gone', async () => {
        const fixture = setup();
        const api = fixture.server.api(() => memberA);
        const store = createCourseStore({ channel: null, visibility: null });
        await store.load(api, MEMBER_REF);
        const local = await openOn({ ...fixture, store }, api);
        const remote = await fixture.open(admin);
        remote.editor.apply({ type: 'renameItem', item: id('b'), title: 'Remote B' });
        remote.editor.apply({ type: 'deleteItems', items: [id('a')] });
        expect((await remote.editor.flush()).status).toBe('saved');

        local.editor.apply({ type: 'deleteItems', items: [id('a')] });
        expect((await local.editor.flush()).status).toBe('saved');
        expect(local.writes).toEqual(['conflict']);
        expect(local.editor.getState().report.skipped).toEqual([]);
        const held = readCourse((await store.load(api, MEMBER_REF)).course);
        expect(titles(held)).toEqual([['Remote B', 'C'], ['D']]);
    });

    it('caches the saved version when keepMine leaves no edits to send', async () => {
        const fixture = setup();
        const readerApi = fixture.server.api(() => admin);
        const store = createCourseStore({ channel: null, visibility: null });
        await store.load(readerApi, MEMBER_REF);
        const a = await fixture.open(memberA, MEMBER_REF, 'a');
        const env: SessionEnv = {
            gateway: httpCourseGateway(readerApi),
            store,
            mint: counterMint('b'),
        };
        const opened = await openCourseVia(env, { user: admin }, MEMBER_REF);
        if (!opened.ok) throw new Error(opened.error);
        a.editor.apply({ type: 'deleteItems', items: [id('a')] });
        await a.editor.flush();
        opened.editor.apply({ type: 'renameItem', item: id('a'), title: 'Gone' });
        expect((await opened.editor.flush()).status).toBe('conflict');

        expect((await opened.editor.resolveConflict('keepMine')).status).toBe('saved');

        const held = readCourse((await store.load(readerApi, MEMBER_REF)).course);
        expect(titles(held)).toEqual(titles(opened.editor.getState().outline));
        expect(titles(held)).toEqual([['B', 'C'], ['D']]);
    });

    it('ignores a stale GET that started during a successful DELETE', async () => {
        const { server, store } = setup();
        const api = server.api(() => memberA);
        const gateway = httpCourseGateway(api);
        let release!: () => void;
        const gate = new Promise<void>((resolve) => {
            release = resolve;
        });
        const delayed = {
            ...gateway,
            async remove(ref: CourseRef) {
                await gate;
                return gateway.remove(ref);
            },
        };
        const deleting = deleteCourseVia({ store, gateway: delayed }, MEMBER_REF);
        expect((await store.load(api, MEMBER_REF)).course.name).toBe('Openings');
        release();
        expect(await deleting).toEqual({ ok: true });
        expect(server.stored(MEMBER_REF.type, MEMBER_REF.id)).toBeUndefined();
        await expect(store.load(api, MEMBER_REF)).rejects.toMatchObject({
            response: { status: 404 },
        });
    });
    it('clears the cache when a read confirms deletion after a lost response', async () => {
        const { server, store } = setup();
        const api = server.api(() => memberA);
        const env = { store, gateway: httpCourseGateway(api) };
        await store.load(api, MEMBER_REF);
        server.schedule({ kind: 'drop' }, 'DELETE');
        expect(await deleteCourseVia(env, MEMBER_REF)).toEqual({ ok: false, error: 'unavailable' });
        expect((await store.load(api, MEMBER_REF)).course.name).toBe('Openings');
        expect(await deleteCourseVia(env, MEMBER_REF)).toEqual({ ok: false, error: 'notFound' });
        expect(server.stored(MEMBER_REF.type, MEMBER_REF.id)).toBeUndefined();
        await expect(store.load(api, MEMBER_REF)).rejects.toMatchObject({
            response: { status: 404 },
        });
    });
    it.each(['keepMine', 'takeTheirs'] as const)(
        'keeps the editor and reader in sync after %s resolves a first-save conflict',
        async (choice) => {
            const { server, store } = setup();
            const api = server.api(() => memberA);
            const env = { store, gateway: httpCourseGateway(api), mint: counterMint('first') };
            const out = newCourseVia(env, { user: memberA }, { family: 'personal', name: 'First' });
            if (!out.ok) throw Error('fixture');
            const editor = out.editor,
                ref = editor.ref;
            editor.apply({ type: 'setCourseSettings', settings: { name: 'Mine' } });
            server.schedule({ kind: 'drop' }, 'PUT');
            expect((await editor.flush()).status).toBe('failed');
            const saved = server.stored(ref.type, ref.id);
            expect(server.put(admin, { ...saved, name: 'Theirs' }).status).toBe(200);
            expect((await editor.flush()).status).toBe('conflict');
            expect((await editor.resolveConflict(choice)).status).toBe('saved');
            expect(editor.getState().stored).toBe(true);
            const wanted = choice === 'keepMine' ? 'Mine' : 'Theirs';
            expect((await store.load(api, ref)).course.name).toBe(wanted);
            expect(server.stored(ref.type, ref.id)?.name).toBe(wanted);
        },
    );
    it('drops a deleted course from the store and tells its readers', async () => {
        const fixture = setup();
        const api = fixture.server.api(() => memberA);
        await fixture.store.load(api, MEMBER_REF);
        const listener = vi.fn();
        fixture.store.subscribe(MEMBER_REF, listener);

        const deleted = await deleteCourseVia(
            { gateway: httpCourseGateway(api), store: fixture.store },
            MEMBER_REF,
        );

        expect(deleted).toEqual({ ok: true });
        expect(listener).toHaveBeenCalledTimes(1);
        await expect(fixture.store.load(api, MEMBER_REF)).rejects.toBeTruthy();
    });

    it('drops a course from the store when a save finds it deleted', async () => {
        const fixture = setup();
        const api = fixture.server.api(() => memberA);
        await fixture.store.load(api, MEMBER_REF);
        const { editor } = await fixture.open(memberA);
        fixture.server.delete(memberA, MEMBER_REF.type, MEMBER_REF.id);

        editor.apply({ type: 'renameItem', item: id('a'), title: 'Too late' });

        expect(await editor.flush()).toEqual({ status: 'blocked', reason: { kind: 'notFound' } });
        await expect(fixture.store.load(api, MEMBER_REF)).rejects.toBeTruthy();
    });

    it('preserves a newer cached version when resolving a conflict', async () => {
        const { a, b, held } = await conflictOverDeletedItem();
        a.editor.apply({ type: 'renameItem', item: id('b'), title: 'B newest' });
        await a.editor.flush();

        await b.editor.resolveConflict('takeTheirs');

        expect(itemOf(await held(), 'b').title).toBe('B newest');
    });

    it('keeps saving when a reader listener throws', async () => {
        const fixture = setup();
        await fixture.store.load(
            fixture.server.api(() => memberA),
            MEMBER_REF,
        );
        const error = vi.spyOn(logger, 'error').mockImplementation(() => null);
        const second = vi.fn();
        fixture.store.subscribe(MEMBER_REF, () => {
            throw new Error('reader hook failed');
        });
        fixture.store.subscribe(MEMBER_REF, second);
        const { editor } = await fixture.open(memberA);

        editor.apply({ type: 'renameItem', item: id('a'), title: 'One' });
        void editor.flush();
        await vi.advanceTimersByTimeAsync(100);
        editor.apply({ type: 'renameItem', item: id('b'), title: 'Two' });
        await vi.advanceTimersByTimeAsync(10_000);

        expect(second).toHaveBeenCalled();
        expect(editor.getState().save.status).toBe('saved');
        expect(titles(storedOutline(fixture.server))[0]).toEqual(['One', 'Two', 'C']);
        error.mockRestore();
    });
});

describe('HTTP 409 without a course in the response', () => {
    it('fetches the latest course and rebases local edits', async () => {
        const fixture = setup();
        const inner = fixture.server.api(() => memberA);
        const api: CourseApi = {
            ...inner,
            setCourse: (course) =>
                inner.setCourse(course).catch((error: AxiosError<{ course?: unknown }>) => {
                    delete error.response?.data?.course;
                    throw error;
                }),
        };
        const { editor, writes } = await openOn(fixture, api);
        const other = await fixture.open(admin, MEMBER_REF, 'b');
        other.editor.apply({ type: 'renameItem', item: id('d'), title: 'Theirs' });
        await other.editor.flush();

        editor.apply({ type: 'renameItem', item: id('a'), title: 'Mine' });

        expect((await editor.flush()).status).toBe('saved');
        expect(writes).toEqual(['conflict', 'saved']);
        expect(titles(storedOutline(fixture.server))).toEqual([['Mine', 'B', 'C'], ['Theirs']]);
    });
});

describe('The stored flag', () => {
    it('changes from false to true on the first successful save', async () => {
        const fixture = setup();
        const env: SessionEnv = {
            gateway: httpCourseGateway(fixture.server.api(() => memberA)),
            store: fixture.store,
            mint: counterMint('n'),
        };
        const created = newCourseVia(env, { user: memberA }, { family: 'personal', name: 'Mine' });
        if (!created.ok) throw new Error(created.error);
        expect(created.editor.getState().stored).toBe(false);

        created.editor.apply({ type: 'addSection', name: 'Chapter I' });
        expect((await created.editor.flush()).status).toBe('saved');

        expect(created.editor.getState().stored).toBe(true);
    });

    it('is true for a course opened from the server', async () => {
        const { editor } = await setup().open(memberA);

        expect(editor.getState().stored).toBe(true);
    });

    it('is true after takeTheirs resolves a first-save conflict following a lost response', async () => {
        const fixture = setup();
        const env: SessionEnv = {
            gateway: httpCourseGateway(fixture.server.api(() => memberA)),
            store: fixture.store,
            mint: counterMint('p'),
        };
        const created = newCourseVia(env, { user: memberA }, { family: 'personal', name: 'First' });
        if (!created.ok) throw new Error(created.error);
        const { editor } = created;
        fixture.server.schedule({ kind: 'drop' }, 'PUT');
        editor.apply({ type: 'setCourseSettings', settings: { name: 'My title' } });
        expect((await editor.flush()).status).toBe('failed');
        const saved = fixture.server.stored(editor.ref.type, editor.ref.id);
        expect(fixture.server.put(admin, { ...saved, name: 'Other title' }).status).toBe(200);
        expect((await editor.flush()).status).toBe('conflict');

        expect((await editor.resolveConflict('takeTheirs')).status).toBe('saved');

        expect(editor.getState().outline.settings.name).toBe('Other title');
        expect(editor.getState().stored).toBe(true);
    });
});

describe('a new Dojo course', () => {
    it('saves an unnamed course once it has a name', async () => {
        const fixture = setup();
        const env: SessionEnv = {
            gateway: httpCourseGateway(fixture.server.api(() => admin)),
            store: fixture.store,
            mint: counterMint('p'),
        };
        const created = newCourseVia(env, { user: admin }, { family: 'dojo', name: '' });
        if (!created.ok) throw new Error(created.error);

        created.editor.apply({ type: 'setCourseSettings', settings: { name: 'New study' } });

        expect(await created.editor.flush()).toEqual({ status: 'saved' });
        expect(fixture.server.stored('STUDY', created.editor.ref.id)?.name).toBe('New study');
    });
});

describe('replaying concurrent course edits', () => {
    function storedCourse(server: FakeCourseServer, ref: CourseRef) {
        const course = server.stored(ref.type, ref.id);
        if (!course) throw new Error('expected a stored course');
        return course;
    }

    function chapterOf(course: Course, index = 0) {
        const chapter = course.chapters?.[index];
        if (!chapter) throw new Error(`expected chapter ${index}`);
        return chapter;
    }

    function gamesOf(course: Course, index = 0) {
        const games = chapterOf(course, index).modules[0].pgns;
        if (!games) throw new Error(`expected games in chapter ${index}`);
        return games;
    }

    it('keeps the new chapter description in a PGN module across section deletion', async () => {
        const fixture = setup(legacyStudy(), admin);
        const local = await fixture.open(admin, STUDY_REF, 'local');
        local.editor.apply({ type: 'deleteSection', section: sid('g1') });

        const remote = storedCourse(fixture.server, STUDY_REF);
        chapterOf(remote).modules[0].description = 'New instructions from a second admin';
        expect(
            fixture.server.put(admin, prepareCourseForSave(remote, CourseStatus.Published)).status,
        ).toBe(200);
        expect(
            fixture.server.stored(STUDY_REF.type, STUDY_REF.id)?.chapters?.[0].modules[0]
                .description,
        ).toBe('New instructions from a second admin');

        const saved = await local.editor.flush();
        const stored = storedCourse(fixture.server, STUDY_REF);
        expect.soft(saved).toMatchObject({
            status: 'conflict',
            report: { skipped: [{ error: { kind: 'sectionChanged' } }] },
        });
        expect(
            stored.chapters?.flatMap((chapter) => chapter.modules.map((mod) => mod.description)),
        ).toContain('New instructions from a second admin');
    });

    it('keeps the new section title across section deletion', async () => {
        const fixture = setup();
        const local = await fixture.open(memberA, MEMBER_REF, 'local');
        const remote = await fixture.open(memberA, MEMBER_REF, 'remote');
        local.editor.apply({ type: 'deleteSection', section: sid('s1') });
        remote.editor.apply({
            type: 'renameSection',
            section: sid('s1'),
            name: 'New section title',
        });
        expect((await remote.editor.flush()).status).toBe('saved');
        expect.soft((await local.editor.flush()).status).toBe('conflict');
        expect(storedOutline(fixture.server).sections.map((section) => section.name)).toContain(
            'New section title',
        );
    });

    it('asks again before deleting a section whose item moved out', async () => {
        const fixture = setup();
        const local = await fixture.open(memberA, MEMBER_REF, 'local');
        const remote = await fixture.open(memberA, MEMBER_REF, 'remote');
        local.editor.apply({ type: 'deleteSection', section: sid('s1') });
        remote.editor.apply({ type: 'moveItems', items: [id('a')], to: { section: sid('s2') } });
        expect((await remote.editor.flush()).status).toBe('saved');
        expect(await local.editor.flush()).toMatchObject({
            status: 'conflict',
            report: { skipped: [{ error: { kind: 'sectionChanged', section: 's1' } }] },
        });
        expect(titles(storedOutline(fixture.server))).toEqual([
            ['B', 'C'],
            ['D', 'A'],
        ]);
    });

    it('cancels a section deletion when a chapter moves into it on retry', async () => {
        const fixture = setup();
        const inner = fixture.server.api(() => memberA);
        let request = 0;
        const local = await openOn(fixture, {
            ...inner,
            async setCourse(course) {
                if (++request === 2) {
                    const latest = storedCourse(fixture.server, MEMBER_REF);
                    const [incoming] = gamesOf(latest).splice(0, 1);
                    gamesOf(latest, 1).push(incoming);
                    expect(fixture.server.put(admin, latest).status).toBe(200);
                }
                return inner.setCourse(course);
            },
        });
        const remote = await fixture.open(memberA, MEMBER_REF, 'remote');
        local.editor.apply({ type: 'deleteSection', section: sid('s2') });
        remote.editor.apply({ type: 'setCourseSettings', settings: { name: 'Unrelated change' } });
        expect((await remote.editor.flush()).status).toBe('saved');
        expect(await local.editor.flush()).toMatchObject({
            status: 'conflict',
            report: { skipped: [{ error: { kind: 'sectionChanged', section: 's2' } }] },
        });
        expect((await local.editor.resolveConflict('keepMine')).status).toBe('saved');
        expect(titles(storedOutline(fixture.server))).toEqual([
            ['B', 'C'],
            ['D', 'A'],
        ]);
        expect(local.writes).toEqual(['conflict', 'conflict']);
    });

    it.each(['moveItems', 'setItemSettings'] as const)(
        'applies %s to the remaining item after a concurrent deletion in a legacy course',
        async (type) => {
            const fixture = setup(legacyStudy(), admin);
            const local = await fixture.open(admin, STUDY_REF, 'local');
            const remote = await fixture.open(admin, STUDY_REF, 'remote');
            const [lost, survivor] = local.editor.getState().outline.sections[0].items;
            local.editor.apply(
                type === 'moveItems'
                    ? { type, items: [lost.id, survivor.id], to: { section: sid('g2') } }
                    : { type, items: [lost.id, survivor.id], settings: { mode: 'solve' } },
            );
            remote.editor.apply({ type: 'deleteItems', items: [lost.id] });
            expect((await remote.editor.flush()).status).toBe('saved');
            const conflict = await local.editor.flush();
            expect(conflict.status).toBe('conflict');
            if (conflict.status !== 'conflict') throw new Error('no conflict');
            expect(conflict.report.skipped).toMatchObject([
                {
                    op: { type, items: [lost.id] },
                    error: { kind: 'unidentifiedItem', item: lost.id },
                },
            ]);
            expect((await local.editor.resolveConflict('keepMine')).status).toBe('saved');
            const stored = storedOutline(fixture.server, STUDY_REF);
            if (type === 'moveItems') {
                expect(stored.sections[1].items.map((item) => item.id)).toContain(survivor.id);
            } else {
                expect(itemOf(stored, survivor.id).settings.mode).toBe('solve');
            }
        },
    );

    it('applies a partial bulk edit after a second, unrelated conflict', async () => {
        const fixture = setup();
        const local = await fixture.open(memberA, MEMBER_REF, 'local');
        const remote = await fixture.open(memberA, MEMBER_REF, 'remote');
        local.editor.apply({
            type: 'setItemSettings',
            items: [id('a'), id('b')],
            settings: { mode: 'solve' },
        });
        remote.editor.apply({ type: 'deleteItems', items: [id('a')] });
        expect((await remote.editor.flush()).status).toBe('saved');
        expect(await local.editor.flush()).toMatchObject({
            status: 'conflict',
            report: {
                skipped: [{ op: { items: ['a'] }, error: { kind: 'missingItem', item: 'a' } }],
            },
        });
        remote.editor.apply({ type: 'renameItem', item: id('d'), title: 'Unrelated change' });
        expect((await remote.editor.flush()).status).toBe('saved');
        const result = await local.editor.resolveConflict('keepMine');
        expect.soft(result.status).toBe('saved');
        expect.soft(itemOf(storedOutline(fixture.server), 'b').settings.mode).toBe('solve');
    });

    it('keeps a restored item out of a previously approved bulk edit', async () => {
        const initial = { ...legacyStudy(), itemsKeyed: true, chapters: memberCourse().chapters };
        const fixture = setup(initial, admin);
        const local = await fixture.open(admin, STUDY_REF, 'local');
        const remote = await fixture.open(admin, STUDY_REF, 'remote');
        const source = storedCourse(fixture.server, STUDY_REF);
        const archived = gamesOf(source)[0];
        local.editor.apply({
            type: 'setItemSettings',
            items: [id('a'), id('b')],
            settings: { mode: 'solve' },
        });
        remote.editor.apply({ type: 'deleteItems', items: [id('a')] });
        expect((await remote.editor.flush()).status).toBe('saved');
        expect(await local.editor.flush()).toMatchObject({
            status: 'conflict',
            report: {
                skipped: [{ op: { items: ['a'] }, error: { kind: 'missingItem', item: 'a' } }],
            },
        });
        const latest = storedCourse(fixture.server, STUDY_REF);
        gamesOf(latest).push(archived);
        expect(
            fixture.server.put(admin, prepareCourseForSave(latest, CourseStatus.Published)).status,
        ).toBe(200);
        const response = await local.editor.resolveConflict('keepMine');
        expect(response.status).toBe('saved');
        const stored = storedOutline(fixture.server, STUDY_REF);
        expect(itemOf(stored, 'a').settings.mode).toBe('inherit');
        expect(itemOf(stored, 'b').settings.mode).toBe('solve');
    });

    it('skips a missing chapter and leaves it intact if restored on retry', async () => {
        const fixture = setup();
        const archived = gamesOf(memberCourse())[0];
        const inner = fixture.server.api(() => memberA);
        let request = 0;
        const local = await openOn(fixture, {
            ...inner,
            async setCourse(course) {
                if (++request === 2) {
                    const latest = storedCourse(fixture.server, MEMBER_REF);
                    gamesOf(latest).push(archived);
                    expect(fixture.server.put(admin, latest).status).toBe(200);
                }
                return inner.setCourse(course);
            },
        });
        const remote = await fixture.open(memberA, MEMBER_REF, 'remote');
        local.editor.apply({ type: 'deleteItems', items: [id('a'), id('b')] });
        remote.editor.apply({ type: 'deleteItems', items: [id('a')] });
        expect((await remote.editor.flush()).status).toBe('saved');

        expect((await local.editor.flush()).status).toBe('saved');
        expect(local.writes).toEqual(['conflict', 'conflict', 'saved']);
        expect(local.editor.getState().report.skipped).toEqual([]);
        expect(titles(storedOutline(fixture.server))).toEqual([['C', 'A'], ['D']]);
    });

    it('preserves reading order when replaying a bulk move whose anchor was selected', async () => {
        const fixture = setup();
        const local = await fixture.open(memberA, MEMBER_REF, 'local');
        const remote = await fixture.open(memberA, MEMBER_REF, 'remote');
        local.editor.apply({
            type: 'moveItems',
            items: [id('c'), id('a')],
            to: { section: sid('s1'), before: id('a') },
        });
        remote.editor.apply({ type: 'renameItem', item: id('d'), title: 'Remote D' });
        expect((await remote.editor.flush()).status).toBe('saved');
        expect((await local.editor.flush()).status).toBe('saved');
        expect(titles(storedOutline(fixture.server))).toEqual([['A', 'C', 'B'], ['Remote D']]);
    });

    it('keeps the selected games in the same destination module after a 409', async () => {
        const original = memberCourse();
        chapterOf(original).modules.push(module('extra', gamesOf(original).splice(1)));
        const fixture = setup(original);
        const local = await fixture.open(memberA, MEMBER_REF, 'local');
        const remote = await fixture.open(memberA, MEMBER_REF, 'remote');
        local.editor.apply({
            type: 'moveItems',
            items: [id('b'), id('c')],
            to: { section: sid('s1') },
        });
        remote.editor.apply({ type: 'renameItem', item: id('d'), title: 'Remote D' });
        expect((await remote.editor.flush()).status).toBe('saved');
        expect((await local.editor.flush()).status).toBe('saved');
        const modules = fixture.server.stored(MEMBER_REF.type, MEMBER_REF.id)?.chapters?.[0]
            .modules;
        expect(modules?.map((mod) => mod.pgns?.length ?? 0)).toEqual([3, 0]);
    });

    it('preserves concurrent unpublication of a Dojo study that had no status', async () => {
        const fixture = setup(legacyStudy(), admin);
        fixture.server.seed({ ...legacyStudy(), status: undefined });
        const local = await fixture.open(admin, STUDY_REF, 'local');
        const remote = await fixture.open(admin, STUDY_REF, 'remote');
        local.editor.apply({ type: 'renameSection', section: sid('g2'), name: 'New title' });
        remote.editor.apply({ type: 'setCourseSettings', settings: { audience: 'editors' } });
        expect((await remote.editor.flush()).status).toBe('saved');
        expect((await local.editor.flush()).status).toBe('saved');
        expect(local.writes).toEqual(['conflict', 'saved']);
        expect(fixture.server.stored(STUDY_REF.type, STUDY_REF.id)?.status).toBe('DRAFT');
        expect(fixture.server.get(memberA, STUDY_REF.type, STUDY_REF.id).status).toBe(404);
    });

    it('keeps an explicit Dojo description after a rename', async () => {
        const fixture = setup(legacyStudy(), admin);
        const local = await fixture.open(admin, STUDY_REF);
        local.editor.apply({ type: 'setCourseSettings', settings: { name: 'New course name' } });
        expect((await local.editor.flush()).status).toBe('saved');
        expect(fixture.server.stored(STUDY_REF.type, STUDY_REF.id)?.description).toBe(
            'Made in the admin form.',
        );
    });

    it('keeps the saved title of a legacy chapter when deleting the rest of a selection', async () => {
        const fixture = setup(legacyStudy(), admin);
        const local = await fixture.open(admin, STUDY_REF, 'local');
        const remote = await fixture.open(admin, STUDY_REF, 'remote');
        const ids = local.editor.getState().outline.sections[0].items.map((view) => view.id);
        remote.editor.apply({ type: 'renameItem', item: ids[1], title: 'Saved B' });
        expect((await remote.editor.flush()).status).toBe('saved');
        local.editor.apply({ type: 'deleteItems', items: [ids[0], ids[1]] });
        expect(await local.editor.flush()).toMatchObject({
            status: 'conflict',
            report: { skipped: [{ error: { kind: 'itemChanged', title: 'Saved B' } }] },
        });
        expect((await local.editor.resolveConflict('keepMine')).status).toBe('saved');
        expect(titles(storedOutline(fixture.server, STUDY_REF))[0]).toEqual(['Saved B', 'Games 3']);
    });

    it('deletes unchanged legacy chapters when another chapter was renamed', async () => {
        const fixture = setup(legacyStudy(), admin);
        const local = await fixture.open(admin, STUDY_REF, 'local');
        const remote = await fixture.open(admin, STUDY_REF, 'remote');
        const ids = local.editor.getState().outline.sections[0].items.map((view) => view.id);
        remote.editor.apply({ type: 'renameItem', item: ids[2], title: 'Saved C' });
        expect((await remote.editor.flush()).status).toBe('saved');
        local.editor.apply({ type: 'deleteItems', items: [ids[0], ids[1]] });
        expect((await local.editor.flush()).status).toBe('saved');
        expect(titles(storedOutline(fixture.server, STUDY_REF))[0]).toEqual(['Saved C']);
    });

    it('asks again before deleting a reordered legacy section', async () => {
        const original = legacyStudy();
        chapterOf(original).modules[0].pgns = [
            '[StudyTitle "First game"]\n\n1. e4 *',
            '[StudyTitle "Second game"]\n\n1. d4 *',
        ];
        const fixture = setup(original, admin);
        const local = await fixture.open(admin, STUDY_REF, 'local');
        local.editor.apply({ type: 'deleteSection', section: sid('g1') });
        const remote = storedCourse(fixture.server, STUDY_REF);
        gamesOf(remote).reverse();
        expect(
            fixture.server.put(admin, prepareCourseForSave(remote, CourseStatus.Published)).status,
        ).toBe(200);
        expect(
            storedOutline(fixture.server, STUDY_REF).sections[0].items.map((view) => view.title),
        ).toEqual(['Second game', 'First game']);
        expect(await local.editor.flush()).toMatchObject({
            status: 'conflict',
            report: { skipped: [{ error: { kind: 'sectionChanged', section: 'g1' } }] },
        });
        expect(
            storedOutline(fixture.server, STUDY_REF).sections.map((section) => section.id),
        ).toEqual(['g1', 'g2']);
    });

    it('reports two missing targets and saves the remaining keyed item', async () => {
        const fixture = setup();
        const local = await fixture.open(memberA, MEMBER_REF, 'local');
        const remote = await fixture.open(memberA, MEMBER_REF, 'remote');
        local.editor.apply({
            type: 'moveItems',
            items: [id('a'), id('b'), id('c')],
            to: { section: sid('s2') },
        });
        remote.editor.apply({ type: 'deleteItems', items: [id('a'), id('c')] });
        expect((await remote.editor.flush()).status).toBe('saved');
        const conflict = await local.editor.flush();
        if (conflict.status !== 'conflict') throw new Error(conflict.status);
        expect(conflict.report.skipped).toMatchObject([
            { op: { items: ['a'] }, error: { kind: 'missingItem', item: 'a' } },
            { op: { items: ['c'] }, error: { kind: 'missingItem', item: 'c' } },
        ]);
        expect((await local.editor.resolveConflict('keepMine')).status).toBe('saved');
        expect(titles(storedOutline(fixture.server))).toEqual([[], ['D', 'B']]);
    });

    it('uses the course name as the default description only for Dojo drafts', async () => {
        const fixture = setup();
        for (const family of ['dojo', 'personal'] as const) {
            const created = newCourseVia(
                {
                    gateway: httpCourseGateway(fixture.server.api(() => admin)),
                    store: fixture.store,
                    mint: counterMint(family),
                },
                { user: admin },
                { family, name: '' },
            );
            if (!created.ok) throw new Error(created.error);
            created.editor.apply({ type: 'setCourseSettings', settings: { name: '' } });
            expect(await created.editor.flush()).toMatchObject({
                status: 'blocked',
                reason: { kind: 'invalid' },
            });
            created.editor.apply({ type: 'setCourseSettings', settings: { name: 'Development' } });
            expect((await created.editor.flush()).status).toBe('saved');
            const row = fixture.server.stored(created.editor.ref.type, created.editor.ref.id);
            expect(row).toMatchObject({
                name: 'Development',
                status: 'DRAFT',
                description: family === 'dojo' ? 'Development' : '',
            });
        }
    });

    it('uses the completed Dojo size when accepting a near-limit PGN import', async () => {
        const fixture = setup();
        const writer = recording(httpCourseGateway(fixture.server.api(() => admin)));
        const created = newCourseVia(
            {
                gateway: writer.gateway,
                store: fixture.store,
                mint: counterMint('size'),
            },
            { user: admin },
            { family: 'dojo', name: '' },
        );
        if (!created.ok) throw new Error(created.error);
        const { editor } = created;
        editor.apply({
            type: 'setCourseSettings',
            settings: { name: 'A study of early development' },
        });
        const section = editor.apply({ type: 'addSection', name: 'Chapter one' });
        if (!section.ok || !section.created.section) throw new Error('section');
        const added = editor.apply({
            type: 'addItems',
            to: { section: section.created.section },
            untitled: 'Game',
            games: [
                {
                    title: 'Development',
                    settings: {},
                    pgn: '1. e4 { ' + 'x'.repeat(399_262) + ' } *',
                },
            ],
        });
        if (added.ok) throw new Error('accepted over-limit import');
        expect(added.error).toMatchObject({ kind: 'tooLarge', bytes: 400019 });
        const displayedBytes = editor.getState().outline.size.bytes;
        const result = await editor.flush();
        expect(result.status).toBe('saved');
        expect(writer.sent).toHaveLength(1);
        expect(displayedBytes).toBe(storedBytes(writer.sent[0]));
    });
});

describe('publishing a course after conflict resolution', () => {
    it('publishes the accepted version even if Keep mine fails to save later edits', async () => {
        const fixture = setup();
        const { server } = fixture;
        const api = server.api(() => admin);
        const local = createCourseStore({ channel: null, visibility: null });
        const env = { store: local, gateway: httpCourseGateway(api), mint: counterMint('local') };
        await local.load(api, MEMBER_REF);
        const opened = await openCourseVia(env, { user: admin }, MEMBER_REF);
        if (!opened.ok) throw Error('setup');
        const remote = await fixture.open(memberA);
        remote.editor.apply({ type: 'deleteItems', items: [id('a')] });
        await remote.editor.flush();
        opened.editor.apply({ type: 'renameItem', item: id('a'), title: 'Gone' });
        opened.editor.apply({ type: 'renameItem', item: id('b'), title: 'New B' });
        expect((await opened.editor.flush()).status).toBe('conflict');
        server.schedule({ kind: 'fail', status: 500 }, 'PUT');
        expect((await opened.editor.resolveConflict('keepMine')).status).toBe('failed');
        const held = readCourse((await local.load(api, MEMBER_REF)).course);
        expect(titles(held)).toEqual([['B', 'C'], ['D']]);
    });
});

describe('concurrent edits to a chapter', () => {
    it('deletes a local addition when a concurrent insert changes its automatic title', async () => {
        const fixture = setup();
        const local = await fixture.open(memberA, MEMBER_REF, 'local');
        const remote = await fixture.open(admin, MEMBER_REF, 'remote');
        const add = {
            type: 'addItems',
            to: { section: sid('s2') },
            untitled: 'Chapter',
        } as const;
        const added = local.editor.apply({ ...add, games: [{ pgn: '1. b3 *', settings: {} }] });
        if (!added.ok) throw new Error(added.error.kind);
        local.editor.apply({ type: 'deleteItems', items: added.created.items });
        remote.editor.apply({
            ...add,
            games: [{ pgn: '1. c4 *', title: 'English', settings: {} }],
        });
        expect((await remote.editor.flush()).status).toBe('saved');

        expect((await local.editor.flush()).status).toBe('saved');
        expect(local.editor.getState().report).toEqual({ skipped: [], overwritten: [] });
        expect(titles(storedOutline(fixture.server))[1]).toEqual(['D', 'English']);
        expect(local.writes[0]).toBe('conflict');
    });

    it('moves the saved PGN when the other author edited a selected chapter', async () => {
        const fixture = setup();
        const local = await fixture.open(memberA);
        const remote = await fixture.open(admin);
        local.editor.apply({
            type: 'moveItems',
            items: [id('a'), id('b')],
            to: { section: sid('s2') },
        });
        const board = boardOf(remote.editor, 'b');
        remote.editor.bindBoard(id('b'), board);
        board.move('c4');
        board.setComment('Queen’s Gambit');
        expect((await remote.editor.flush()).status).toBe('saved');
        const savedPgn = itemOf(storedOutline(fixture.server), 'b').pgn;

        expect((await local.editor.flush()).status).toBe('saved');
        const stored = storedOutline(fixture.server);
        expect(titles(stored)).toEqual([['C'], ['D', 'A', 'B']]);
        expect(itemOf(stored, 'b').pgn).toBe(savedPgn);
        expect(savedPgn).toContain('Queen’s Gambit');
    });

    it('bulk mode changes preserve the side the other author saved', async () => {
        const fixture = setup();
        const local = await fixture.open(memberA);
        const remote = await fixture.open(admin);
        local.editor.apply({
            type: 'setItemSettings',
            items: [id('a'), id('b')],
            settings: { mode: 'lesson' },
        });
        remote.editor.apply({
            type: 'setItemSettings',
            items: [id('b')],
            settings: { side: 'black' },
        });
        expect((await remote.editor.flush()).status).toBe('saved');

        expect((await local.editor.flush()).status).toBe('saved');
        const stored = storedOutline(fixture.server);
        expect(itemOf(stored, 'a').settings.mode).toBe('lesson');
        expect(itemOf(stored, 'b').settings).toEqual({ mode: 'lesson', side: 'black' });
    });

    it('a rename preserves a chapter setting the other author saved', async () => {
        const fixture = setup();
        const local = await fixture.open(memberA);
        const remote = await fixture.open(admin);
        local.editor.apply({ type: 'renameItem', item: id('a'), title: 'New title' });
        remote.editor.apply({
            type: 'setItemSettings',
            items: [id('a')],
            settings: { mode: 'solve' },
        });
        expect((await remote.editor.flush()).status).toBe('saved');

        expect((await local.editor.flush()).status).toBe('saved');
        expect(itemOf(storedOutline(fixture.server), 'a')).toMatchObject({
            title: 'New title',
            settings: { mode: 'solve' },
        });
    });
});

describe('competing edits to a chapter field', () => {
    it('asks before replacing the saved title and lets the author take it', async () => {
        const fixture = setup();
        const local = await fixture.open(memberA);
        const remote = await fixture.open(admin);
        local.editor.apply({ type: 'renameItem', item: id('b'), title: 'Local title' });
        remote.editor.apply({ type: 'renameItem', item: id('b'), title: 'Remote title' });
        expect((await remote.editor.flush()).status).toBe('saved');

        expect(await local.editor.flush()).toMatchObject({
            status: 'conflict',
            report: { overwrittenFields: [{ item: 'b', field: 'title', title: 'Remote title' }] },
        });
        expect(itemOf(storedOutline(fixture.server), 'b').title).toBe('Remote title');
        expect((await local.editor.resolveConflict('takeTheirs')).status).toBe('saved');
        expect(itemOf(local.editor.getState().outline, 'b').title).toBe('Remote title');
        expect(local.writes).toEqual(['conflict']);
    });

    it('identifies the chapter whose saved mode conflicts with a bulk edit', async () => {
        const fixture = setup();
        const local = await fixture.open(memberA);
        const remote = await fixture.open(admin);
        local.editor.apply({
            type: 'setItemSettings',
            items: [id('a'), id('b')],
            settings: { mode: 'lesson' },
        });
        remote.editor.apply({
            type: 'setItemSettings',
            items: [id('b')],
            settings: { mode: 'solve', side: 'black' },
        });
        expect((await remote.editor.flush()).status).toBe('saved');

        expect(await local.editor.flush()).toMatchObject({
            status: 'conflict',
            report: { overwrittenFields: [{ item: 'b', field: 'mode', title: 'B' }] },
        });
        const held = storedOutline(fixture.server);
        expect(itemOf(held, 'a').settings.mode).toBe('inherit');
        expect(itemOf(held, 'b').settings.mode).toBe('solve');

        expect((await local.editor.resolveConflict('keepMine')).status).toBe('saved');
        const stored = storedOutline(fixture.server);
        expect(itemOf(stored, 'a').settings.mode).toBe('lesson');
        expect(itemOf(stored, 'b').settings).toEqual({ mode: 'lesson', side: 'black' });
    });

    it('asks before moving a chapter that the other author moved to a different section', async () => {
        const initial = memberCourse();
        initial.chapters?.push({ name: 'Three', modules: [module('s3', [])] });
        const fixture = setup(initial);
        const local = await fixture.open(memberA);
        const remote = await fixture.open(admin);
        local.editor.apply({ type: 'moveItems', items: [id('a')], to: { section: sid('s2') } });
        remote.editor.apply({ type: 'moveItems', items: [id('a')], to: { section: sid('s3') } });
        expect((await remote.editor.flush()).status).toBe('saved');

        expect(await local.editor.flush()).toMatchObject({
            status: 'conflict',
            report: { overwrittenFields: [{ item: 'a', field: 'placement', title: 'A' }] },
        });
        expect(titles(storedOutline(fixture.server))).toEqual([['B', 'C'], ['D'], ['A']]);
        expect((await local.editor.resolveConflict('keepMine')).status).toBe('saved');
        expect(titles(storedOutline(fixture.server))).toEqual([['B', 'C'], ['D', 'A'], []]);
    });

    it('names a competing side separately from an agreed mode on the same chapter', async () => {
        const fixture = setup();
        const local = await fixture.open(memberA);
        const remote = await fixture.open(admin);
        local.editor.apply({
            type: 'setItemSettings',
            items: [id('b')],
            settings: { mode: 'lesson', side: 'white' },
        });
        remote.editor.apply({
            type: 'setItemSettings',
            items: [id('b')],
            settings: { mode: 'lesson', side: 'black' },
        });
        expect((await remote.editor.flush()).status).toBe('saved');

        expect(await local.editor.flush()).toMatchObject({
            status: 'conflict',
            report: { overwrittenFields: [{ item: 'b', field: 'side', title: 'B' }] },
        });
        expect(itemOf(storedOutline(fixture.server), 'b').settings.side).toBe('black');
    });

    it.each(['keepMine', 'takeTheirs'] as const)(
        'settles a field conflict and a skipped delete after %s without another write',
        async (choice) => {
            const fixture = setup();
            const local = await fixture.open(memberA, MEMBER_REF, 'local');
            const remote = await fixture.open(admin, MEMBER_REF, 'remote');
            remote.editor.apply({ type: 'renameItem', item: id('a'), title: 'RA' });
            remote.editor.apply({
                type: 'setItemSettings',
                items: [id('b')],
                settings: { side: 'black' },
            });
            move(remote.editor, 'c', 's2');
            expect((await remote.editor.flush()).status).toBe('saved');
            local.editor.apply({ type: 'renameItem', item: id('a'), title: 'LA' });
            local.editor.apply({
                type: 'setItemSettings',
                items: [id('b'), id('d')],
                settings: { side: 'white' },
            });
            move(local.editor, 'c', 's1', 'a');
            local.editor.apply({ type: 'deleteItems', items: [id('a')] });
            const conflict = await local.editor.flush();
            expect(conflict).toMatchObject({
                status: 'conflict',
                report: {
                    skipped: [{ error: { kind: 'itemChanged', item: 'a', title: 'RA' } }],
                    overwrittenFields: [
                        { item: 'a', field: 'title' },
                        { item: 'b', field: 'side' },
                        { item: 'c', field: 'placement' },
                    ],
                },
            });
            expect((await local.editor.resolveConflict(choice)).status).toBe('saved');
            const writes = local.writes.length;
            expect((await local.editor.flush()).status).toBe('saved');
            expect(local.writes.length).toBe(writes);
            expect(local.writes.filter((kind) => kind === 'conflict')).toEqual(['conflict']);
            const stored = storedOutline(fixture.server);
            expect(titles(stored)).toEqual(
                choice === 'keepMine'
                    ? [['C', 'LA', 'B'], ['D']]
                    : [
                          ['RA', 'B'],
                          ['D', 'C'],
                      ],
            );
            expect(itemOf(stored, 'b').settings.side).toBe(
                choice === 'keepMine' ? 'white' : 'black',
            );
            expect(itemOf(stored, 'd').settings.side).toBe(
                choice === 'keepMine' ? 'white' : 'auto',
            );
        },
    );

    it('asks again when keeping mine would replace a second field on the same chapter', async () => {
        const fixture = setup();
        const local = await fixture.open(memberA);
        const remote = await fixture.open(admin);
        local.editor.apply({ type: 'renameItem', item: id('b'), title: 'Local title' });
        remote.editor.apply({ type: 'renameItem', item: id('b'), title: 'Remote title' });
        remote.editor.apply({
            type: 'setItemSettings',
            items: [id('b')],
            settings: { mode: 'solve' },
        });
        expect((await remote.editor.flush()).status).toBe('saved');
        expect(await local.editor.flush()).toMatchObject({
            status: 'conflict',
            report: { overwrittenFields: [{ item: 'b', field: 'title' }] },
        });

        local.editor.apply({
            type: 'setItemSettings',
            items: [id('b')],
            settings: { mode: 'lesson' },
        });
        const next = await local.editor.resolveConflict('keepMine');
        expect(next.status).toBe('conflict');
        if (next.status !== 'conflict') return;
        expect(next.report.overwrittenFields?.map(({ field }) => field).sort()).toEqual([
            'mode',
            'title',
        ]);
        expect(itemOf(storedOutline(fixture.server), 'b')).toMatchObject({
            title: 'Remote title',
            settings: { mode: 'solve' },
        });

        expect((await local.editor.resolveConflict('keepMine')).status).toBe('saved');
        expect(itemOf(storedOutline(fixture.server), 'b')).toMatchObject({
            title: 'Local title',
            settings: { mode: 'lesson' },
        });
        expect(local.editor.getState().report).toEqual(next.report);
        local.editor.dismissReport();
        expect(local.editor.getState().report).toEqual({ skipped: [], overwritten: [] });
    });

    it('merges matching titles and settings without asking the author', async () => {
        const fixture = setup();
        const local = await fixture.open(memberA);
        const remote = await fixture.open(admin);
        for (const { editor } of [local, remote]) {
            editor.apply({ type: 'renameItem', item: id('b'), title: 'Agreed title' });
            editor.apply({
                type: 'setItemSettings',
                items: [id('b')],
                settings: { mode: 'lesson', side: 'black' },
            });
        }
        remote.editor.apply({ type: 'renameItem', item: id('a'), title: 'Remote only' });
        expect((await remote.editor.flush()).status).toBe('saved');
        expect((await local.editor.flush()).status).toBe('saved');
        expect(local.writes[0]).toBe('conflict');
        expect(local.states).not.toContain('conflict');
        expect(itemOf(storedOutline(fixture.server), 'b')).toMatchObject({
            title: 'Agreed title',
            settings: { mode: 'lesson', side: 'black' },
        });
    });
});

describe('course milestones', () => {
    const description = 'Play "quietly" [first]  ♞';
    const tasks = 'Annotate the line.\nExplain 100% of the choices.';

    it.each([
        { family: 'member', seed: memberCourse, who: memberA, ref: MEMBER_REF },
        { family: 'Dojo', seed: legacyStudy, who: admin, ref: STUDY_REF },
    ])(
        'saves both units on a $family course, including after switching off',
        async ({ seed, who, ref }) => {
            const fixture = setup(seed(), who);
            const { editor } = await fixture.open(who);
            const before = editor.getState().outline;
            const section = before.sections[0];
            const item = section.items[0].id;
            expect(before.settings.milestoneMode ?? 'off').toBe('off');
            editor.apply({ type: 'setCourseSettings', settings: { milestoneMode: 'chapter' } });
            editor.apply({ type: 'setItemMilestone', item, milestone: { description, tasks } });
            editor.apply({
                type: 'setSectionMilestone',
                section: section.id,
                milestone: { description: 'Section', tasks },
            });
            expect((await editor.flush()).status).toBe('saved');
            const saved = storedOutline(fixture.server, ref);
            expect(saved.settings.milestoneMode).toBe('chapter');
            expect(saved.sections[0].milestone).toEqual({ description: 'Section', tasks });
            expect(saved.sections[0].items[0].milestone).toEqual({ description, tasks });
            expect(saved.size.bytes).toBeGreaterThan(before.size.bytes + tasks.length * 2);
            editor.apply({ type: 'setCourseSettings', settings: { milestoneMode: 'off' } });
            expect((await editor.flush()).status).toBe('saved');
            expect(fixture.server.stored(ref.type, ref.id)).not.toHaveProperty('milestoneMode');
            const reopened = (await fixture.open(who)).editor.getState().outline;
            expect(reopened.settings.milestoneMode ?? 'off').toBe('off');
            expect(reopened.sections[0].items[0].milestone).toEqual({ description, tasks });
        },
    );

    it('merges separate fields on the same section and chapter', async () => {
        const fixture = setup();
        const local = (await fixture.open(memberA)).editor;
        const remote = (await fixture.open(admin)).editor;
        for (const [editor, milestone] of [
            [local, { description }],
            [remote, { tasks }],
        ] as const) {
            editor.apply({ type: 'setItemMilestone', item: id('b'), milestone });
            editor.apply({ type: 'setSectionMilestone', section: sid('s1'), milestone });
        }
        expect((await remote.flush()).status).toBe('saved');
        expect((await local.flush()).status).toBe('saved');
        const stored = storedOutline(fixture.server);
        expect(stored.sections[0].milestone).toEqual({ description, tasks });
        expect(itemOf(stored, 'b').milestone).toEqual({ description, tasks });
    });

    it('asks before replacing the saved mode, section notes and chapter notes', async () => {
        const fixture = setup();
        const local = (await fixture.open(memberA)).editor;
        const remote = (await fixture.open(admin)).editor;
        for (const [editor, mode, notes] of [
            [local, 'section', 'Local'],
            [remote, 'chapter', 'Remote'],
        ] as const) {
            editor.apply({ type: 'setCourseSettings', settings: { milestoneMode: mode } });
            editor.apply({
                type: 'setSectionMilestone',
                section: sid('s1'),
                milestone: { description: notes },
            });
            editor.apply({ type: 'setItemMilestone', item: id('b'), milestone: { tasks: notes } });
        }
        expect((await remote.flush()).status).toBe('saved');
        const result = await local.flush();
        expect(result.status).toBe('conflict');
        if (result.status !== 'conflict') throw Error('Expected conflict');
        expect(result.report.overwrittenMilestones).toEqual(
            expect.arrayContaining([
                { target: { kind: 'course' }, title: 'Openings', field: 'mode' },
                { target: { kind: 'section', section: 's1' }, title: 'One', field: 'description' },
                { target: { kind: 'item', item: 'b' }, title: 'B', field: 'tasks' },
            ]),
        );
        expect((await local.resolveConflict('keepMine')).status).toBe('saved');
        expect(storedOutline(fixture.server).sections[0].milestone?.description).toBe('Local');
    });

    it('disables milestones and preserves concurrent notes and edits in other sections', async () => {
        const fixture = setup({ ...memberCourse(), milestoneMode: 'chapter' });
        const local = (await fixture.open(memberA)).editor;
        const remote = (await fixture.open(admin)).editor;
        local.apply({ type: 'setCourseSettings', settings: { milestoneMode: 'off' } });
        remote.apply({ type: 'setItemMilestone', item: id('d'), milestone: { tasks } });
        remote.apply({
            type: 'setSectionMilestone',
            section: sid('s2'),
            milestone: { description },
        });
        expect((await remote.flush()).status).toBe('saved');
        expect((await local.flush()).status).toBe('saved');
        const reread = storedOutline(fixture.server);
        expect(reread.settings.milestoneMode).toBeUndefined();
        expect(itemOf(reread, 'd').milestone?.tasks).toBe(tasks);
        expect(reread.sections[1].milestone?.description).toBe(description);
    });

    it('keeps saved notes when accepting a change that disables milestones', async () => {
        const fixture = setup({ ...memberCourse(), milestoneMode: 'chapter' });
        const local = (await fixture.open(memberA)).editor;
        const remote = (await fixture.open(admin)).editor;
        local.apply({ type: 'setCourseSettings', settings: { milestoneMode: 'section' } });
        remote.apply({ type: 'setCourseSettings', settings: { milestoneMode: 'off' } });
        remote.apply({ type: 'setItemMilestone', item: id('a'), milestone: { description } });
        expect((await remote.flush()).status).toBe('saved');
        expect(await local.flush()).toMatchObject({
            status: 'conflict',
            report: { overwrittenMilestones: [{ target: { kind: 'course' }, field: 'mode' }] },
        });
        expect((await local.resolveConflict('takeTheirs')).status).toBe('saved');
        const reread = local.getState().outline;
        expect(reread.settings.milestoneMode).toBeUndefined();
        expect(itemOf(reread, 'a').milestone?.description).toBe(description);
    });

    it('rejects oversized milestone notes before changing the draft', async () => {
        const { editor } = await setup().open(memberA);
        const long = '😀'.repeat(1000) + '!';
        expect(
            editor.apply({
                type: 'setItemMilestone',
                item: id('b'),
                milestone: { description: long },
            }).ok,
        ).toBe(false);
        expect(
            editor.apply({
                type: 'setSectionMilestone',
                section: sid('s1'),
                milestone: { tasks: long },
            }).ok,
        ).toBe(false);
        expect(editor.getState().save.status).toBe('saved');
    });
});

describe('previewing a chapter import', () => {
    const defaults = { mode: 'inherit', side: 'auto' } as const;
    const game = (title: string, bytes: number) => ({
        title,
        pgn: `1. e4 { ${'x'.repeat(bytes)} } *`,
        settings: {},
    });

    it.each([
        [memberCourse(), memberA],
        [legacyStudy(), admin],
    ] as const)(
        'keeps sections intact and preserves settings and ownership when splitting $0.type',
        async (source, owner) => {
            const fixture = setup(
                { ...source, allowExport: true, milestoneMode: 'section', offeredModes: ['solve'] },
                owner,
            );
            const { editor } = await fixture.open(admin);
            const writes = fixture.server.writes;
            const before = editor.getState();
            const plan = editor.previewImport(
                [
                    { name: 'First', games: [game('One', 240000)] },
                    { name: 'Second', games: [game('Two', 100000), game('Three', 150000)] },
                    { name: 'Third', games: [game('Four', 200000)] },
                ],
                defaults,
                'Chapter',
                [],
            );
            if (!plan.ok) throw new Error(JSON.stringify(plan.error));
            expect(plan.parts.map(({ name, count }) => [name, count])).toEqual([
                [source.name, 1],
                [source.name + ' (2)', 2],
                [source.name + ' (3)', 1],
            ]);
            await vi.advanceTimersByTimeAsync(5000);
            expect(fixture.server.writes).toBe(writes);
            expect(editor.getState()).toBe(before);
            expect(await plan.confirm()).toMatchObject({ ok: true });
            await plan.confirm();
            expect(fixture.server.writes).toBe(writes + 3);
            const listing = fixture.server.list(owner, { type: source.type });
            for (const part of plan.parts) {
                expect(listing.body).toHaveProperty(
                    'courses',
                    expect.arrayContaining([
                        expect.objectContaining({ id: part.ref.id, name: part.name }),
                    ]),
                );
                const stored = fixture.server.stored(part.ref.type, part.ref.id);
                if (!stored) throw new Error(`Missing saved part ${part.name}`);
                expect(stored).toMatchObject({
                    name: part.name,
                    type: source.type,
                    owner: source.owner,
                    allowExport: true,
                    offeredModes: ['solve'],
                    milestoneMode: 'section',
                    status: part.ref.id === source.id ? source.status : CourseStatus.Draft,
                    cohorts: source.cohorts.length ? source.cohorts : null,
                });
                expect(part).not.toHaveProperty('bytes');
                expect(storedBytes(stored)).toBeLessThanOrEqual(COURSE_BYTE_LIMIT);
            }
            expect(titles(storedOutline(fixture.server, plan.parts[1].ref))).toEqual([
                ['Two', 'Three'],
            ]);
        },
    );

    it('skips an oversized chapter and repeats the section heading in the next part', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const plan = editor.previewImport(
            [
                {
                    section: sid('s1'),
                    name: 'One',
                    games: [
                        game('First', 240000),
                        game('Very long', 420000),
                        game('Second', 200000),
                    ],
                },
            ],
            defaults,
            'Chapter',
            [],
        );
        if (!plan.ok) throw new Error(JSON.stringify(plan.error));
        expect(plan.skipped.map(({ title }) => title)).toEqual(['Very long']);
        expect(plan.skipped[0].bytes).toBeGreaterThan(420000);
        expect(plan.parts.map((part) => part.count)).toEqual([1, 1]);
        expect(await plan.confirm()).toMatchObject({ ok: true });
        expect(titles(storedOutline(fixture.server))[0]).toEqual(['A', 'B', 'C', 'First']);
        expect(storedOutline(fixture.server, plan.parts[1].ref).sections).toMatchObject([
            { name: 'One', items: [{ title: 'Second' }] },
        ]);
    });

    it('skips a chapter whose milestone text alone exceeds the course limit', async () => {
        const { editor } = await setup().open(memberA);
        const plan = editor.previewImport(
            [
                {
                    name: 'Notes',
                    games: [
                        {
                            ...game('Long instructions', 0),
                            milestone: { description: '', tasks: 'x'.repeat(420000) },
                        },
                        game('Example', 0),
                    ],
                },
            ],
            defaults,
            'Chapter',
            [],
        );
        if (!plan.ok) throw new Error(JSON.stringify(plan.error));
        expect(plan.skipped.map((chapter) => chapter.title)).toEqual(['Long instructions']);
        expect(plan.skipped[0].bytes).toBeGreaterThan(420000);
        expect((await plan.confirm()).ok).toBe(true);
        expect(titles(editor.getState().outline).at(-1)).toEqual(['Example']);
    });

    it('leaves no empty sections or courses when all chapters are skipped', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const before = editor.getState();
        const plan = editor.previewImport(
            [
                { name: 'Empty heading', games: [] },
                { name: 'Too big', games: [game('Huge', 450000)] },
            ],
            defaults,
            'Chapter',
            [],
        );
        if (!plan.ok) throw new Error(JSON.stringify(plan.error));
        expect(plan.canImport).toBe(false);
        expect(plan.parts).toHaveLength(0);
        await plan.confirm();
        expect(editor.getState()).toBe(before);
    });

    it('retries the failed part with the same ID and skips completed parts', async () => {
        const fixture = setup(nearLimit(2000));
        const { editor, writes } = await fixture.open(memberA);
        const plan = editor.previewImport(
            [
                { name: 'First', games: [game('Small', 100)] },
                { name: 'Large', games: [game('Continued', 5000)] },
            ],
            defaults,
            'Chapter',
            [],
        );
        if (!plan.ok) throw new Error(JSON.stringify(plan.error));
        expect(plan.parts.map((part) => part.count)).toEqual([1, 1]);
        fixture.server.schedule({ kind: 'delay', ms: 50 }, 'PUT');
        fixture.server.schedule({ kind: 'drop' }, 'PUT');
        const first = plan.confirm();
        expect(plan.confirm()).toBe(first);
        await vi.advanceTimersByTimeAsync(50);
        expect(await first).toMatchObject({
            ok: false,
            kind: 'save',
            part: 'Openings (2)',
            partIndex: 1,
            uncertain: true,
            save: { status: 'failed' },
        });
        expect(await plan.confirm()).toMatchObject({ ok: true });
        expect(writes).toEqual(['saved', 'unavailable', 'saved']);
        expect(titles(storedOutline(fixture.server)).at(-1)).toEqual(['Small']);
        expect(titles(storedOutline(fixture.server, plan.parts[1].ref))).toEqual([['Continued']]);
    });

    it('keeps the part number in a member course name at the 100-character limit', async () => {
        const course = { ...nearLimit(2000), name: '😀'.repeat(96) + ' (9)' };
        const fixture = setup(course);
        const { editor } = await fixture.open(memberA);
        const plan = editor.previewImport(
            [{ name: 'Overflow', games: [game('Big', 5000)] }],
            defaults,
            'Chapter',
            summaries([course.name, '😀'.repeat(100)]),
        );
        if (!plan.ok) throw new Error(JSON.stringify(plan.error));
        expect(plan.parts[0].name).toBe('😀'.repeat(95) + ' (10)');
        expect(await plan.confirm()).toMatchObject({ ok: true });
        expect(titles(storedOutline(fixture.server, plan.parts[0].ref))).toEqual([['Big']]);
    });

    it('refuses a multipart import before changing the draft if a later part cannot be saved', async () => {
        const fixture = setup();
        const { editor } = await fixture.open(memberA);
        const before = editor.getState();
        const plan = editor.previewImport(
            [
                { name: 'First', games: [game('One', 240000)] },
                { name: 'x'.repeat(101), games: [game('Two', 240000)] },
            ],
            defaults,
            'Chapter',
            [],
        );
        expect(plan).toMatchObject({ ok: false, error: { kind: 'invalid' } });
        expect(editor.getState()).toBe(before);
    });

    it('asks for a fresh preview if the draft changed before confirmation', async () => {
        const { editor } = await setup().open(memberA);
        const plan = editor.previewImport(
            [{ name: 'Source', games: [game('A', 0)] }],
            defaults,
            'Chapter',
            [],
        );
        if (!plan.ok) throw new Error(JSON.stringify(plan.error));
        editor.apply({ type: 'setCourseSettings', settings: { name: 'Renamed' } });
        expect(await plan.confirm()).toEqual({ ok: false, kind: 'stale' });
        expect(editor.getState().outline.sections.some((s) => s.name === 'Source')).toBe(false);
    });
    const overflow = [{ name: 'Overflow', games: [game('Over', 5000)] }];
    const summaries = (names: string[]) =>
        names.map((name, i) => ({
            name,
            audience: 'editors' as const,
            ref: { type: 'MEMBER', id: i === 0 ? MEMBER_REF.id : `memberA.other-${i}` },
        }));

    it.each([
        ['Openings', ['Openings', 'Openings (2)'], 'Openings (3)'],
        ['Openings (2)', ['Openings (2)', 'Openings', 'Openings (3)'], 'Openings (4)'],
        ['Openings (1)', ['Openings (1)', 'Openings'], 'Openings (2)'],
        ['Candidates (2024)', ['Candidates (2024)'], 'Candidates (2024) (2)'],
    ] as const)(
        'continues %s after its highest existing part and omits the untouched course',
        async (name, rows, expected) => {
            const fixture = setup({ ...nearLimit(2000), name });
            for (const [i, existing] of rows.slice(1).entries()) {
                expect(
                    fixture.server.put(memberA, {
                        ...memberCourse(),
                        id: `memberA.existing-${i}`,
                        name: existing,
                    }).status,
                ).toBe(200);
            }
            const { editor } = await fixture.open(memberA);
            const catalogue = await editor.listImportCourses();
            if (catalogue.kind !== 'ok') throw new Error('Could not list member courses');
            const plan = editor.previewImport(overflow, defaults, 'Chapter', catalogue.courses);
            if (!plan.ok) throw new Error(JSON.stringify(plan.error));
            expect(plan.parts.map((p) => p.name)).toEqual([expected]);
            expect(plan.parts[0]).not.toHaveProperty('bytes');
            expect(await plan.confirm()).toMatchObject({ ok: true });
            const saved = await editor.listImportCourses();
            expect(
                saved.kind === 'ok' && saved.courses.map((course) => course.name).sort(),
            ).toEqual([...rows, expected].sort());
        },
    );

    it('requires the catalogue before a split can be confirmed', async () => {
        const { editor } = await setup(nearLimit(2000)).open(memberA);
        expect(editor.previewImport(overflow, defaults, 'Chapter')).toMatchObject({
            ok: false,
            error: { kind: 'catalogueRequired' },
        });
    });

    it('checks the 20-course limit before saving and exempts admins', async () => {
        const fixture = setup(nearLimit(2000));
        const names = Array.from({ length: 19 }, (_, i) =>
            i === 0 ? 'Openings' : `Existing ${i}`,
        );
        const courses = summaries(names);
        const groups = [
            { name: 'Books', games: [game('Part two', 245000), game('Part three', 245000)] },
        ];
        const { editor } = await fixture.open(memberA);
        const writes = fixture.server.writes;
        expect(editor.previewImport(groups, defaults, 'Chapter', courses)).toEqual({
            ok: false,
            error: { kind: 'courseLimit', owned: 19, creating: 2, limit: 20 },
        });
        const adminEditing = await fixture.open(admin);
        expect(
            adminEditing.editor.previewImport(groups, defaults, 'Chapter', courses),
        ).toMatchObject({ ok: true });
        expect(fixture.server.writes).toBe(writes);
    });

    it('counts the new original course against the member limit alongside a continuation', () => {
        const fixture = setup();
        const created = newCourseVia(
            {
                gateway: httpCourseGateway(fixture.server.api(() => memberA)),
                store: fixture.store,
                mint: counterMint('n'),
            },
            { user: memberA },
            { family: 'personal', name: 'New' },
        );
        if (!created.ok) throw new Error(created.error);
        const groups = [{ name: 'Games', games: [game('One', 245000), game('Two', 245000)] }];
        const catalogue = summaries(Array.from({ length: 19 }, (_, i) => `Existing ${i}`));
        expect(created.editor.previewImport(groups, defaults, 'Chapter', catalogue)).toEqual({
            ok: false,
            error: { kind: 'courseLimit', owned: 19, creating: 2, limit: 20 },
        });
    });

    it('identifies the refused part among the courses that actually changed', async () => {
        const fixture = setup(nearLimit(2000));
        const { editor } = await fixture.open(memberA);
        const groups = [
            {
                name: 'Games',
                games: [game('Two', 245000), game('Three', 245000), game('Four', 245000)],
            },
        ];
        const plan = editor.previewImport(groups, defaults, 'Chapter', summaries(['Openings']));
        if (!plan.ok) throw new Error(JSON.stringify(plan.error));
        fixture.server.schedule({ kind: 'delay', ms: 50 }, 'PUT');
        fixture.server.schedule({ kind: 'fail', status: 400 }, 'PUT');
        const confirmed = plan.confirm();
        await vi.advanceTimersByTimeAsync(50);
        expect(await confirmed).toMatchObject({
            ok: false,
            kind: 'save',
            partIndex: 1,
            part: 'Openings (3)',
            uncertain: false,
            save: { status: 'blocked' },
        });
        expect(fixture.server.stored(plan.parts[0].ref.type, plan.parts[0].ref.id)).toBeDefined();
        expect(fixture.server.stored(plan.parts[2].ref.type, plan.parts[2].ref.id)).toBeUndefined();
    });
});
