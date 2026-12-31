/**
 * Store unsaved edits with the course version they started from. After a reload, the editor
 * can detect conflicts with changes another author saved in the meantime.
 */
import { Course } from '@/database/course';
import { PendingOp } from './courseDoc';
import { CourseRef } from './model';

export interface UnsavedDraft {
    /** The server version the edits apply to. */
    base: Course;
    pending: PendingOp[];
    /** True if the server may have stored these edits without confirming them. */
    doubt: boolean;
}

interface PackedDraft {
    version: 1;
    base: Course;
    /** JSON drops keys set to `undefined`, which clear a setting. List those keys separately. */
    edits: { op: PendingOp; cleared?: string[] }[];
    doubt: boolean;
}

export function packDraft({ base, pending, doubt }: UnsavedDraft): string {
    const packed: PackedDraft = {
        version: 1,
        base,
        edits: pending.map((op) => {
            const cleared =
                'settings' in op
                    ? Object.entries(op.settings).flatMap(([name, value]) =>
                          value === undefined ? [name] : [],
                      )
                    : [];
            return cleared.length ? { op, cleared } : { op };
        }),
        doubt,
    };
    return JSON.stringify(packed);
}

/** Return undefined for text that is not a draft of this course. */
export function unpackDraft(text: string, ref: CourseRef): UnsavedDraft | undefined {
    let packed: Partial<PackedDraft> | null;
    try {
        packed = JSON.parse(text) as Partial<PackedDraft> | null;
    } catch {
        return undefined;
    }
    if (
        packed?.version !== 1 ||
        packed.base?.type !== ref.type ||
        packed.base.id !== ref.id ||
        !Array.isArray(packed.edits) ||
        !packed.edits.length
    ) {
        return undefined;
    }
    return {
        base: packed.base,
        pending: packed.edits.map(({ op, cleared }) =>
            cleared && 'settings' in op
                ? {
                      ...op,
                      settings: {
                          ...op.settings,
                          ...Object.fromEntries(cleared.map((name) => [name, undefined])),
                      },
                  }
                : op,
        ),
        doubt: packed.doubt === true,
    };
}
