import { CourseType } from '@/database/course';
import { courseManageHref } from '../courseParts';

/** Rebuild the internal Manage link before using it as a router destination. */
export function previewReturnPath(value: string | null): string | undefined {
    const match = value?.match(/^\/study\/course\/([A-Z]+)\/([\w-][\w.-]*)\/manage(?:\?([^#]+))?$/);
    if (!match) return;
    const [, type, id, query] = match;
    if (!Object.values(CourseType).some((entry) => entry === type)) return;

    const params = new URLSearchParams();
    for (const [key, field] of new URLSearchParams(query)) {
        if (params.has(key)) return;
        if (key === 'task' && /^[\w-][\w.-]*$/.test(field)) params.set(key, field);
        else if (key === 'tab' && ['content', 'profile', 'contents', 'settings'].includes(field))
            params.set(key, field);
        else if (key === 'scroll' && /^\d{1,9}$/.test(field)) params.set(key, field);
        else return;
    }
    const path = courseManageHref({ type, id });
    return params.size ? `${path}?${params}` : path;
}
