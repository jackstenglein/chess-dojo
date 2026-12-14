/**
 * Store the description and mode settings of every section in one `StudySectionSettings` tag. The
 * API drops JSON fields it doesn't know but preserves PGN tags, so one game of the course carries
 * a versioned map keyed by section ID. `readCourse` removes the tag from the items it returns.
 */
import { Course, isNonblankCourseText } from '@/database/course';
import { z } from 'zod';
import { escapeText, ITEM_TAGS, readTags, unescapeText, writeTags } from './itemPgn';
import {
    CourseOrder,
    EditError,
    ITEM_MODES,
    SECTION_DESCRIPTION_LIMIT,
    SectionSettings,
} from './model';

const TAG = ITEM_TAGS.sections;
const VERSION = 1;

type SettingsMap = ReadonlyMap<string, SectionSettings>;

export interface StoredSectionSettings {
    /** Settings by section ID. Sections without settings have no entry. */
    settings: SettingsMap;
    /** The tag value a newer version of the editor wrote. Keep it and refuse section edits. */
    newer?: string;
}

interface Slot {
    pgns: string[];
    index: number;
}

/** Every game in reading order. */
function slots(course: Course): Slot[] {
    return (course.chapters ?? []).flatMap((chapter) =>
        (chapter?.modules ?? []).flatMap((module) => {
            const pgns = module?.pgns ?? [];
            return pgns.flatMap((pgn, index) =>
                isNonblankCourseText(pgn) ? [{ pgns, index }] : [],
            );
        }),
    );
}

function carriers(course: Course, tag: string): (Slot & { value: string })[] {
    return slots(course).flatMap((slot) => {
        const pgn = slot.pgns[slot.index];
        const value = pgn.includes(tag) ? readTags(pgn).get(tag) : undefined;
        return value === undefined ? [] : [{ ...slot, value }];
    });
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Normalize mode order and omit empty settings. */
export function mergeSectionSettings(
    current: SectionSettings | undefined,
    change: Partial<SectionSettings>,
): SectionSettings | undefined {
    const { description, defaultMode, offeredModes } = { ...current, ...change };
    const merged: SectionSettings = {};
    const text = description?.trim();
    if (text) merged.description = text;
    if (defaultMode) merged.defaultMode = defaultMode;
    if (offeredModes) {
        merged.offeredModes = ITEM_MODES.filter((mode) => offeredModes.includes(mode));
    }
    return Object.keys(merged).length ? merged : undefined;
}

/** Ignore values of the wrong type and unknown modes, as the item tags do. */
function decodeEntry(entry: unknown): SectionSettings | undefined {
    if (!isRecord(entry)) return undefined;
    const { d, m, o } = entry;
    const names = typeof o === 'string' ? o.split(',') : [];
    const offeredModes = ITEM_MODES.filter((mode) => names.includes(mode));
    return mergeSectionSettings(undefined, {
        description: typeof d === 'string' ? d.slice(0, SECTION_DESCRIPTION_LIMIT) : undefined,
        defaultMode: ITEM_MODES.find((mode) => mode === m),
        // Only an empty string means that no other mode is offered.
        offeredModes: offeredModes.length || o === '' ? offeredModes : undefined,
    });
}

function decode(value: string): SettingsMap | 'newer' | undefined {
    let data: unknown;
    try {
        data = JSON.parse(unescapeText(value));
    } catch {
        return undefined;
    }
    if (!isRecord(data)) return undefined;
    if (typeof data.v === 'number' && data.v > VERSION) return 'newer';
    if (data.v !== VERSION || !isRecord(data.s)) return undefined;
    return new Map(
        Object.entries(data.s).flatMap(([id, entry]) => {
            const settings = decodeEntry(entry);
            return settings ? [[id, settings] as const] : [];
        }),
    );
}

/** Sort by section ID, so reordering sections leaves the tag unchanged. */
function encode(settings: SettingsMap): string {
    const entries = [...settings]
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([id, { description, defaultMode, offeredModes }]) => {
            const entry = { d: description, m: defaultMode, o: offeredModes?.join(',') };
            return [id, entry] as const;
        });
    return escapeText(JSON.stringify({ v: VERSION, s: Object.fromEntries(entries) }));
}

