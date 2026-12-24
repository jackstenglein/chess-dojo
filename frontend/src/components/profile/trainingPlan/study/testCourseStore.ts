import type { CourseStore } from './courseEditor';
import { createCourseStore } from './courseEditor/courseStore';

const fresh = () => createCourseStore({ channel: null, visibility: null });
let store = fresh();

/** The real cache lasts for one tab. Call resetCourseStore between tests to simulate a new tab. */
export const testCourseStore: CourseStore = {
    load: (api, ref) => store.load(api, ref),
    refresh: (api, ref) => store.refresh(api, ref),
    subscribe: (ref, listener, options) => store.subscribe(ref, listener, options),
};

export function resetCourseStore() {
    store = fresh();
}
