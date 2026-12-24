import { User } from '@/database/user';
import { CourseEditor, CourseRef } from '../courseEditor';

/**
 * Manage needs the original session until the first save. Reuse it on return while the
 * author still has unsaved edits.
 */
const handed = new Map<string, { editor: CourseEditor; username?: string }>();

const keyOf = (ref: CourseRef) => `${ref.type}/${ref.id}`;

export function handOver(editor: CourseEditor) {
    const { family } = editor.getState().outline;
    // Personal course IDs end in a dot and a generated suffix that cannot contain a dot.
    const username =
        family === 'personal' ? editor.ref.id.slice(0, editor.ref.id.lastIndexOf('.')) : undefined;
    handed.set(keyOf(editor.ref), { editor, username });
}

export function handedOver(ref: CourseRef, user: User): CourseEditor | undefined {
    const entry = handed.get(keyOf(ref));
    if (!entry || (entry.username ? entry.username !== user.username : !user.isAdmin)) return;
    const { stored, save } = entry.editor.getState();
    if (stored && save.status === 'saved') {
        retire(entry.editor);
        return;
    }
    entry.username = user.username;
    return entry.editor;
}

export function retire(editor: CourseEditor) {
    if (handed.get(keyOf(editor.ref))?.editor === editor) handed.delete(keyOf(editor.ref));
}