/** Read the first valid tag. The admin form can duplicate the game that carries it. */
export function readSectionSettings(course: Course): StoredSectionSettings {
    for (const { value } of carriers(course, TAG)) {
        const decoded = decode(value);
        if (decoded === 'newer') return { settings: new Map(), newer: value };
        if (decoded) return { settings: decoded };
    }
    return { settings: new Map() };
}

/**
 * Keep the settings tag on its original game or move it to the first remaining game.
 * A course without games cannot store settings.
 *
 * @param stored The result of `readSectionSettings` before the edit.
 */
export function writeSectionSettings(
    course: Course,
    stored: StoredSectionSettings,
    next: SettingsMap,
): void {
    const held = carriers(course, TAG);
    const kept = held.find(({ value }) => decode(value)) ?? held.at(0);
    const { newer } = stored;
    if (newer === undefined && held.length <= 1) {
        const current = kept && decode(kept.value);
        if (encode(current instanceof Map ? current : new Map()) === encode(next)) return;
    }
    storeTag(course, TAG, held, kept, newer ?? (next.size ? encode(next) : null));
}

function storeTag(
    course: Course,
    tag: string,
    held: Slot[],
    kept: Slot | undefined,
    value: string | null,
) {
    const target = kept ?? slots(course).at(0);
    if (!target) return false;
    const put = ({ pgns, index }: Slot, value: string | null) => {
        pgns[index] = writeTags(pgns[index], { [tag]: value });
    };
    for (const other of held) if (other !== target) put(other, null);
    put(target, value);
    return true;
}

// Keep the order separate so changing section settings never rewrites another editor's order.
const ORDER_TAG = ITEM_TAGS.order;
const orderSchema = z.strictObject({
    v: z.literal(1),
    c: z.array(z.string()),
    s: z.array(z.tuple([z.string()], z.string())),
});

interface StoredOrder {
    value: string;
    order?: CourseOrder;
}

export function readCourseOrder(course: Course): StoredOrder | undefined {
    const held = carriers(course, ORDER_TAG);
    for (const { value } of held) {
        try {
            const { c, s } = orderSchema.parse(JSON.parse(unescapeText(value)));
            return {
                value,
                order: { courses: c, sections: s.map(([id, ...items]) => ({ id, items })) },
            };
        } catch {
            // A pasted duplicate can precede the valid tag.
        }
    }
    return held[0] && { value: held[0].value };
}

/** Move the order tag if its game disappears. Preserve unreadable and newer versions. */
export function writeCourseOrder(
    course: Course,
    stored?: StoredOrder,
    next?: CourseOrder,
): EditError | undefined {
    if (!stored && !next) return;
    // A course may also be assigned in another task. Never replace that task's order.
    if (
        next &&
        (next.courses[0] !== `${course.type}/${course.id}` ||
            (stored &&
                (stored.order?.courses.length !== next.courses.length ||
                    stored.order.courses.some((ref, index) => ref !== next.courses[index]))))
    ) {
        return {
            kind: 'invalid',
            reason: 'orderChanged',
            message: 'Cannot replace an unrelated or unreadable course order.',
        };
    }
    const value = next
        ? escapeText(
              JSON.stringify({
                  v: 1,
                  c: next.courses,
                  s: next.sections.map(({ id, items }) => [id, ...items]),
              }),
          )
        : stored?.value;
    if (value === undefined) return;
    const held = carriers(course, ORDER_TAG);
    if (held.length === 1 && held[0].value === value) return;
    if (!storeTag(course, ORDER_TAG, held, held[0], value)) {
        return {
            kind: 'invalid',
            reason: 'orderEmpty',
            message: 'No game is available to store the reading order.',
        };
    }
}

/** The game without the metadata it carries for the course. */
export function withoutCourseSettings(pgn: string): string {
    return pgn.includes(TAG) || pgn.includes(ORDER_TAG)
        ? writeTags(pgn, { [TAG]: null, [ORDER_TAG]: null })
        : pgn;
}
