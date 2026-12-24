import { AxiosError, AxiosHeaders } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CourseType } from '../database/course';
import {
    deleteCourse,
    listMemberCoursePage,
    readCourseRequestError,
    setCourseCover,
} from './courseApi';

type Get = (url: string, config?: { params?: unknown }) => Promise<unknown>;

const { get, del, put } = vi.hoisted(() => ({
    get: vi.fn<Get>(),
    put: vi.fn(),
    del: vi.fn<(url: string) => Promise<unknown>>(),
}));

vi.mock('./axiosService', () => ({ axiosService: { get, put, delete: del } }));

function axiosError(status: number | undefined, data?: unknown): AxiosError {
    const config = { headers: new AxiosHeaders() };
    return new AxiosError(
        'failed',
        status ? 'ERR_BAD_REQUEST' : 'ERR_NETWORK',
        config,
        {},
        status === undefined ? undefined : { status, statusText: '', data, headers: {}, config },
    );
}

beforeEach(() => {
    get.mockReset();
    del.mockReset();
    put.mockReset();
});

describe('listMemberCoursePage', () => {
    it("reads one page of the caller's member courses", async () => {
        get.mockResolvedValueOnce({ data: { courses: [{ id: 'a' }], lastEvaluatedKey: 'k1' } });

        const page = await listMemberCoursePage();

        expect(page.data).toEqual({ courses: [{ id: 'a' }], lastEvaluatedKey: 'k1' });
        expect(get.mock.calls[0][0]).toBe('/courses/MEMBER');
        expect(get.mock.calls[0][1]?.params).toEqual({});
    });

    it('sends the owner and pagination key for an admin', async () => {
        get.mockResolvedValueOnce({ data: { courses: null } });

        await listMemberCoursePage('memberA', 'k1');

        expect(get.mock.calls[0][1]?.params).toEqual({ owner: 'memberA', startKey: 'k1' });
    });
});

describe('deleteCourse', () => {
    it('deletes a course by type and ID', async () => {
        del.mockResolvedValueOnce({ data: {} });

        await deleteCourse(CourseType.Member, 'memberA.draft-0001');

        expect(del.mock.calls[0][0]).toBe('/courses/MEMBER/memberA.draft-0001');
    });

    it('encodes the course ID as one path segment', async () => {
        del.mockResolvedValueOnce({ data: {} });

        await deleteCourse(CourseType.Member, 'a/b c');

        expect(del.mock.calls[0][0]).toBe('/courses/MEMBER/a%2Fb%20c');
    });
});

describe('readCourseRequestError', () => {
    it('reads the status, message and stored course from a 409 response', () => {
        const course = { type: CourseType.Member, id: 'x', name: 'Stored' };
        const error = axiosError(409, { code: 409, message: 'changed', course });

        expect(readCourseRequestError(error)).toEqual({ status: 409, message: 'changed', course });
    });

    it('reads a status without a body', () => {
        expect(readCourseRequestError(axiosError(502, '<html>Bad gateway</html>'))).toEqual({
            status: 502,
            message: '',
        });
    });

    it('ignores a course field that is not an object', () => {
        expect(readCourseRequestError(axiosError(409, { message: 'm', course: 'nope' }))).toEqual({
            status: 409,
            message: 'm',
        });
    });

    it('returns undefined when no response arrives', () => {
        expect(readCourseRequestError(axiosError(undefined))).toBeUndefined();
        expect(readCourseRequestError(new Error('boom'))).toBeUndefined();
    });
});

describe('setCourseCover', () => {
    it.each([
        ['rev-2', 'aGVsbG8=', { revision: 'rev-2', imageData: 'aGVsbG8=' }],
        [undefined, null, { revision: '', imageData: '' }],
    ] as const)(
        'sends an authenticated cover update with its expected revision',
        async (revision, data, body) => {
            const saved = { data: { revision: 'rev-3' } };
            put.mockResolvedValueOnce(saved);
            expect(await setCourseCover('token', 'STUDY', 'a/b', revision, data)).toBe(saved);
            expect(put).toHaveBeenCalledWith('/courses/STUDY/a%2Fb/cover', body, {
                headers: { Authorization: 'Bearer token' },
                functionName: 'setCourseCover',
                omitPayloadFromLogs: true,
            });
        },
    );
});
