import type { CourseStore } from './courseEditor';
import { createCourseStore } from './courseEditor/courseStore';

const fresh = () => createCourseStore({ channel: null, visibility: null });
let store = fresh();

/**
 * The course store caches courses for the lifetime of a tab. Reset this mock between tests so each
 * test starts with an empty store.
 */
export const testCourseStore: CourseStore = {
    load: (api, ref) => store.load(api, ref),
    refresh: (api, ref) => store.refresh(api, ref),
    subscribe: (ref, listener, options) => store.subscribe(ref, listener, options),
};

/** Empties the store, as a page load does. */
export function resetCourseStore() {
    store = fresh();
}
