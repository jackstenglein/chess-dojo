import { Course } from '@/database/course';
import { User } from '@/database/user';
import { isAxiosError } from 'axios';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeCourseServer, FakeCourseServer, GO_STRUCTS } from './fakeCourseServer';
import { allowSubscriberCourses } from './memberCourses';

beforeEach(allowSubscriberCourses);

const REPOSITORY = '../../../../../../../../';

function repositoryFile(path: string): string {
    return readFileSync(fileURLToPath(new URL(REPOSITORY + path, import.meta.url)), 'utf8');
}

interface Want {
    status: number;
    messageIncludes?: string;
    course?: Record<string, unknown>;
    isBlocked?: boolean;
    ids?: string[];
}

interface AccessCases {
    users: Record<string, User>;
    courses: Record<string, Record<string, unknown>>;
    write: {
        row: string;
        caller: string | null;
        body: string;
        patch?: Record<string, unknown>;
        stored: string | null;
        ownedMemberCourses?: number;
        want: Want;
    }[];
    read: { row: string; caller: string | null; stored: string; want: Want }[];
    list: {
        row: string;
        caller: string | null;
        path: string;
        type: string;
        query?: { owner?: string };
        want: Want;
    }[];
    delete: {
        row: string;
        caller: string | null;
        type: string;
        id: string;
        stored: string | null;
        want: Want;
    }[];
}

const CASES = JSON.parse(
    repositoryFile('backend/courseService/testdata/access_cases.json'),
) as AccessCases;

function caller(name: string | null): User | undefined {
    return name === null ? undefined : CASES.users[name];
}

function body(name: string, patch: Record<string, unknown> = {}): Record<string, unknown> {
    return { ...structuredClone(CASES.courses[name]), ...structuredClone(patch) };
}

/** The status and message as coursetest.CheckResponse compares them. */
function checkResponse(status: number, responseBody: unknown, want: Want) {
    expect(status).toBe(want.status);
    if (status !== 200) {
        const error = responseBody as { code: number; message: string };
        expect(error.code).toBe(want.status);
        expect(error.message).not.toBe('');
        expect(error.message).toContain(want.messageIncludes ?? '');
    }
}

/**
 * Match coursetest.CheckCourse by treating a missing field as null when the expected value is
 * null.
 */
function checkCourse(course: unknown, want: Record<string, unknown>) {
    const fields = course as Record<string, unknown>;
    for (const [field, value] of Object.entries(want)) {
        expect(fields[field] ?? null, field).toEqual(value);
    }
}

describe('the access cases shared with the Go handlers (S16)', () => {
    describe.each(CASES.write)('write: $row', (tc) => {
        it('answers as the Go handler does', () => {
            const server = createFakeCourseServer();
            if (tc.stored) server.seed(body(tc.stored));
            const owner = caller(tc.caller)?.username ?? '';
            for (let i = 0; i < (tc.ownedMemberCourses ?? 0); i++) {
                server.seed({ type: 'MEMBER', id: `owned-${i}`, owner, name: 'Owned' });
            }
            const seeded = server.writes;

            const response = server.put(caller(tc.caller), body(tc.body, tc.patch));

            checkResponse(response.status, response.body, tc.want);
            const sent = body(tc.body, tc.patch);
            const stored = server.stored(String(sent.type), String(sent.id));
            if (tc.want.status !== 200) {
                expect(server.writes, 'a refused write stored nothing').toBe(seeded);
                return;
            }
            expect(stored).toBeDefined();
            checkCourse(stored, tc.want.course ?? {});
            checkCourse(response.body, tc.want.course ?? {});
        });
    });

    describe.each(CASES.read)('read: $row', (tc) => {
        it('answers as the Go handler does', () => {
            const server = createFakeCourseServer();
            const stored = body(tc.stored);
            server.seed(stored);

            const response = server.get(caller(tc.caller), String(stored.type), String(stored.id));

            checkResponse(response.status, response.body, tc.want);
            if (tc.want.status !== 200) return;
            const read = response.body as { course: Course; isBlocked: boolean };
            if (tc.want.isBlocked !== undefined) expect(read.isBlocked).toBe(tc.want.isBlocked);
            expect(read.course.chapters?.length ?? 0).toBe(
                (stored.chapters as unknown[] | undefined)?.length ?? 0,
            );
        });
    });

    describe.each(CASES.list)('list: $row', (tc) => {
        it('answers as the Go handler does', () => {
            const server = createFakeCourseServer();
            for (const name of Object.keys(CASES.courses)) server.seed(body(name));

            const response = server.list(caller(tc.caller), {
                type: tc.type,
                owner: tc.query?.owner,
                publicRoute: tc.path.includes('public/'),
            });

            checkResponse(response.status, response.body, tc.want);
            const listed = response.body as { courses: Course[] | null };
            expect((listed.courses ?? []).map((course) => course.id)).toEqual(tc.want.ids);
        });
    });

    describe.each(CASES.delete)('delete: $row', (tc) => {
        it('answers as the Go handler does', () => {
            const server = createFakeCourseServer();
            if (tc.stored) server.seed(body(tc.stored));

            const response = server.delete(caller(tc.caller), tc.type, tc.id);

            checkResponse(response.status, response.body, tc.want);
            const exists = server.stored(tc.type, tc.id) !== undefined;
            if (tc.want.status === 200) expect(exists).toBe(false);
            else expect(exists).toBe(tc.stored !== null);
        });
    });
});

