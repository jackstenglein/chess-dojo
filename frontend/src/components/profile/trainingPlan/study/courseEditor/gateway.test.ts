import { Course, CourseModuleType, CourseStatus, CourseType } from '@/database/course';
import { SubscriptionStatus, User } from '@/database/user';
import { AxiosError, AxiosHeaders } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CourseApi, httpCourseGateway } from './gateway';
import { createFakeCourseServer } from './testing/fakeCourseServer';
import { allowSubscriberCourses } from './testing/memberCourses';

beforeEach(allowSubscriberCourses);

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
const memberB = user('memberB');
const admin = user('admin', { isAdmin: true });

function memberCourse(fields: Partial<Course> = {}): Course {
    return {
        type: CourseType.Member,
        id: 'memberA.draft-0001',
        owner: 'memberA',
        ownerDisplayName: 'memberA',
        stripeId: '',
        name: "A's draft",
        description: '',
        color: 'None',
        cohorts: [],
        cohortRange: '',
        includedWithSubscription: false,
        availableForFreeUsers: false,
        status: CourseStatus.Draft,
        chapters: [{ name: 'One', modules: [] }],
        ...fields,
    };
}

function fixture(caller: User = memberA) {
    const server = createFakeCourseServer();
    server.seed(memberCourse());
    return { server, gateway: httpCourseGateway(server.api(() => caller)) };
}

function axiosError(status?: number, data?: unknown): AxiosError {
    const config = { headers: new AxiosHeaders() };
    const response =
        status === undefined ? undefined : { status, statusText: '', data, headers: {}, config };
    return new AxiosError('failed', 'ERR', config, {}, response);
}

/** An API whose every call rejects with `error`. */
function failing(error: unknown): CourseApi {
    const reject = () => Promise.reject(error);
    return {
        getCourse: vi.fn(reject),
        setCourse: vi.fn(reject),
        listCourses: vi.fn(reject),
        deleteCourse: vi.fn(reject),
        listMemberCoursePage: vi.fn(reject),
    };
}

const REF = { type: 'MEMBER', id: 'memberA.draft-0001' };

describe('read', () => {
    it('reads a course the caller may open', async () => {
        const { gateway } = fixture();

        const read = await gateway.read(REF);

        expect(read.kind).toBe('ok');
        expect(read.kind === 'ok' && read.course.name).toBe("A's draft");
    });

    it('reads a hidden member course as missing', async () => {
        const { gateway } = fixture(memberB);

        expect(await gateway.read(REF)).toEqual({ kind: 'notFound' });
    });

    it('reads a course without access to its content as blocked', async () => {
        const server = createFakeCourseServer();
        server.seed({ ...memberCourse(), type: 'OPENING', id: 'paid', status: 'PUBLISHED' });
        const gateway = httpCourseGateway(
            server.api(() =>
                user('free', { subscriptionStatus: SubscriptionStatus.NotSubscribed }),
            ),
        );

        const read = await gateway.read({ type: 'OPENING', id: 'paid' });

        expect(read.kind).toBe('blocked');
    });

    it('reports unavailable on server errors and lost responses', async () => {
        for (const error of [axiosError(500, {}), axiosError()]) {
            const read = await httpCourseGateway(failing(error)).read(REF);
            expect(read).toEqual({ kind: 'unavailable', error });
        }
    });
});

