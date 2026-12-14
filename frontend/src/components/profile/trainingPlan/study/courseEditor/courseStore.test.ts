import { GetCourseResponse } from '@/api/courseApi';
import { Course, CourseStatus, CourseType } from '@/database/course';
import { SubscriptionStatus, User } from '@/database/user';
import { logger } from '@/logging/logger';
import { AxiosError, AxiosHeaders, AxiosResponse } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CourseChannel, CourseNotice, createCourseStore, Visibility } from './courseStore';
import { deleteCourseVia } from './editor';
import { httpCourseGateway } from './gateway';
import { createFakeCourseServer } from './testing/fakeCourseServer';
import { allowSubscriberCourses } from './testing/memberCourses';

beforeEach(allowSubscriberCourses);

const memberA = {
    username: 'memberA',
    displayName: 'Member A',
    isAdmin: false,
    subscriptionStatus: SubscriptionStatus.Subscribed,
} as User;

const REF = { type: 'MEMBER', id: 'memberA.draft-0001' };

function course(name: string): Course {
    return {
        type: CourseType.Member,
        id: REF.id,
        owner: 'memberA',
        ownerDisplayName: 'Member A',
        stripeId: '',
        name,
        description: '',
        color: 'None',
        cohorts: [],
        cohortRange: '',
        includedWithSubscription: false,
        availableForFreeUsers: false,
        status: CourseStatus.Draft,
        chapters: [],
    };
}

/** Each test store broadcasts to every other store. */
function channelHub() {
    const listeners = new Set<{ from: object; listener: (notice: CourseNotice) => void }>();
    const posted: CourseNotice[] = [];
    return {
        posted,
        channel(): CourseChannel {
            const self = {};
            return {
                post(notice) {
                    posted.push(notice);
                    for (const entry of listeners) if (entry.from !== self) entry.listener(notice);
                },
                listen(listener) {
                    const entry = { from: self, listener };
                    listeners.add(entry);
                    return () => listeners.delete(entry);
                },
            };
        },
    };
}

function visibilityHub(): Visibility & { show(): void } {
    const callbacks = new Set<() => void>();
    return {
        onVisible(callback) {
            callbacks.add(callback);
            return () => callbacks.delete(callback);
        },
        show() {
            for (const callback of callbacks) callback();
        },
    };
}

