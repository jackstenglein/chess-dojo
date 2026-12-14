// Loads and saves share a cache in each tab and notify open readers of changes.
import { CourseApiContextType, GetCourseResponse, readCourseRequestError } from '@/api/courseApi';
import { Course } from '@/database/course';
import { logger } from '@/logging/logger';
import { CourseRef } from './model';

type CourseReader = Pick<CourseApiContextType, 'getCourse'>;

type Listener = (course: Course | undefined) => void;

export interface CourseStore {
    /**
     * Return the cached course or fetch it once. A blocked response, HTTP 403 or HTTP 404 removes
     * the cached copy.
     */
    load(api: CourseReader, ref: CourseRef): Promise<GetCourseResponse>;

    /**
     * Fetch the latest version when another tab announces a save or a watched course is at least
     * five minutes old when this tab becomes visible. Drop inaccessible courses as in `load`. Keep
     * the cached copy on other failures.
     */
    refresh(api: CourseReader, ref: CourseRef): Promise<void>;

    /**
     * Notify the listener on changes and removal. With `includeCurrent`, also send the cached
     * course on subscription or on the first read.
     */
    subscribe(
        ref: CourseRef,
        listener: Listener,
        options?: { refreshOnVisible?: boolean; includeCurrent?: boolean },
    ): () => void;
}

export interface WritableCourseStore extends CourseStore {
    /** Record the request sequence when sending a request. Pass it to `put` with the response. */
    mark(): number;

    /**
     * Cache the saved version and notify listeners and other tabs unless the cache already has a
     * later request's result. This method never throws.
     */
    put(course: Course, mark: number): void;

    /**
     * Remove the course and notify listeners and other tabs after the server confirms deletion,
     * unless a newer save supersedes the deletion. Earlier reads cannot restore the course.
     */
    drop(ref: CourseRef, mark: number): void;
}

export type CourseNotice = CourseRef & ({ revision?: string; deleted?: never } | { deleted: true });

/** A tab never receives its own BroadcastChannel notices. */
export interface CourseChannel {
    post(notice: CourseNotice): void;
    listen(listener: (notice: CourseNotice) => void): () => void;
}

export interface Visibility {
    onVisible(callback: () => void): () => void;
}

/** How old a held course may be before the tab refreshes it on becoming visible. */
const STALE_MS = 5 * 60_000;

interface Entry {
    held?: { course: Course; fetchedAt: number };
    /** Start of the request whose result the store accepted. */
    mark: number;
    /** Reads can overlap a delete. Only a later write can supersede its confirmation. */
    lastWrite: number;
    /** A read already in flight when a delete was confirmed may still return the old course. */
    deletedAt: number;
}

type Change =
    { kind: 'read'; course?: Course } | { kind: 'save'; course: Course } | { kind: 'delete' };

/**
 * @param options.channel Omit to open the browser's `dojo-course` BroadcastChannel on first use.
 *     Pass null to disable it.
 * @param options.visibility Omit to follow `document.visibilityState`. Pass null to disable
 *     visibility updates.
 */
