import { useApi } from '@/api/Api';
import { useCache } from '@/api/cache/Cache';
import { useRequirements } from '@/api/cache/requirements';
import { Request, useRequest } from '@/api/Request';
import type { ListUserTimelineResponse } from '@/api/userApi';
import { AuthStatus, useAuth } from '@/auth/Auth';
import { Course } from '@/database/course';
import { TaskMaterial } from '@/database/requirement';
import { TimelineEntry } from '@/database/timeline';
import { ALL_COHORTS, User } from '@/database/user';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { concatBooks, courseBook, itemsOf } from './book';
import { courseStore, type CourseRef, type CourseSummary } from './courseEditor';
import { buildOverview, type OverviewBook, type OverviewModel } from './overview';

/** Maximum timeline pages to search for each set's latest study entry. */
const TIMELINE_PAGE_CAP = 20;

export type ReaderOverviewState =
    | { status: 'loading' }
    | { status: 'error'; request: Request<never> }
    | {
          status: 'ready';
          user: User;
          model: OverviewModel;
          onCoursesLoaded: (courses: CourseSummary[]) => void;
      };

interface TaskBookRequest {
    id: string;
    material: Extract<TaskMaterial, { kind: 'COURSE' }>[];
    onlyCourses: boolean;
    milestones: boolean;
    /** For workbooks without milestones, prefetch enough items to include the next exercise. */
    need?: number;
}

function overviewBook(course: Course): OverviewBook {
    const { type, id, owner, name, kind, coverUrl } = course;
    return { ...courseBook(course), firstCourse: { type, id, owner, name, kind, coverUrl } };
}

function watchTaskBook(
    study: TaskBookRequest,
    read: (ref: CourseRef) => Promise<OverviewBook | undefined>,
    onChange: (ref: CourseRef, course?: Course) => void,
    update: (book?: OverviewBook) => void,
) {
    let version = 0;
    const load = async () => {
        const requested = ++version;
        const parts: OverviewBook[] = [];
        for (const [index, part] of study.material.entries()) {
            const book = await read({ type: part.courseType, id: part.courseId });
            if (requested !== version) return;
            if (!book) {
                if (!parts.length) update();
                return;
            }
            parts.push(book);
            const prefix = concatBooks(parts[0].title, parts);
            update({
                ...prefix,
                firstCourse: parts[0].firstCourse,
                partial: !study.onlyCourses || index + 1 < study.material.length,
            });
            if (study.need !== undefined && itemsOf(prefix).length >= study.need) return;
        }
    };
    const stops = study.material.map(({ courseType: type, courseId: id }) => {
        const ref = { type, id };
        return courseStore.subscribe(
            ref,
            (course) => {
                onChange(ref, course);
                void load();
            },
            { refreshOnVisible: study.milestones },
        );
    });
    void load();
    return () => {
        version++;
        stops.forEach((stop) => stop());
    };
}