function fixture() {
    const server = createFakeCourseServer();
    server.put(memberA, course('First'));
    const api = server.api(() => memberA);
    /** Simulate a save from another device. */
    const saveElsewhere = (name: string) => {
        return server.put(memberA, { ...server.stored(REF.type, REF.id), name }).body as Course;
    };
    return { server, api, saveElsewhere };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('load', () => {
    it('fetches a course once and serves later loads from the cache', async () => {
        const { server, api } = fixture();
        const store = createCourseStore({ channel: null, visibility: null });

        const first = await store.load(api, REF);
        const second = await store.load(api, REF);

        expect(first.course.name).toBe('First');
        expect(second).toEqual({ course: first.course, isBlocked: false });
        expect(server.requests).toHaveLength(1);
    });

    it('does not keep a course the caller may not open in full', async () => {
        const server = createFakeCourseServer();
        server.seed({ ...course('Paid'), type: 'OPENING', id: 'paid', status: 'PUBLISHED' });
        const api = server.api(() => ({
            ...memberA,
            subscriptionStatus: SubscriptionStatus.NotSubscribed,
        }));
        const store = createCourseStore({ channel: null, visibility: null });

        expect((await store.load(api, { type: 'OPENING', id: 'paid' })).isBlocked).toBe(true);
        await store.load(api, { type: 'OPENING', id: 'paid' });

        expect(server.requests).toHaveLength(2);
    });
});

describe('put', () => {
    it('replaces the course, tells its subscribers and no others, and posts a notice', async () => {
        const { api, saveElsewhere } = fixture();
        const hub = channelHub();
        const store = createCourseStore({ channel: hub.channel(), visibility: null });
        await store.load(api, REF);
        const mine = vi.fn();
        const other = vi.fn();
        store.subscribe(REF, mine);
        store.subscribe({ type: 'MEMBER', id: 'memberA.other-0001' }, other);

        const saved = saveElsewhere('Saved');
        store.put(saved, store.mark());

        expect(mine).toHaveBeenCalledTimes(1);
        expect(other).not.toHaveBeenCalled();
        expect((await store.load(api, REF)).course.name).toBe('Saved');
        expect(hub.posted).toEqual([{ type: REF.type, id: REF.id, revision: saved.revision }]);
    });

    it('stops notifying a listener after it unsubscribes', () => {
        const { saveElsewhere } = fixture();
        const store = createCourseStore({ channel: null, visibility: null });
        const listener = vi.fn();
        const unsubscribe = store.subscribe(REF, listener);
        unsubscribe();

        store.put(saveElsewhere('Saved'), store.mark());

        expect(listener).not.toHaveBeenCalled();
    });
});

describe('other tabs', () => {
    it('refreshes a course saved in another tab only if this tab has a copy', async () => {
        const { server, api, saveElsewhere } = fixture();
        const hub = channelHub();
        const editing = createCourseStore({ channel: hub.channel(), visibility: null });
        const reading = createCourseStore({ channel: hub.channel(), visibility: null });
        const unrelated = createCourseStore({ channel: hub.channel(), visibility: null });
        await reading.load(api, REF);
        const listener = vi.fn();
        reading.subscribe(REF, listener);
        unrelated.subscribe(REF, vi.fn());
        const before = server.requests.length;

        editing.put(saveElsewhere('Saved'), editing.mark());
        await flush();

        expect(listener).toHaveBeenCalledTimes(1);
        expect((await reading.load(api, REF)).course.name).toBe('Saved');
        expect(server.requests.length - before).toBe(1);
    });

    it('ignores a notice for the version it already holds', async () => {
        const { server, api } = fixture();
        const hub = channelHub();
        const reading = createCourseStore({ channel: hub.channel(), visibility: null });
        const held = (await reading.load(api, REF)).course;
        const before = server.requests.length;

        hub.channel().post({ type: REF.type, id: REF.id, revision: held.revision });
        await flush();

        expect(server.requests.length).toBe(before);
    });
});

describe('refresh', () => {
    it('notifies listeners only when a refresh finds a new version', async () => {
        const { api, saveElsewhere } = fixture();
        const store = createCourseStore({ channel: null, visibility: null });
        await store.load(api, REF);
        const listener = vi.fn();
        store.subscribe(REF, listener);

        await store.refresh(api, REF);
        expect(listener).not.toHaveBeenCalled();

        saveElsewhere('Saved');
        await store.refresh(api, REF);
        expect(listener).toHaveBeenCalledTimes(1);
        expect((await store.load(api, REF)).course.name).toBe('Saved');
    });

    it('lets an overview observe saved edits without refreshing an ordinary prefetched course', async () => {
        const { api, server } = fixture();
        let time = 0;
        const visibility = visibilityHub();
        const store = createCourseStore({ channel: null, visibility, now: () => time });
        const { course } = await store.load(api, REF);
        const listener = vi.fn();
        store.subscribe(REF, listener, { refreshOnVisible: false });
        time = 5 * 60_000;
        visibility.show();
        await flush();
        expect(server.requests).toHaveLength(1);

        store.put({ ...course, name: 'Edited', revision: 'new' }, store.mark());
        expect(listener).toHaveBeenCalledOnce();
    });

    it('refreshes a watched course when the tab becomes visible and its copy is five minutes old', async () => {
        const { server, api, saveElsewhere } = fixture();
        let time = 0;
        const visibility = visibilityHub();
        const store = createCourseStore({ channel: null, visibility, now: () => time });
        await store.load(api, REF);
        const listener = vi.fn();
        store.subscribe(REF, listener);
        saveElsewhere('Saved');

        time = 5 * 60_000 - 1;
        visibility.show();
        await flush();
        expect(server.requests).toHaveLength(1);

        time = 5 * 60_000;
        visibility.show();
        await flush();
        expect(server.requests).toHaveLength(2);
        expect(listener).toHaveBeenCalledTimes(1);

        visibility.show();
        await flush();
        expect(server.requests).toHaveLength(2);
    });

    it('does not refresh a course nobody watches', async () => {
        const { server, api } = fixture();
        let time = 0;
        const visibility = visibilityHub();
        const store = createCourseStore({ channel: null, visibility, now: () => time });
        await store.load(api, REF);

        time = 60 * 60_000;
        visibility.show();
        await flush();

        expect(server.requests).toHaveLength(1);
    });

    it('keeps the held course when a refresh fails', async () => {
        const { server, api } = fixture();
        let time = 0;
        const visibility = visibilityHub();
        const store = createCourseStore({ channel: null, visibility, now: () => time });
        await store.load(api, REF);
        store.subscribe(REF, vi.fn());
        server.schedule({ kind: 'fail' });

        time = 10 * 60_000;
        visibility.show();
        await flush();

        expect((await store.load(api, REF)).course.name).toBe('First');
    });
});

/** Resolve pending getCourse requests in any order. */
function heldAnswers() {
    const pending: ((course: Course) => void)[] = [];
    const api = {
        getCourse: vi.fn(
            () =>
                new Promise<AxiosResponse<GetCourseResponse>>((resolve) =>
                    pending.push((answer) => resolve(response(answer))),
                ),
        ),
    };
    return { api, answer: (index: number, answer: Course) => pending[index](answer) };
}

function response(answer: Course): AxiosResponse<GetCourseResponse> {
    return {
        data: { course: answer, isBlocked: false },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: { headers: new AxiosHeaders() },
    };
}

const version = (name: string, revision: string): Course => ({ ...course(name), revision });

describe('out-of-order responses (F6)', () => {
    it('ignores a refresh response after a newer save', async () => {
        const { api, answer } = heldAnswers();
        const store = createCourseStore({ channel: null, visibility: null });
        const refreshing = store.refresh(api, REF);

        store.put(version('Saved by the editor', 'r2'), store.mark());
        answer(0, version('Read before the save', 'r1'));
        await refreshing;

        expect((await store.load(api, REF)).course.revision).toBe('r2');
    });

    it('keeps the later refresh when responses arrive out of order', async () => {
        const { api, answer } = heldAnswers();
        const store = createCourseStore({ channel: null, visibility: null });
        const first = store.refresh(api, REF);
        const second = store.refresh(api, REF);

        answer(1, version('Newer', 'r2'));
        await second;
        answer(0, version('Older', 'r1'));
        await first;

        expect((await store.load(api, REF)).course.name).toBe('Newer');
    });

    it('ignores a put from a request older than the cached version', async () => {
        const { api, saveElsewhere } = fixture();
        const store = createCourseStore({ channel: null, visibility: null });
        const sentAt = store.mark();
        const older = (await api.getCourse(REF.type, REF.id)).data.course;
        saveElsewhere('Newer');
        await store.refresh(api, REF);
        const listener = vi.fn();
        store.subscribe(REF, listener);

        store.put(older, sentAt);

        expect((await store.load(api, REF)).course.name).toBe('Newer');
        expect(listener).not.toHaveBeenCalled();
    });
});

describe('listeners (F6)', () => {
    it('notifies every listener even if one throws', () => {
        const store = createCourseStore({ channel: null, visibility: null });
        const error = vi.spyOn(logger, 'error').mockImplementation(() => null);
        const second = vi.fn();
        store.subscribe(REF, () => {
            throw new Error('reader hook failed');
        });
        store.subscribe(REF, second);

        expect(() => store.put(version('Saved', 'r1'), store.mark())).not.toThrow();

        expect(second).toHaveBeenCalledTimes(1);
        expect(error).toHaveBeenCalledTimes(1);
        error.mockRestore();
    });

    it('tells the subscribers of a course on its first put', () => {
        const store = createCourseStore({ channel: null, visibility: null });
        const listener = vi.fn();
        store.subscribe(REF, listener);

        store.put(version('First save', 'r1'), store.mark());

        expect(listener).toHaveBeenCalledTimes(1);
    });

    it('treats two subscriptions with the same callback independently', () => {
        const store = createCourseStore({ channel: null, visibility: null });
        const listener = vi.fn();
        const first = store.subscribe(REF, listener);
        store.subscribe(REF, listener);

        first();
        store.put(version('Saved', 'r1'), store.mark());

        expect(listener).toHaveBeenCalledTimes(1);
    });
});

describe('every held course can be refreshed (F6)', () => {
    it("refreshes a locally saved course on another tab's save before the first reader load", async () => {
        const { server, api, saveElsewhere } = fixture();
        const hub = channelHub();
        const tab = createCourseStore({ channel: hub.channel(), visibility: null });
        const other = createCourseStore({ channel: hub.channel(), visibility: null });
        tab.put(saveElsewhere('Saved here'), tab.mark());
        expect((await tab.load(api, REF)).course.name).toBe('Saved here');
        expect(server.requests).toHaveLength(0);
        const listener = vi.fn();
        tab.subscribe(REF, listener);

        other.put(saveElsewhere('Saved in the other tab'), other.mark());
        await flush();

        expect(listener).toHaveBeenCalledTimes(1);
        expect((await tab.load(api, REF)).course.name).toBe('Saved in the other tab');
    });

    it('refreshes a course this tab put when the tab becomes visible after five minutes', async () => {
        const { api, saveElsewhere } = fixture();
        let time = 0;
        const visibility = visibilityHub();
        const tab = createCourseStore({ channel: null, visibility, now: () => time });
        tab.put(saveElsewhere('Saved here'), tab.mark());
        await tab.load(api, REF);
        const listener = vi.fn();
        tab.subscribe(REF, listener);
        saveElsewhere('Saved on another device');

        time = 5 * 60_000;
        visibility.show();
        await flush();

        expect(listener).toHaveBeenCalledTimes(1);
        expect((await tab.load(api, REF)).course.name).toBe('Saved on another device');
    });

    it("invalidates the copy on another tab's save when no reader API can refresh it", async () => {
        const { server, api, saveElsewhere } = fixture();
        const hub = channelHub();
        const tab = createCourseStore({ channel: hub.channel(), visibility: null });
        const other = createCourseStore({ channel: hub.channel(), visibility: null });
        tab.put(saveElsewhere('Saved here'), tab.mark());

        other.put(saveElsewhere('Saved in the other tab'), other.mark());
        await flush();

        expect((await tab.load(api, REF)).course.name).toBe('Saved in the other tab');
        expect(server.requests).toHaveLength(1);
    });

    it('never caches a blocked response', async () => {
        const server = createFakeCourseServer();
        server.seed({ ...course('Paid'), type: 'OPENING', id: 'paid', status: 'PUBLISHED' });
        const free = server.api(() => ({
            ...memberA,
            subscriptionStatus: SubscriptionStatus.NotSubscribed,
        }));
        const store = createCourseStore({ channel: null, visibility: null });

        await store.refresh(free, { type: 'OPENING', id: 'paid' });
        const loaded = await store.load(free, { type: 'OPENING', id: 'paid' });

        expect(loaded.isBlocked).toBe(true);
        expect(server.requests).toHaveLength(2);
    });
});

/** Reject getCourse with the server's status. */
function refusal(status: number): AxiosError {
    return new AxiosError('Refused', 'ERR_BAD_REQUEST', undefined, undefined, {
        data: { message: 'Refused' },
        status,
        statusText: '',
        headers: {},
        config: { headers: new AxiosHeaders() },
    });
}

/** Resolve or reject pending getCourse requests in any order. */
function heldReads() {
    const pending: { resolve: (course: Course) => void; reject: (error: unknown) => void }[] = [];
    const api = {
        getCourse: vi.fn(
            () =>
                new Promise<AxiosResponse<GetCourseResponse>>((resolve, reject) =>
                    pending.push({ resolve: (answer) => resolve(response(answer)), reject }),
                ),
        ),
    };
    return {
        api,
        answer: (index: number, answer: Course) => pending[index].resolve(answer),
        refuse: (index: number, status: number) => pending[index].reject(refusal(status)),
    };
}

describe('deleted or inaccessible courses', () => {
    it('drops a course a refresh finds deleted, tells its listeners, and reads it again on load', async () => {
        const { server, api } = fixture();
        const store = createCourseStore({ channel: null, visibility: null });
        await store.load(api, REF);
        const listener = vi.fn();
        store.subscribe(REF, listener);

        server.delete(memberA, REF.type, REF.id);

        await expect(store.refresh(api, REF)).rejects.toBeTruthy();
        expect(listener).toHaveBeenCalledTimes(1);
        await expect(store.load(api, REF)).rejects.toBeTruthy();
    });

    it('drops a course when the caller may no longer read it', async () => {
        const { api, refuse } = heldReads();
        const store = createCourseStore({ channel: null, visibility: null });
        store.put(version('Held', 'r1'), store.mark());
        const listener = vi.fn();
        store.subscribe(REF, listener);

        const refreshing = store.refresh(api, REF);
        refuse(0, 403);

        await expect(refreshing).rejects.toBeTruthy();
        expect(listener).toHaveBeenCalledTimes(1);
        const loading = store.load(api, REF);
        refuse(1, 403);
        await expect(loading).rejects.toBeTruthy();
    });

    it('drops a course when the caller loses access to its content', async () => {
        const server = createFakeCourseServer();
        server.seed({
            ...course('Included'),
            type: 'OPENING',
            id: 'paid',
            status: 'PUBLISHED',
            includedWithSubscription: true,
        });
        const caller = { ...memberA };
        const api = server.api(() => caller);
        const ref = { type: 'OPENING', id: 'paid' };
        const store = createCourseStore({ channel: null, visibility: null });
        expect((await store.load(api, ref)).isBlocked).toBe(false);
        const listener = vi.fn();
        store.subscribe(ref, listener);

        caller.subscriptionStatus = SubscriptionStatus.Canceled;
        await store.refresh(api, ref);

        expect(listener).toHaveBeenCalledTimes(1);
        expect((await store.load(api, ref)).isBlocked).toBe(true);
    });

    it.each([429, 500, 502, 503])(
        'keeps the copy when a refresh returns HTTP %i',
        async (status) => {
            const { api, refuse } = heldReads();
            const store = createCourseStore({ channel: null, visibility: null });
            store.put(version('Held', 'r1'), store.mark());
            const listener = vi.fn();
            store.subscribe(REF, listener);
            listener.mockClear();

            const refreshing = store.refresh(api, REF);
            refuse(0, status);

            await expect(refreshing).rejects.toBeTruthy();
            expect(listener).not.toHaveBeenCalled();
            expect((await store.load(api, REF)).course.name).toBe('Held');
        },
    );

    it('keeps a newer save when an earlier request fails', async () => {
        const { api, refuse } = heldReads();
        const store = createCourseStore({ channel: null, visibility: null });
        const refreshing = store.refresh(api, REF);

        store.put(version('Saved again', 'r2'), store.mark());
        refuse(0, 404);
        await expect(refreshing).rejects.toBeTruthy();

        expect((await store.load(api, REF)).course.name).toBe('Saved again');
    });

    it('ignores responses to reads that started before the course was dropped', async () => {
        const { api, answer, refuse } = heldReads();
        const store = createCourseStore({ channel: null, visibility: null });
        const first = store.refresh(api, REF);
        const second = store.refresh(api, REF);

        refuse(1, 404);
        await expect(second).rejects.toBeTruthy();
        answer(0, version('Read before the delete', 'r1'));
        await first;

        const loading = store.load(api, REF);
        expect(api.getCourse).toHaveBeenCalledTimes(3);
        refuse(2, 404);
        await expect(loading).rejects.toBeTruthy();
    });
});

describe('confirmed deletion and overlapping reads', () => {
    it('rejects a cold load whose answer arrives after a confirmed delete', async () => {
        const { api, answer } = heldReads();
        const store = createCourseStore({ channel: null, visibility: null });
        const load = store.load(api, REF);
        store.drop(REF, store.mark());
        answer(0, version('Deleted', 'r1'));
        await expect(load).rejects.toBeTruthy();
    });

    it('returns the newer saved course to a load whose 404 arrives late', async () => {
        const { api, refuse } = heldReads();
        const store = createCourseStore({ channel: null, visibility: null });
        const load = store.load(api, REF);
        store.put(version('Recreated', 'r2'), store.mark());
        refuse(0, 404);
        expect((await load).course.name).toBe('Recreated');
    });

    it('a delayed delete acknowledgement preserves a newer successful recreation', async () => {
        const { api } = heldReads();
        const store = createCourseStore({ channel: null, visibility: null });
        const deletion = store.mark();
        store.put(version('Recreated', 'r2'), store.mark());
        store.drop(REF, deletion);
        expect((await store.load(api, REF)).course.name).toBe('Recreated');
    });

    it('keeps a course recreated after deletion when an earlier GET finishes last', async () => {
        const { api, answer } = heldReads();
        const store = createCourseStore({ channel: null, visibility: null });
        const deletion = store.mark();
        const recreation = store.mark();
        const read = store.load(api, REF);
        store.drop(REF, deletion);
        store.put(version('Recreated', 'r2'), recreation);
        answer(0, version('Deleted', 'r1'));
        expect((await read).course.name).toBe('Recreated');
        expect((await store.load(api, REF)).course.name).toBe('Recreated');
    });

    it('an explicit delete drops the course from another tab and invalidates its pending read', async () => {
        const { server, api } = fixture();
        const hub = channelHub();
        const editing = createCourseStore({ channel: hub.channel(), visibility: null });
        const reading = createCourseStore({ channel: hub.channel(), visibility: null });
        const loading = createCourseStore({ channel: hub.channel(), visibility: null });
        const delayed = heldReads();
        const cold = loading.load(delayed.api, REF);
        await reading.load(api, REF);
        const changed = vi.fn();
        reading.subscribe(REF, changed);

        expect(
            await deleteCourseVia({ store: editing, gateway: httpCourseGateway(api) }, REF),
        ).toEqual({ ok: true });
        expect(server.stored(REF.type, REF.id)).toBeUndefined();
        expect(changed).toHaveBeenCalledTimes(1);
        await expect(reading.load(api, REF)).rejects.toMatchObject({ response: { status: 404 } });
        delayed.answer(0, version('Deleted', 'r1'));
        await expect(cold).rejects.toBeTruthy();
    });

    it('loads a recreation when an old deletion notice reaches the tab after its successful save', async () => {
        const { api, server } = fixture();
        const hub = channelHub();
        const reading = createCourseStore({ channel: hub.channel(), visibility: null });
        await reading.load(api, REF);
        server.delete(memberA, REF.type, REF.id);
        const recreated = await api.setCourse(course('Recreated'));
        reading.put(recreated.data, reading.mark());
        hub.channel().post({ ...REF, deleted: true });
        expect((await reading.load(api, REF)).course.name).toBe('Recreated');
    });

    it('keeps the acknowledged revision on an immediate refresh after creation', async () => {
        const server = createFakeCourseServer();
        const api = server.api(() => memberA);
        const store = createCourseStore({ channel: null, visibility: null });
        const { data: saved } = await api.setCourse(course('Created'));
        store.put(saved, store.mark());
        const listener = vi.fn();
        store.subscribe(REF, listener);
        await store.refresh(api, REF);
        const requests = server.requests.length;
        expect((await store.load(api, REF)).course.revision).toBe(saved.revision);
        expect(listener).not.toHaveBeenCalled();
        expect(server.requests).toHaveLength(requests);
    });

    it('keeps read access failures local to the requesting tab', async () => {
        const { api } = fixture();
        const hub = channelHub();
        const first = createCourseStore({ channel: hub.channel(), visibility: null });
        const second = createCourseStore({ channel: hub.channel(), visibility: null });
        await first.load(api, REF);
        await second.load(api, REF);
        const changed = vi.fn();
        second.subscribe(REF, changed);
        const failed = heldReads();
        const refresh = first.refresh(failed.api, REF);
        failed.refuse(0, 403);
        await expect(refresh).rejects.toBeTruthy();
        expect(changed).not.toHaveBeenCalled();
        expect(hub.posted).toEqual([]);
        expect((await second.load(api, REF)).course.name).toBe('First');
    });

    it('returns a confirmed delete when posting the notice fails', async () => {
        const { api } = fixture();
        const channel = channelHub().channel();
        const store = createCourseStore({ channel, visibility: null });
        await store.load(api, REF);
        vi.spyOn(channel, 'post').mockImplementation(() => {
            throw new Error('Channel closed');
        });
        const logged = vi.spyOn(logger, 'error').mockImplementation(() => null);
        try {
            await expect(
                deleteCourseVia({ store, gateway: httpCourseGateway(api) }, REF),
            ).resolves.toEqual({ ok: true });
            await expect(store.load(api, REF)).rejects.toMatchObject({ response: { status: 404 } });
            expect(logged).toHaveBeenCalledOnce();
        } finally {
            logged.mockRestore();
        }
    });

    it('rejects a successful GET with no course and preserves the held version', async () => {
        const store = createCourseStore({ channel: null, visibility: null });
        const malformed = { getCourse: vi.fn().mockResolvedValue({ data: { isBlocked: false } }) };
        store.put(version('Held', 'r1'), store.mark());
        const listener = vi.fn();
        store.subscribe(REF, listener);
        await expect(store.refresh(malformed, REF)).rejects.toBeTruthy();
        expect(listener).not.toHaveBeenCalled();
        expect((await store.load(malformed, REF)).course.name).toBe('Held');
        expect(malformed.getCourse).toHaveBeenCalledTimes(1);
    });
});