describe('the Go structs', () => {
    /** The JSON tags of each struct in a Go file, in declaration order. */
    function goTags(source: string): Record<string, string[]> {
        const structs: Record<string, string[]> = {};
        for (const match of source.matchAll(/^type (\w+) struct \{\n([\s\S]*?)^\}/gm)) {
            structs[match[1]] = [...match[2].matchAll(/json:"([^"]*)"/g)].map((tag) => tag[1]);
        }
        return structs;
    }

    function fakeTags(name: keyof typeof GO_STRUCTS): string[] {
        const spec: Record<string, { omit?: string }> = GO_STRUCTS[name];
        return Object.entries(spec).map(([field, spec]) =>
            [field, spec.omit].filter(Boolean).join(','),
        );
    }

    const course = goTags(repositoryFile('backend/database/course.go'));
    const requirement = goTags(repositoryFile('backend/database/requirement.go'));

    it.each([
        ['Course', course.Course],
        ['CourseAboutField', course.CourseAboutField],
        ['CourseReference', course.CourseReference],
        ['CoursePurchaseOption', course.CoursePurchaseOption],
        ['CourseSellingPoint', course.CourseSellingPoint],
        ['Chapter', course.Chapter],
        ['CourseModule', course.CourseModule],
        ['Position', requirement.Position],
    ] as const)('the fake knows every JSON tag of %s, in order, with omitempty', (name, tags) => {
        expect(tags.length).toBeGreaterThan(0);
        expect(fakeTags(name)).toEqual(tags);
    });
});

const memberA = CASES.users.memberA;
const memberB = CASES.users.memberB;
const admin = CASES.users.admin;

describe('when member courses are closed', () => {
    it.each([
        ['default create', undefined, memberA, false, { id: '' }, 403],
        ['subscriber save', 'admins', memberA, true, {}, 403],
        ['invalid setting', 'Subscribers', memberA, false, {}, 403],
        ['missing revision target', 'admins', memberA, false, { revision: 'old' }, 403],
        ['admin create', 'admins', admin, false, {}, 200],
        ['admin save', 'admins', admin, true, {}, 200],
    ] as const)('%s', (_name, setting, user, stored, patch, status) => {
        vi.stubEnv('NEXT_PUBLIC_MEMBER_COURSES', setting);
        const server = createFakeCourseServer();
        if (stored) server.seed(body('memberDraftAOldName'));
        const response = server.put(user, body('memberDraftA', patch));
        checkResponse(response.status, response.body, { status, messageIncludes: 'admins' });
        expect(server.writes).toBe(status === 200 ? 1 : 0);
    });

    it('still lets an owner read, list and delete their course', () => {
        vi.stubEnv('NEXT_PUBLIC_MEMBER_COURSES', 'admins');
        const server = createFakeCourseServer();
        server.seed(body('memberDraftA'));
        const id = 'memberA.draft-0001';
        expect(server.get(memberA, 'MEMBER', id)).toMatchObject({
            status: 200,
            body: { course: { id }, isBlocked: false },
        });
        expect(server.list(memberA, { type: 'MEMBER' }).body).toMatchObject({ courses: [{ id }] });
        expect(server.delete(memberA, 'MEMBER', id).status).toBe(200);
        expect(server.stored('MEMBER', id)).toBeUndefined();
    });
});