describe('write', () => {
    it('returns the saved course with its revision', async () => {
        const { gateway } = fixture();

        const write = await gateway.write(memberCourse({ name: 'Renamed' }));

        expect(write.kind).toBe('saved');
        if (write.kind !== 'saved') return;
        expect(write.course.name).toBe('Renamed');
        expect(write.course.revision).toMatch(/^[0-9a-f]{16}$/);
    });

    it('reads the stored course from the 409 response body', async () => {
        const { gateway, server } = fixture();
        const base = await gateway.write(memberCourse());
        if (base.kind !== 'saved') throw new Error(base.kind);
        const theirs = await gateway.write({ ...base.course, name: 'Theirs' });
        if (theirs.kind !== 'saved') throw new Error(theirs.kind);

        const mine = await gateway.write({ ...base.course, name: 'Mine' });

        const stored = server.stored(base.course.type, base.course.id);
        expect(mine).toEqual({ kind: 'conflict', current: stored });
        expect(stored).toMatchObject({ name: 'Theirs', revision: theirs.course.revision });
    });

    it('maps 400, 403, 404 and 413 to what the session shows', async () => {
        const { gateway, server } = fixture();
        expect(await gateway.write(memberCourse({ name: '' }))).toEqual({
            kind: 'invalid',
            message: 'Invalid request: name must have 1 to 100 characters',
        });
        expect(await httpCourseGateway(server.api(() => memberB)).write(memberCourse())).toEqual({
            kind: 'forbidden',
        });
        expect(
            await gateway.write(
                memberCourse({ id: 'memberA.deleted-1', revision: '0123456789abcdef' }),
            ),
        ).toEqual({ kind: 'notFound' });
        const big = 'x'.repeat(205_000);
        const huge = memberCourse({
            chapters: [{ name: 'One', modules: [{ ...memberModule(), pgns: [big, big] }] }],
        });
        expect(await gateway.write(huge)).toEqual({ kind: 'tooLarge' });
    });

    it('reports unavailable for missing responses and 5xx errors', async () => {
        const errors = [
            axiosError(500, { code: 500, message: 'Temporary server error' }),
            axiosError(502, 'Bad gateway'),
            axiosError(504, 'Timeout'),
            axiosError(),
        ];
        for (const error of errors) {
            expect(await httpCourseGateway(failing(error)).write(memberCourse())).toEqual({
                kind: 'unavailable',
                error,
            });
        }
    });

    it('preserves the message from an unrecognized 4xx response', async () => {
        const error = axiosError(429, { code: 429, message: 'Too many requests' });

        expect(await httpCourseGateway(failing(error)).write(memberCourse())).toEqual({
            kind: 'invalid',
            message: 'Too many requests',
        });
    });

    it('never throws past the gateway, not even for an error without a response', async () => {
        const error = new TypeError('boom');

        await expect(httpCourseGateway(failing(error)).write(memberCourse())).resolves.toEqual({
            kind: 'unavailable',
            error,
        });
    });

    it('fetches the stored course for a conflict when the 409 omits it (F7)', async () => {
        const { server } = fixture();
        const theirs = server.put(memberA, memberCourse({ name: 'Theirs' })).body as Course;
        const api = server.api(() => memberA);
        const stripped: CourseApi = {
            ...api,
            setCourse: (course) =>
                api.setCourse(course).catch((error: AxiosError<{ course?: unknown }>) => {
                    delete error.response?.data?.course;
                    throw error;
                }),
        };

        const mine = await httpCourseGateway(stripped).write(
            memberCourse({ name: 'Mine', revision: 'ffffffffffffffff' }),
        );

        expect(mine).toEqual({
            kind: 'conflict',
            current: server.stored(theirs.type, theirs.id),
        });
        expect(server.stored(theirs.type, theirs.id)?.revision).toBe(theirs.revision);
        expect(server.requests.map((request) => request.method)).toEqual(['PUT', 'GET']);
    });

    it('reports a failed follow-up read after a 409 without a course', async () => {
        const conflict = axiosError(409, { code: 409, message: 'changed' });
        const lost = axiosError();
        const cases: [unknown, unknown][] = [
            [axiosError(404, {}), { kind: 'notFound' }],
            [lost, { kind: 'unavailable', error: lost }],
        ];
        for (const [readError, expected] of cases) {
            const api = failing(conflict);
            api.getCourse = vi.fn(() => Promise.reject(readError));
            expect(await httpCourseGateway(api).write(memberCourse())).toEqual(expected);
        }
    });
});