/** Loads the overview data, updates the model, and prefetches books for the study page. */
export function useReaderOverview(): ReaderOverviewState {
    const api = useApi();
    const cache = useCache();
    const { user, status: authStatus } = useAuth();
    const { requirements, request: requirementsRequest } = useRequirements(ALL_COHORTS, false);
    const request = useRequest<never>();
    const [courses, setCourses] = useState<Course[]>();
    const [ownCourses, setOwnCourses] = useState<{ owner: string; courses: CourseSummary[] }>();
    const [history, setHistory] = useState<{
        owner: string;
        entries: TimelineEntry[];
        pages: number;
        cursor?: string;
        failedPage?: boolean;
    }>();
    // Ignore prefetched books from earlier requests when the inputs change.
    const [walked, setWalked] = useState<{
        key: string;
        books: Map<string, OverviewBook>;
    }>();
    const username = user?.username;
    const onCoursesLoaded = useCallback(
        (list: CourseSummary[]) => {
            if (username) setOwnCourses({ owner: username, courses: list });
        },
        [username],
    );
    const entries = history?.owner === username ? history?.entries : undefined;
    const historyComplete = !!entries && !history?.cursor;
    // Read the API through a ref so user updates do not restart these requests.
    const apiRef = useRef(api);
    useEffect(() => {
        apiRef.current = api;
    }, [api]);

    const allLoaded = cache.requirements.isFetched(ALL_COHORTS) && !requirementsRequest.isLoading();
    const { onFailure } = request;
    useEffect(() => {
        if (!username) return;
        let cancelled = false;
        apiRef.current
            .listAllCourses()
            .then((list) => {
                if (!cancelled) setCourses(list);
            })
            .catch((err: unknown) => {
                if (!cancelled) onFailure(err);
            });
        return () => {
            cancelled = true;
        };
    }, [username, onFailure]);

    const base = useMemo(
        () =>
            user && courses && entries && allLoaded
                ? buildOverview({ user, requirements, courses, entries })
                : undefined,
        [user, requirements, courses, entries, allLoaded],
    );

    const enabled = new Set([
        ...(courses ?? [])
            .filter((c) => (c.milestoneCount ?? 0) > 0)
            .map((c) => `${c.type}/${c.id}`),
        ...(ownCourses?.owner === username ? (ownCourses?.courses ?? []) : [])
            .filter((c) => (c.milestoneCount ?? 0) > 0)
            .map((c) => `${c.ref.type}/${c.ref.id}`),
    ]);
    const studies: TaskBookRequest[] = [];
    for (const study of [...(base?.cohortStudies ?? []), ...(base?.studies ?? [])]) {
        const material = study.task.material ?? [];
        const parts = material.filter((part) => part.kind === 'COURSE');
        if (!parts.length) continue;
        const onlyCourses = parts.length === material.length;
        const milestones =
            onlyCourses &&
            parts.every((part) => enabled.has(`${part.courseType}/${part.courseId}`));
        if (!milestones && !('workbook' in study)) continue;
        studies.push({
            id: study.task.id,
            material: parts,
            onlyCourses,
            milestones,
            need: !milestones && 'workbook' in study && study.workbook ? study.done + 1 : undefined,
        });
    }
    const walkKey = JSON.stringify({ username, studies });
    // Reuse course requests across tasks and between the public and personal lists.
    const [reads] = useState(() => new Map<string, Promise<OverviewBook | undefined>>());
    useEffect(() => {
        const { username, studies } = JSON.parse(walkKey) as {
            username?: string;
            studies: TaskBookRequest[];
        };
        const key = ({ type, id }: CourseRef) => JSON.stringify([username, type, id]);
        const active = new Set(
            studies.flatMap((s) =>
                s.material.map((m) => key({ type: m.courseType, id: m.courseId })),
            ),
        );
        for (const id of reads.keys()) {
            if (!active.has(id)) reads.delete(id);
        }
        const read = (ref: CourseRef) => {
            const id = key(ref);
            let pending = reads.get(id);
            if (!pending) {
                pending = courseStore
                    .load(apiRef.current, ref)
                    .then(({ course, isBlocked }) => (isBlocked ? undefined : overviewBook(course)))
                    .catch(() => undefined);
                reads.set(id, pending);
            }
            return pending;
        };
        const onChange = (ref: CourseRef, course?: Course) => {
            reads.set(key(ref), Promise.resolve(course && overviewBook(course)));
        };
        const stops = studies.map((study) =>
            watchTaskBook(study, read, onChange, (book) => {
                setWalked((prev) => {
                    const books = new Map(prev?.key === walkKey ? prev.books : []);
                    if (book) books.set(study.id, book);
                    else books.delete(study.id);
                    return { key: walkKey, books };
                });
            }),
        );
        return () => stops.forEach((stop) => stop());
    }, [walkKey, reads]);
    const loaded = walked?.key === walkKey ? walked : undefined;
    const model = useMemo(
        () =>
            user && courses && entries && base
                ? buildOverview({
                      user,
                      requirements,
                      courses,
                      entries,
                      ownCourses: ownCourses?.owner === username ? ownCourses?.courses : undefined,
                      books: loaded?.books,
                      historyComplete,
                  })
                : undefined,
        [user, requirements, courses, entries, base, loaded, historyComplete, ownCourses, username],
    );

    const previous = history?.owner === username ? history : undefined;
    const needMarks =
        model?.cohortStudies.some((s) => s.milestones?.needsHistory) ||
        model?.studies.some((s) => s.milestones?.needsHistory);
    // Sets need only the latest Reader entry. Milestones can require earlier marks.
    const missingSet = model?.cohortStudies.some((study) => !study.workbook && !study.lastEntry);
    const searchSet = !!previous && previous.pages < TIMELINE_PAGE_CAP && !!missingSet;
    const needOlder = !!previous?.cursor && !previous.failedPage && (needMarks || searchSet);
    const needPage = allLoaded && (!previous || needOlder);
    const pageRequest = useRef<{
        owner: string;
        cursor?: string;
        result: Promise<ListUserTimelineResponse>;
    }>(undefined);
    useEffect(() => {
        if (!username || !needPage) return;
        let cancelled = false;
        const cursor = previous?.cursor;
        if (pageRequest.current?.owner !== username || pageRequest.current.cursor !== cursor) {
            pageRequest.current = {
                owner: username,
                cursor,
                result: apiRef.current.listUserTimeline(username, cursor),
            };
        }
        pageRequest.current.result
            .then((page) => {
                if (!cancelled)
                    setHistory({
                        owner: username,
                        entries: [...(previous?.entries ?? []), ...page.entries],
                        cursor: page.lastEvaluatedKey || undefined,
                        pages: (previous?.pages ?? 0) + 1,
                    });
            })
            .catch((err: unknown) => {
                if (cancelled) return;
                if (previous && !searchSet) setHistory({ ...previous, failedPage: true });
                else onFailure(err);
            });
        return () => {
            cancelled = true;
        };
    }, [username, previous, needPage, searchSet, onFailure]);

    if (request.isFailure()) return { status: 'error', request };
    if (requirementsRequest.isFailure()) return { status: 'error', request: requirementsRequest };
    if (authStatus === AuthStatus.Loading || !user || !model) return { status: 'loading' };
    return { status: 'ready', user, model, onCoursesLoaded };
}