describe('what the server stores (S14)', () => {
    it.each([
        ['chapter', '', '', 'StudyMilestoneTasks', '%25'.repeat(2000), 200],
        ['section', '😀'.repeat(1000), '', '', '', 200],
        ['off', '', '', 'StudyMilestoneDescription', '%0A'.repeat(2001), 400],
        ['section', '', '😀'.repeat(1001), '', '', 400],
        ['off', 'x'.repeat(2001), '', '', '', 400],
        ['position', '', '', '', '', 400],
    ] as const)(
        'validates a member milestone body (%#)',
        (milestoneMode, milestoneDescription, milestoneTasks, tag, value, status) => {
            const server = createFakeCourseServer();
            const sent = body('memberDraftA', {
                milestoneMode,
                chapters: [
                    {
                        name: 'One',
                        milestoneDescription,
                        milestoneTasks,
                        modules: [{ id: 'a1', pgns: [tag ? `[${tag} "${value}"]\n\n*` : '*'] }],
                    },
                ],
            });
            expect(server.put(memberA, sent).status).toBe(status);
        },
    );
    it('drops unknown fields on the course, a chapter and a module, in the answer and the next read', () => {
        const server = createFakeCourseServer();
        server.seed(body('memberDraftA'));
        const sent = body('memberDraftA', {
            secret: 'course',
            chapters: [
                {
                    name: 'One',
                    secret: 'chapter',
                    modules: [{ id: 'a1', name: 'One', pgns: ['1. e4 *'], secret: 'module' }],
                },
            ],
        });

        const response = server.put(memberA, sent);
        const read = server.get(memberA, 'MEMBER', 'memberA.draft-0001');

        expect(response.status).toBe(200);
        for (const course of [response.body, (read.body as { course: unknown }).course]) {
            const text = JSON.stringify(course);
            expect(text).not.toContain('secret');
            expect(text).toContain('1. e4 *');
        }
    });

    it('drops unknown Dojo fields and preserves defaultMode, kind and itemsKeyed', () => {
        const server = createFakeCourseServer();
        server.seed(body('dojoCourse'));

        const response = server.put(
            admin,
            body('dojoCourse', {
                revision: '',
                defaultMode: 'solve',
                kind: 'tactics',
                itemsKeyed: true,
                editorModel: { items: [] },
                chapters: [
                    {
                        name: 'One',
                        sectionSettings: { locked: true },
                        modules: [{ id: 'm1', pgns: ['1. e4 *'], itemSettings: { mode: 'solve' } }],
                    },
                ],
            }),
        );
        const read = server.get(admin, 'OPENING', 'dojo-opening');

        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({
            defaultMode: 'solve',
            kind: 'tactics',
            itemsKeyed: true,
        });
        for (const course of [response.body, (read.body as { course: unknown }).course]) {
            const text = JSON.stringify(course);
            expect(text).not.toMatch(/editorModel|sectionSettings|itemSettings/);
            expect(text).toContain('1. e4 *');
        }
    });

    it('accepts every Reader mode as an offered mode', () => {
        const server = createFakeCourseServer();
        const modes = ['read', 'solve', 'memorize', 'lesson', 'book'];
        const saved = server.put(admin, body('dojoCourse', { offeredModes: modes }));
        expect(saved.status).toBe(200);
        expect(saved.body).toMatchObject({ offeredModes: modes });
    });

    it.each([
        { modes: ['watch'], author: admin, course: 'dojoCourse' },
        { modes: ['read', 'read'], author: memberA, course: 'memberDraftA' },
    ])('rejects invalid offered modes $modes for $course', ({ modes, author, course }) => {
        const server = createFakeCourseServer();
        const result = server.put(author, body(course, { offeredModes: modes }));
        checkResponse(result.status, result.body, { status: 400, messageIncludes: 'offeredModes' });
        expect(server.writes).toBe(0);
    });

    it('saves Book as a member course default and rejects unknown modes', () => {
        const server = createFakeCourseServer();
        const sent = body('memberDraftA', { defaultMode: 'book' });
        const saved = server.put(memberA, sent);
        expect(saved.status).toBe(200);
        expect(saved.body).toMatchObject({ defaultMode: 'book' });
        expect(server.get(memberA, 'MEMBER', 'memberA.draft-0001').body).toMatchObject({
            course: { defaultMode: 'book' },
        });
        expect(server.put(memberA, body('memberDraftA', { defaultMode: 'watch' })).status).toBe(
            400,
        );
    });

    it('leaves out empty omitempty fields and writes the others as Go does', () => {
        const server = createFakeCourseServer();

        const response = server.put(memberA, body('memberDraftA', { id: 'memberA.fresh-0001' }));

        const stored = response.body as Record<string, unknown>;
        for (const field of ['imageUrl', 'videoUrl', 'hideChapterIndices', 'allowExport', 'kind']) {
            expect(stored, field).not.toHaveProperty(field);
        }
        expect(stored.description).toBe('');
        expect(stored.purchaseOptions).toBeNull();
        expect(stored.includedWithSubscription).toBe(false);
    });

    it('reads an empty list back as null, because dynamodbattribute stores it as NULL', () => {
        const server = createFakeCourseServer();

        const put = server.put(memberA, body('memberDraftA', { chapters: [] }));
        const read = server.get(memberA, 'MEMBER', 'memberA.draft-0001');

        expect(put).toMatchObject({ status: 200, body: { chapters: [] } });
        expect(read).toMatchObject({ status: 200, body: { course: { chapters: null } } });
    });

    it('preserves nested list structure in the PUT and normalizes the stored empty leaves', () => {
        const server = createFakeCourseServer();
        const chapters = [
            { name: 'Empty', modules: [] },
            { name: 'PGNs', modules: [{ id: 'one', pgns: [] }] },
        ];
        expect(server.put(memberA, body('memberDraftA', { chapters }))).toMatchObject({
            status: 200,
            body: { chapters },
        });
        expect(server.get(memberA, 'MEMBER', 'memberA.draft-0001')).toMatchObject({
            status: 200,
            body: {
                course: {
                    chapters: [
                        { name: 'Empty', modules: null },
                        { name: 'PGNs', modules: [{ id: 'one', pgns: null }] },
                    ],
                },
            },
        });
    });

    it('counts an empty list as the NULL value Go stores', () => {
        const sized = (length: number, modules: unknown[] | null) =>
            body('memberDraftA', {
                chapters: [
                    { name: 'One', modules: [{ id: 'a1', pgns: ['x'.repeat(length)] }] },
                    { name: 'Two', modules },
                ],
            });
        const fits = (length: number, modules: unknown[] | null) =>
            createFakeCourseServer().put(memberA, sized(length, modules)).status === 200;
        let low = 400_000;
        let high = 409_600;
        while (high - low > 1) {
            const middle = Math.floor((low + high) / 2);
            if (fits(middle, null)) low = middle;
            else high = middle;
        }

        expect(fits(low, null)).toBe(true);
        expect(fits(low, [])).toBe(true);
    });

    it('computes the revision from the base revision and content (A13)', () => {
        const server = createFakeCourseServer();
        server.seed(body('memberDraftA'));

        const first = server.put(memberA, body('memberDraftA', { name: 'Renamed' }));
        const revision = (first.body as Course).revision;
        const again = server.put(memberA, { ...(first.body as object), revision });
        const next = (again.body as Course).revision;
        const repeated = server.put(memberA, { ...(first.body as object), revision });

        expect(revision).toMatch(/^[0-9a-f]{16}$/);
        expect(again.status).toBe(200);
        expect(next).toMatch(/^[0-9a-f]{16}$/);
        expect(next).not.toBe(revision);
        expect(repeated).toEqual(again);
        expect(server.stored('MEMBER', 'memberA.draft-0001')?.revision).toBe(next);
    });

    it('rejects a delayed duplicate even if the course content matches again (A13)', () => {
        const server = createFakeCourseServer();
        server.seed(body('memberDraftA'));
        const base = server.put(memberA, body('memberDraftA')).body as Course;
        const edit = { ...base, name: 'Edited' };
        const edited = server.put(memberA, edit).body as Course;
        const reverted = server.put(memberA, { ...edited, name: base.name });
        expect(reverted.status).toBe(200);

        const duplicate = server.put(memberA, edit);

        expect(duplicate.status).toBe(409);
        expect(server.stored('MEMBER', 'memberA.draft-0001')?.name).toBe(base.name);
    });

    it('accepts a repeated request after a lost response', () => {
        const server = createFakeCourseServer();
        server.seed(body('memberDraftA'));
        const base = server.put(memberA, body('memberDraftA')).body as Course;
        const edit = { ...base, name: 'Edited once' };

        const first = server.put(memberA, edit);
        const repeat = server.put(memberA, edit);

        expect(first.status).toBe(200);
        expect(repeat.status).toBe(200);
        expect(repeat.body).toEqual(first.body);
    });

    it('answers a stale revision with 409, a code, a message and the stored course', () => {
        const server = createFakeCourseServer();
        server.seed(body('memberDraftA'));
        const base = server.put(memberA, body('memberDraftA')).body as Course;
        const theirs = server.put(memberA, { ...base, name: 'Theirs' }).body as Course;

        const mine = server.put(memberA, { ...base, name: 'Mine' });

        expect(mine.status).toBe(409);
        expect(mine.body).toMatchObject({ code: 409, course: theirs });
        expect((mine.body as { message: string }).message).not.toBe('');
        expect(server.stored('MEMBER', 'memberA.draft-0001')?.name).toBe('Theirs');
    });

    it('answers 413 for a course over 409,600 bytes and stores nothing', () => {
        const server = createFakeCourseServer();
        server.seed(body('memberDraftA'));
        const big = 'x'.repeat(205_000);
        const sent = body('memberDraftA', {
            chapters: [{ name: 'One', modules: [{ id: 'a1', pgns: [big, big] }] }],
        });

        const response = server.put(memberA, sent);

        expect(response.status).toBe(413);
        expect(
            server.stored('MEMBER', 'memberA.draft-0001')?.chapters?.[0].modules[0].pgns,
        ).toEqual(['1. e4 e5 *']);
    });

    it('answers 400 for a body the Go structs cannot decode', () => {
        const server = createFakeCourseServer();

        expect(server.put(memberA, body('memberDraftA', { name: 5 })).status).toBe(400);
        expect(server.put(memberA, body('memberDraftA', { chapters: 'x' })).status).toBe(400);
        expect(server.put(memberA, [1, 2]).status).toBe(400);
        expect(server.writes).toBe(0);
    });

    it('reads a null body as the zero course, as json.Unmarshal does', () => {
        const server = createFakeCourseServer();

        expect(server.put(memberA, null)).toEqual({
            status: 403,
            body: { code: 403, message: 'Invalid request: user is not a coach or admin' },
        });
        expect(server.put(admin, null)).toEqual({
            status: 400,
            body: { code: 400, message: 'Invalid course type: ``' },
        });
        expect(server.put(CASES.users.coachNoStripe, null)).toEqual({
            status: 400,
            body: {
                code: 400,
                message: 'Invalid request: user must complete Stripe onboarding first',
            },
        });
        expect(server.writes).toBe(0);
    });

    it('stores an empty status as a draft, for a member course and a Dojo course', () => {
        const server = createFakeCourseServer();
        server.seed(body('dojoCourse'));

        const member = server.put(memberA, body('memberDraftA', { status: '' }));
        const dojo = server.put(admin, body('dojoCourse', { status: '' }));

        expect((member.body as Course).status).toBe('DRAFT');
        expect((dojo.body as Course).status).toBe('DRAFT');
        expect(server.stored('MEMBER', 'memberA.draft-0001')?.status).toBe('DRAFT');
        expect(server.stored('OPENING', 'dojo-opening')?.status).toBe('DRAFT');
    });

    it('drops an unknown field inside a position, in the answer and the next read', () => {
        const server = createFakeCourseServer();
        server.seed(body('dojoCourse'));
        const position = { title: 'Lucena', fen: '1K6/1P1k4/8/8/8/8/r7/2R5 w - - 0 1' };

        const response = server.put(
            admin,
            body('dojoCourse', {
                chapters: [
                    {
                        name: 'One',
                        modules: [{ id: 'm1', positions: [{ ...position, secret: 'position' }] }],
                    },
                ],
            }),
        );
        const read = server.get(admin, 'OPENING', 'dojo-opening');

        expect(response.status).toBe(200);
        for (const course of [response.body, (read.body as { course: unknown }).course]) {
            const text = JSON.stringify(course);
            expect(text).not.toContain('secret');
            expect(text).toContain('Lucena');
        }
    });
});