describe('listMember', () => {
    it("lists the caller's own courses as summaries", async () => {
        const { gateway, server } = fixture();
        server.seed(
            memberCourse({
                id: 'memberA.shared-0001',
                name: 'Shared',
                status: CourseStatus.Published,
            }),
        );
        server.seed(memberCourse({ id: 'memberB.other-0001', owner: 'memberB' }));

        const list = await gateway.listMember();

        expect(list).toEqual({
            kind: 'ok',
            courses: [
                {
                    ref: { type: 'MEMBER', id: 'memberA.draft-0001' },
                    name: "A's draft",
                    audience: 'editors',
                },
                {
                    ref: { type: 'MEMBER', id: 'memberA.shared-0001' },
                    name: 'Shared',
                    audience: 'members',
                },
            ],
        });
    });

    it("lists another member's courses for an admin who names them", async () => {
        const { server } = fixture();
        const gateway = httpCourseGateway(server.api(() => admin));

        const list = await gateway.listMember('memberA');

        expect(list.kind === 'ok' && list.courses.map((row) => row.ref.id)).toEqual([
            'memberA.draft-0001',
        ]);
    });

    it('follows pagination through empty pages (F9)', async () => {
        const server = createFakeCourseServer({ pageSize: 1 });
        server.seed(memberCourse({ id: 'memberB.other-0001', owner: 'memberB' }));
        server.seed(memberCourse());
        server.seed(memberCourse({ id: 'memberA.later-0001', name: 'Later' }));
        server.seed(memberCourse({ id: 'memberC.last-0001', owner: 'memberC' }));

        const list = await httpCourseGateway(server.api(() => memberA)).listMember();

        expect(list.kind === 'ok' && list.courses.map((row) => row.ref.id)).toEqual([
            'memberA.draft-0001',
            'memberA.later-0001',
        ]);
        expect(server.requests.filter((request) => request.method === 'LIST')).toHaveLength(4);
    });

    it('turns a failed list into unavailable', async () => {
        const error = axiosError();

        expect(await httpCourseGateway(failing(error)).listMember()).toEqual({
            kind: 'unavailable',
            error,
        });
    });
});

describe('listImportCourses', () => {
    it('includes every part owned by the source member when an admin imports for them', async () => {
        const server = createFakeCourseServer({ pageSize: 1 });
        server.seed(memberCourse({ id: 'a', owner: 'another', name: 'Separate course' }));
        server.seed(memberCourse({ id: 'b', name: 'Openings' }));
        server.seed(memberCourse({ id: 'c', name: 'Openings (2)' }));
        const gateway = httpCourseGateway(server.api(() => admin));

        const list = await gateway.listImportCourses(CourseType.Member, memberA.username);

        expect(list.kind === 'ok' && list.courses.map((course) => course.name)).toEqual([
            'Openings',
            'Openings (2)',
        ]);
    });

    it('includes drafts from every page of the Dojo catalogue for the source owner', async () => {
        const server = createFakeCourseServer({ pageSize: 1 });
        server.seed(memberCourse({ type: CourseType.Study, id: 'a', name: 'Openings' }));
        server.seed(memberCourse({ type: CourseType.Study, id: 'b', owner: 'another' }));
        server.seed(memberCourse({ type: CourseType.Study, id: 'c', name: 'Openings (2)' }));
        server.seed(memberCourse({ type: CourseType.Opening, id: 'd', name: 'Different type' }));
        const gateway = httpCourseGateway(server.api(() => admin));

        const list = await gateway.listImportCourses(CourseType.Study, memberA.username);

        expect(list.kind === 'ok' && list.courses.map((course) => course.name)).toEqual([
            'Openings',
            'Openings (2)',
        ]);
    });

    it.each([CourseType.Member, CourseType.Study])('reports a failed %s list', async (type) => {
        const error = axiosError(500);
        const gateway = httpCourseGateway(failing(error));

        expect(await gateway.listImportCourses(type, memberA.username)).toEqual({
            kind: 'unavailable',
            error,
        });
    });
});

describe('remove', () => {
    it("deletes the caller's course and reports it missing on a second delete", async () => {
        const { gateway, server } = fixture();

        expect(await gateway.remove(REF)).toEqual({ kind: 'deleted' });
        expect(server.stored('MEMBER', REF.id)).toBeUndefined();
        expect(await gateway.remove(REF)).toEqual({ kind: 'notFound' });
    });

    it("reports another member's course as missing and a Dojo course as invalid", async () => {
        const { server } = fixture();
        const gateway = httpCourseGateway(server.api(() => memberB));

        expect(await gateway.remove(REF)).toEqual({ kind: 'notFound' });
        expect(await gateway.remove({ type: 'STUDY', id: 'x' })).toEqual({
            kind: 'invalid',
            message: 'Invalid request: only member courses can be deleted',
        });
        expect(server.stored('MEMBER', REF.id)).toBeDefined();
    });
});

function memberModule() {
    return {
        id: 'a1',
        name: 'One',
        type: CourseModuleType.PgnViewer,
        description: '',
        postscript: '',
        coach: '',
        boardOrientation: 'white' as const,
    };
}
