import { useApi } from '@/api/Api';
import { useAuth } from '@/auth/Auth';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { CourseEditor, CourseRef, EditorState, OpenResult, openCourse } from '../courseEditor';
import { handedOver, retire } from './sessionHandoff';

export type Opening =
    | { status: 'loading' }
    | { status: 'failed'; error: Extract<OpenResult, { ok: false }>['error'] }
    | { status: 'ready'; editor: CourseEditor };

/** Manual editors need their own session because shared sessions autosave. */
export function useCourseSession(
    ref: CourseRef,
    { manual = false }: { manual?: boolean } = {},
): Opening {
    const session = useCourseSessions([ref], manual);
    return session.status === 'ready' ? { status: 'ready', editor: session.editors[0] } : session;
}

type Sessions =
    | Exclude<Opening, { status: 'ready' }>
    | { status: 'ready'; editors: CourseEditor[]; incomplete: boolean };

export function useCourseSessions(refs: CourseRef[], manual = false, required = refs[0]): Sessions {
    const api = useApi();
    const { user } = useAuth();
    // Keep the API and user in refs so a user update does not reopen the course.
    const deps = useRef({ api, user });
    useEffect(() => {
        deps.current = { api, user };
    }, [api, user]);
    const [opening, setOpening] = useState<Sessions & { key: string }>();
    const material = JSON.stringify(refs);
    const key = JSON.stringify([user?.username, material, required.type, required.id, manual]);

    useEffect(() => {
        const { api, user } = deps.current;
        if (!user) return;
        const courses = JSON.parse(material) as CourseRef[];
        const requests = courses.map(async (ref): Promise<OpenResult> => {
            const handed = manual ? undefined : handedOver(ref, user);
            if (handed) return { ok: true, editor: handed };
            return openCourse({ api, user, manual }, ref);
        });
        let cancelled = false;
        void Promise.all(requests).then((results) => {
            if (cancelled) return;
            const editors: CourseEditor[] = [];
            for (const [i, result] of results.entries()) {
                if (result.ok) editors.push(result.editor);
                else if (courses[i].type === required.type && courses[i].id === required.id) {
                    setOpening({ key, status: 'failed', error: result.error });
                    return;
                }
            }
            setOpening({
                key,
                status: 'ready',
                editors,
                incomplete: editors.length !== courses.length,
            });
        });
        return () => {
            cancelled = true;
        };
    }, [key, material, required.type, required.id, manual]);

    const editors =
        opening?.status === 'ready' && opening.key === key ? opening.editors : undefined;
    useEffect(() => {
        if (!editors) return;
        return () => {
            for (const editor of editors) {
                void editor.close().then((settled) => {
                    if (settled.status === 'saved' && editor.getState().stored) retire(editor);
                });
            }
        };
    }, [editors]);
    return opening?.key === key ? opening : { status: 'loading' };
}

export function useEditorState(editor: CourseEditor): EditorState {
    const subscribe = useCallback((listener: () => void) => editor.subscribe(listener), [editor]);
    const read = useCallback(() => editor.getState(), [editor]);
    return useSyncExternalStore(subscribe, read, read);
}