describe('member course ids belong to their owner (A12)', () => {
    it("requires the owner's ID prefix even for admins and generates missing IDs", () => {
        const server = createFakeCourseServer();

        const free = server.put(admin, body('memberDraftA', { id: 'any-id-at-all' }));
        const foreign = server.put(
            admin,
            body('memberDraftA', { id: 'memberB.by-admin-0001', owner: 'memberA' }),
        );
        const short = server.put(admin, body('memberDraftA', { id: 'memberA.short' }));
        const owned = server.put(admin, body('memberDraftA', { id: 'memberA.by-admin-0001' }));
        const empty = server.put(admin, body('memberDraftA', { id: '' }));

        expect(free.status).toBe(400);
        expect((free.body as { message: string }).message).toContain('`memberA.`');
        expect(foreign.status).toBe(400);
        expect(short.status).toBe(400);
        expect(owned.status).toBe(200);
        expect(empty.status).toBe(200);
        expect((empty.body as Course).id).toMatch(/^memberA\.[0-9a-f-]{36}$/);
        expect(server.stored('MEMBER', 'any-id-at-all')).toBeUndefined();
        expect(server.writes).toBe(2);
    });

    it('leaves an existing course alone and still refuses a foreign prefix from a member', () => {
        const server = createFakeCourseServer();
        server.seed(body('memberDraftA', { id: 'legacy-free-id' }));

        expect(server.put(admin, body('memberDraftA', { id: 'legacy-free-id' })).status).toBe(200);
        expect(server.put(memberB, body('memberDraftA')).status).toBe(403);
    });
});

