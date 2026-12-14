/** Keep unsaved edits in this tab across reloads without sending them to the server. */
import type { CourseRef } from '../courseEditor';

const PREFIX = 'study.chapterDraft:';

export interface KeptDraft {
    username: string;
    /** The chapter the author was editing. */
    title: string;
    /** Text from `CourseEditor.takeDraft`. */
    draft: string;
}

const keyOf = (ref: CourseRef) => `${PREFIX}${ref.type}/${ref.id}`;

export function keepDraft(ref: CourseRef, kept: KeptDraft) {
    try {
        sessionStorage.setItem(keyOf(ref), JSON.stringify(kept));
    } catch {
        // Storage can be full or disabled. The browser still warns before a reload.
    }
}

export function forgetDraft(ref: CourseRef) {
    try {
        sessionStorage.removeItem(keyOf(ref));
    } catch {
        // The browser may block access to sessionStorage.
    }
}

/** Find this user's edits to the course. Delete any that another user left in the tab. */
export function findDraft(username: string | undefined, ref: CourseRef): KeptDraft | undefined {
    if (!username) return undefined;
    try {
        const keys = Array.from({ length: sessionStorage.length }, (_, i) => sessionStorage.key(i));
        let found: KeptDraft | undefined;
        for (const key of keys) {
            if (!key?.startsWith(PREFIX)) continue;
            const kept = JSON.parse(sessionStorage.getItem(key) ?? 'null') as KeptDraft | null;
            if (kept?.username !== username) sessionStorage.removeItem(key);
            else if (key === keyOf(ref)) found = kept;
        }
        return found;
    } catch {
        return undefined;
    }
}