export function createCourseStore(
    options: {
        channel?: CourseChannel | null;
        visibility?: Visibility | null;
        now?: () => number;
    } = {},
): WritableCourseStore {
    const now = options.now ?? Date.now;
    const entries = new Map<string, Entry>();
    const listeners = new Map<
        string,
        Set<{ listener: Listener; refreshOnVisible: boolean; includeCurrent: boolean }>
    >();
    const keyOf = (ref: CourseRef) => `${ref.type}/${ref.id}`;
    let sequence = 0;
    // Use the latest reader API even for courses cached by a save.
    let reader: CourseReader | undefined;

    // Open the channel on first use to avoid browser API calls during server rendering.
    let channel: CourseChannel | null | undefined = options.channel;
    let wired = false;
    function wire() {
        if (wired) return;
        wired = true;
        if (channel === undefined) channel = browserChannel();
        channel?.listen(onNotice);
        const visibility =
            options.visibility === undefined ? browserVisibility() : options.visibility;
        visibility?.onVisible(onVisible);
    }

    function notify(listener: Listener, course: Course | undefined) {
        try {
            listener(course);
        } catch (error) {
            logger.error?.('The course store caught an error', error);
        }
    }

    function tell(key: string, course: Course | undefined, firstRead: boolean) {
        for (const subscription of listeners.get(key) ?? []) {
            if (!firstRead || subscription.includeCurrent) notify(subscription.listener, course);
        }
    }

    function record(ref: CourseRef, mark: number, change: Change): boolean {
        const key = keyOf(ref);
        const previous = entries.get(key);
        if (previous) {
            const winner = change.kind === 'delete' ? previous.lastWrite : previous.mark;
            if (mark < winner || (change.kind === 'read' && mark < previous.deletedAt))
                return false;
        }
        const course = change.kind === 'delete' ? undefined : change.course;
        entries.set(key, {
            mark,
            lastWrite: change.kind === 'read' ? (previous?.lastWrite ?? 0) : mark,
            deletedAt: change.kind === 'delete' ? ++sequence : (previous?.deletedAt ?? 0),
            held: course && { course, fetchedAt: now() },
        });
        const old = previous?.held?.course;
        if (old ? !course || !sameVersion(old, course) : change.kind === 'save') {
            tell(key, course, false);
        } else if (!old && (!previous || course)) {
            tell(key, course, true);
        }
        return true;
    }

    async function fetchInto(
        api: CourseReader,
        ref: CourseRef,
        mark = ++sequence,
    ): Promise<GetCourseResponse> {
        reader = api;
        let data: GetCourseResponse;
        try {
            ({ data } = await api.getCourse(ref.type, ref.id));
        } catch (error) {
            const status = readCourseRequestError(error)?.status;
            if (status === 404 || status === 403) record(ref, mark, { kind: 'read' });
            throw error;
        }
        if (!data?.course) throw new Error('The course response is missing its course');
        record(ref, mark, { kind: 'read', course: data.isBlocked ? undefined : data.course });
        return data;
    }

    function refreshQuietly(ref: CourseRef) {
        if (reader) {
            fetchInto(reader, ref).catch(() => undefined);
        } else {
            // Drop the stale copy so the next load fetches it.
            record(ref, ++sequence, { kind: 'read' });
        }
    }

    function onNotice(notice: CourseNotice) {
        if (notice.deleted) {
            record(notice, ++sequence, { kind: 'delete' });
            return;
        }
        const current = entries.get(keyOf(notice))?.held;
        if (
            current &&
            (notice.revision === undefined || notice.revision !== current.course.revision)
        ) {
            refreshQuietly(notice);
        }
    }

    function onVisible() {
        for (const [key, { held }] of entries) {
            if (
                held &&
                now() - held.fetchedAt >= STALE_MS &&
                Array.from(listeners.get(key) ?? []).some((s) => s.refreshOnVisible)
            ) {
                refreshQuietly(held.course);
            }
        }
    }

    function publish(ref: CourseRef, mark: number, change: Exclude<Change, { kind: 'read' }>) {
        try {
            if (!record(ref, mark, change)) return;
            wire();
            const { type, id } = ref;
            channel?.post(
                change.kind === 'delete'
                    ? { type, id, deleted: true }
                    : { type, id, revision: change.course.revision },
            );
        } catch (error) {
            logger.error?.('The course store caught an error', error);
        }
    }

    const store: WritableCourseStore = {
        async load(api, ref) {
            wire();
            reader = api;
            const key = keyOf(ref);
            const hit = entries.get(key)?.held;
            if (hit) return { course: hit.course, isBlocked: false };
            const mark = ++sequence;
            let data: GetCourseResponse;
            try {
                data = await fetchInto(api, ref, mark);
            } catch (error) {
                const latest = entries.get(key)?.held;
                if (latest) return { course: latest.course, isBlocked: false };
                throw error;
            }
            const entry = entries.get(key);
            if (entry?.held) return { course: entry.held.course, isBlocked: false };
            if (entry?.mark === mark && data.isBlocked) return data;
            throw new Error('The course became unavailable while loading');
        },

        async refresh(api, ref) {
            wire();
            await fetchInto(api, ref);
        },

        subscribe(ref, listener, options) {
            wire();
            const key = keyOf(ref);
            const set = listeners.get(key) ?? new Set();
            const subscription = {
                listener,
                refreshOnVisible: options?.refreshOnVisible ?? true,
                includeCurrent: options?.includeCurrent ?? false,
            };
            set.add(subscription);
            listeners.set(key, set);
            const held = entries.get(key)?.held;
            if (subscription.includeCurrent && held) notify(listener, held.course);
            return () => set.delete(subscription);
        },

        mark: () => ++sequence,

        put(course, mark) {
            publish(course, mark, { kind: 'save', course });
        },

        drop(ref, mark) {
            publish(ref, mark, { kind: 'delete' });
        },
    };
    return store;
}

/** Compare revisions unless both are missing. Then compare course content. */
function sameVersion(a: Course, b: Course): boolean {
    if (a.revision || b.revision) return a.revision === b.revision;
    return JSON.stringify(a) === JSON.stringify(b);
}

function browserChannel(): CourseChannel | null {
    if (typeof BroadcastChannel === 'undefined') return null;
    const channel = new BroadcastChannel('dojo-course');
    return {
        post: (notice) => channel.postMessage(notice),
        listen(listener) {
            const handler = (event: MessageEvent<CourseNotice>) => listener(event.data);
            channel.addEventListener('message', handler);
            return () => channel.removeEventListener('message', handler);
        },
    };
}

function browserVisibility(): Visibility | null {
    if (typeof document === 'undefined') return null;
    return {
        onVisible(callback) {
            const handler = () => {
                if (document.visibilityState === 'visible') callback();
            };
            document.addEventListener('visibilitychange', handler);
            return () => document.removeEventListener('visibilitychange', handler);
        },
    };
}

const tabStore = createCourseStore();

export const courseStore: CourseStore = {
    load: (api, ref) => tabStore.load(api, ref),
    refresh: (api, ref) => tabStore.refresh(api, ref),
    subscribe: (ref, listener, options) => tabStore.subscribe(ref, listener, options),
};

/** Only editing sessions can write to the cache. */
export const sessionCourseStore: Pick<WritableCourseStore, 'mark' | 'put' | 'drop'> = {
    mark: () => tabStore.mark(),
    put: (course, mark) => tabStore.put(course, mark),
    drop: (ref, mark) => tabStore.drop(ref, mark),
};