describe('lists', () => {
    function seededAll(pageSize?: number) {
        const server = createFakeCourseServer({ pageSize });
        for (const name of Object.keys(CASES.courses)) server.seed(body(name));
        return server;
    }

    it('return only the fields the summary index projects', () => {
        const server = createFakeCourseServer();
        server.seed(
            body('memberDraftA', {
                kind: 'opening',
                coverUrl: '/reader/covers/one',
                about: [{ key: 'introduction', text: 'Club players' }],
                defaultMode: 'solve',
                offeredModes: ['solve'],
                allowExport: true,
                itemsKeyed: true,
                revision: '0123456789abcdef',
            }),
        );

        const listed = server.list(memberA, { type: 'MEMBER' }).body as {
            courses: Record<string, unknown>[];
        };

        expect(listed.courses).toHaveLength(1);
        const row = listed.courses[0];
        expect(row).toMatchObject({ id: 'memberA.draft-0001', name: "A's draft", status: 'DRAFT' });
        expect(row).toMatchObject({ kind: 'opening', coverUrl: '/reader/covers/one' });
        expect(row.chapters).toBeNull();
        for (const field of [
            'about',
            'defaultMode',
            'offeredModes',
            'allowExport',
            'itemsKeyed',
            'revision',
        ]) {
            expect(row, field).not.toHaveProperty(field);
        }
    });

    it('paginate before filtering by owner and omit the cursor on the last page', () => {
        const server = seededAll(1);
        const pages: { courses: Course[]; lastEvaluatedKey?: string }[] = [];
        let startKey: string | undefined;
        do {
            const page = server.list(memberA, { type: 'MEMBER', startKey })
                .body as (typeof pages)[0];
            pages.push(page);
            startKey = page.lastEvaluatedKey;
        } while (startKey && pages.length < 10);

        expect(pages.flatMap((page) => page.courses.map((course) => course.id))).toEqual([
            'memberA.draft-0001',
            'memberA.published-0001',
        ]);
        expect(pages.length).toBeGreaterThan(2);
        expect(pages.some((page) => page.courses.length === 0 && page.lastEvaluatedKey)).toBe(true);
        expect(pages[pages.length - 1]).not.toHaveProperty('lastEvaluatedKey');
    });

    it('return one page when the caller omits the page size', () => {
        const listed = seededAll().list(memberA, { type: 'MEMBER' }).body;

        expect(listed).not.toHaveProperty('lastEvaluatedKey');
        expect((listed as { courses: Course[] }).courses).toHaveLength(2);
    });

    it("return [] for an empty page like Go's UnmarshalListOfMaps", () => {
        const listed = createFakeCourseServer().list(memberA, { type: 'MEMBER' });

        expect(listed).toEqual({ status: 200, body: { courses: [] } });
    });

    it('resumes both the compact and Go-emitted cursors on the same page', () => {
        const server = createFakeCourseServer({ pageSize: 1 });
        for (const id of ['memberA.a', 'memberA.b']) server.seed(body('memberDraftA', { id }));
        const compact = server.list(memberA, { type: 'MEMBER' }).body;
        expect(compact).toMatchObject({
            lastEvaluatedKey: '{"id":{"S":"memberA.a"},"type":{"S":"MEMBER"}}',
        });
        const field = (S: string) => ({
            B: null,
            BOOL: null,
            BS: null,
            L: null,
            M: null,
            N: null,
            NS: null,
            NULL: null,
            S,
            SS: null,
        });
        expect(
            server.list(memberA, {
                type: 'MEMBER',
                startKey: JSON.stringify({ id: field('memberA.a'), type: field('MEMBER') }),
            }),
        ).toMatchObject({ status: 200, body: { courses: [{ id: 'memberA.b' }] } });
    });

    it('return 400 for a start key that cannot decode as a JSON key', () => {
        const server = seededAll(1);
        const first = server.list(memberA, { type: 'MEMBER' }).body as { lastEvaluatedKey: string };

        expect(server.list(memberA, { type: 'MEMBER', startKey: 'invalid cursor' })).toMatchObject({
            status: 400,
            body: { code: 400, message: 'Invalid request: startKey is not valid' },
        });
        expect(server.list(memberA, { type: 'MEMBER', startKey: '{}' }).status).toBe(500);
        expect(first.lastEvaluatedKey).toMatch(
            /^\{"id":\{"S":"[^"]+"\},"type":\{"S":"MEMBER"\}\}$/,
        );
        expect(
            server.list(memberA, { type: 'MEMBER', startKey: first.lastEvaluatedKey }).status,
        ).toBe(200);
    });
});

describe('reads', () => {
    it('restrict draft Dojo courses to admins', () => {
        const server = createFakeCourseServer();
        server.seed(body('dojoCourse', { status: 'DRAFT' }));

        expect(server.get(memberA, 'OPENING', 'dojo-opening').status).toBe(404);
        expect(server.get(admin, 'OPENING', 'dojo-opening').status).toBe(200);
    });

    it('return 400 before lookup when type or ID is missing', () => {
        const server = createFakeCourseServer();

        for (const [type, courseId] of [
            ['MEMBER', ''],
            ['', 'memberA.draft-0001'],
            ['', ''],
        ]) {
            for (const caller of [undefined, memberA])
                expect(server.get(caller, type, courseId)).toMatchObject({
                    status: 400,
                    body: { message: 'Invalid request: type and id are required' },
                });
        }
    });
});

describe('the owner rule (S15)', () => {
    it("refuses a member's write to a course under their name that someone else owns", () => {
        const server = createFakeCourseServer();
        // Legacy course IDs can start with someone else's username. Always verify ownership
        // separately.
        const planted = body('memberDraftA', { id: 'memberB.planted-0001' });
        server.seed(planted);

        const write = server.put(memberB, { ...planted, name: 'Taken over' });

        expect(write).toEqual({
            status: 403,
            body: { code: 403, message: 'Invalid request: this course belongs to someone else' },
        });
        expect(server.stored('MEMBER', 'memberB.planted-0001')?.owner).toBe('memberA');
        expect(server.stored('MEMBER', 'memberB.planted-0001')?.name).toBe("A's draft");
    });

    it("keeps member B out of member A's course until A shares it", () => {
        const server = createFakeCourseServer();
        server.seed(body('memberDraftA'));
        for (const name of ['dojoCourse', 'coachCourse']) server.seed(body(name));

        const takeover = server.put(memberB, body('memberDraftA', { name: 'Taken over' }));
        expect(takeover.status).toBe(403);
        expect(server.stored('MEMBER', 'memberA.draft-0001')?.name).toBe("A's draft");

        expect(server.get(memberB, 'MEMBER', 'memberA.draft-0001').status).toBe(404);
        const shared = server.put(memberA, body('memberDraftA', { status: 'PUBLISHED' }));
        expect(shared.status).toBe(200);
        expect(server.get(memberB, 'MEMBER', 'memberA.draft-0001').status).toBe(200);

        const mine = server.list(memberB, { type: 'MEMBER' }).body as { courses: Course[] | null };
        expect(mine.courses ?? []).toEqual([]);
        for (const request of [{ type: '' }, { type: '', publicRoute: true }]) {
            const listed = server.list(admin, request).body as { courses: Course[] };
            expect(listed.courses.map((course) => course.type)).not.toContain('MEMBER');
        }
    });
});

describe('the transport', () => {
    let server: FakeCourseServer;

    beforeEach(() => {
        vi.useFakeTimers();
        server = createFakeCourseServer();
        server.seed(body('memberDraftA'));
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('answers through the course API the gateway calls, with axios errors', async () => {
        const api = server.api(() => memberB);

        await expect(api.getCourse('MEMBER', 'memberA.draft-0001')).rejects.toSatisfy(
            (error) => isAxiosError(error) && error.response?.status === 404,
        );
        const own = server.api(() => memberA);
        const read = await own.getCourse('MEMBER', 'memberA.draft-0001');
        expect(read.data.course.name).toBe("A's draft");
        expect((await own.listMemberCoursePage()).data.courses).toHaveLength(1);
        expect(server.requests.map((request) => request.method)).toEqual(['GET', 'GET', 'LIST']);
    });

    it('stores a write even when the response is lost', async () => {
        const api = server.api(() => memberA);
        server.schedule({ kind: 'drop' });

        const save = api.setCourse({
            ...(body('memberDraftA') as unknown as Course),
            name: 'Kept',
        });

        await expect(save).rejects.toSatisfy((error) => isAxiosError(error) && !error.response);
        expect(server.stored('MEMBER', 'memberA.draft-0001')?.name).toBe('Kept');
    });

    it('stores nothing for a failed request, and answers with the status it was given', async () => {
        const api = server.api(() => memberA);
        server.schedule({ kind: 'fail' });
        server.schedule({ kind: 'fail', status: 500 });
        const sent = { ...(body('memberDraftA') as unknown as Course), name: 'Lost' };

        await expect(api.setCourse(sent)).rejects.toSatisfy(
            (error) => isAxiosError(error) && !error.response,
        );
        await expect(api.setCourse(sent)).rejects.toSatisfy(
            (error) => isAxiosError(error) && error.response?.status === 500,
        );
        expect(server.stored('MEMBER', 'memberA.draft-0001')?.name).toBe("A's draft");
        expect(server.writes).toBe(0);
    });

    it('delays the response and counts requests in flight', async () => {
        const api = server.api(() => memberA);
        server.schedule({ kind: 'delay', ms: 1000 });
        let answered = false;

        const read = api.getCourse('MEMBER', 'memberA.draft-0001').then(() => (answered = true));
        await vi.advanceTimersByTimeAsync(999);
        expect(answered).toBe(false);
        expect(server.inFlight).toBe(1);
        await vi.advanceTimersByTimeAsync(1);
        await read;

        expect(answered).toBe(true);
        expect(server.inFlight).toBe(0);
        expect(server.maxInFlight).toBe(1);
    });
});

describe('course guide at the save boundary', () => {
    it.each([
        ['memberDraftA', 'memberA', 'MEMBER'],
        ['dojoCourse', 'admin', 'STUDY'],
    ])(
        'preserves omitted answers and clears an explicit empty guide for %s',
        (seed, actor, type) => {
            const server = createFakeCourseServer();
            const initial = body(seed, {
                type,
                about: [{ key: 'introduction' }, { key: 'steps', steps: ['Choose a move.'] }],
            });
            server.seed(initial);
            const request = { ...initial, about: undefined, name: 'Renamed' };
            const save = server.put(caller(actor), request);
            expect(save.status).toBe(200);
            const course = save.body as Course;
            expect(course.about).toContainEqual({ key: 'steps', steps: ['Choose a move.'] });
            expect(server.put(caller(actor), { ...course, about: [] }).status).toBe(200);
            expect(server.stored(type, course.id)?.about).toBeUndefined();
        },
    );
    it('rejects a foreign admin clearing a personal guide', () => {
        const server = createFakeCourseServer();
        const course = body('memberDraftA', { about: [{ key: 'introduction', hidden: true }] });
        server.seed(course);
        expect(server.put(caller('admin'), { ...course, about: [] }).status).toBe(403);
    });
});
