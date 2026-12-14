/**
 * The reader and editor share the outline from `readCourse`. Edits copy the stored course
 * so videos, sparring positions and fields unknown to the editor survive a save.
 */
import {
    Chapter,
    Coach,
    countCourseMilestones,
    Course,
    CourseModule,
    CourseModuleType,
    CourseStatus,
    isNonblankCourseText,
} from '@/database/course';
import {
    defaultCourseAbout,
    invalidCourseAboutField,
    normalizeCourseAbout,
    type CourseAbout,
    type CourseAboutKey,
} from '@jackstenglein/chess-dojo-common/src/database/course';
import deepEqual from 'deep-equal';
import { placementChanged, possiblyMovedChapters } from './chapterPlacement';
import { familyOf } from './families';
import {
    ITEM_TAGS,
    itemTagPatch,
    milestoneTagPatch,
    PlanDefaults,
    readItemFacts,
    readTags,
    resolvePlan,
    TagPatch,
    takeBoardPgn,
    writeTags,
} from './itemPgn';
import {
    ApplyResult,
    COURSE_KINDS,
    CourseOutline,
    CourseRef,
    EditError,
    EditOp,
    ImportOptions,
    ImportPlanError,
    ImportPreview,
    ImportSection,
    ITEM_MODES,
    ItemId,
    ItemMode,
    ItemSettings,
    ItemView,
    MILESTONE_TEXT_LIMIT,
    MilestoneText,
    NewGame,
    OFFERED_MODES,
    Placement,
    RebaseReport,
    SECTION_DESCRIPTION_LIMIT,
    SectionId,
    SectionSettings,
    Side,
    TooLarge,
} from './model';
import {
    mergeSectionSettings,
    readCourseOrder,
    readSectionSettings,
    StoredSectionSettings,
    withoutCourseSettings,
    writeCourseOrder,
    writeSectionSettings,
} from './sectionSettings';

declare const adopted: unique symbol;

/**
 * `adopt` records each item's ID, title and any required side in its PGN. It also gives every
 * chapter at least one module with an ID. `applyOp` requires this type so that moving an item
 * cannot change its identity.
 */
export type AdoptedCourse = Course & { readonly [adopted]: true };

/** Allow for estimation error below DynamoDB's 409,600-byte limit. */
export const COURSE_BYTE_LIMIT = 400_000;

/** The admin form allows PGN lists for these module types. */
const PGN_MODULE_TYPES: readonly string[] = [
    CourseModuleType.PgnViewer,
    CourseModuleType.ModelGames,
    CourseModuleType.Exercises,
];

/** Keep the reader's key format so existing marks and copies still match. */
export function itemKey(ref: CourseRef, id: ItemId): string {
    return `course:${ref.type}/${ref.id}/${id}`;
}

interface Located {
    chapter: number;
    module: number;
    /** Index in `module.pgns`. */
    index: number;
    pgn: string;
    id: ItemId;
    title: string;
    settings: ItemSettings;
    milestone?: MilestoneText;
    /**
     * Items inherit the section's mode, then the course's. Only unkeyed items inherit
     * the module's board orientation. A keyed item keeps its side when moved.
     */
    defaults: PlanDefaults;
    /** True for the first item with this StudyKey. Adoption tags the others. */
    selfDescribing: boolean;
}

/**
 * Reserve each valid StudyKey for its first occurrence across the course. For untagged
 * games and duplicates, legacy IDs use the module key and the index among nonblank PGNs.
 * Once `itemsKeyed` is set, use the PGN hash instead of the index so admin insertions cannot
 * inherit a different game's marks. Append `~2`, `~3` and so on to resolve collisions.
 *
 * A missing StudyTitle on a keyed item means an empty title, even after a move. Other
 * items inherit the module or chapter name and a number for multi-game modules.
 */
function walk(course: Course): Located[] {
    const courseMode = parseMode(course.defaultMode);
    const sections = settingsBySection(course);
    const keyed = course.itemsKeyed === true;
    const found = (course.chapters ?? []).flatMap((chapter, c) =>
        (chapter?.modules ?? []).flatMap((module, m) => {
            if (!module) return [];
            const entries = (module.pgns ?? []).flatMap((pgn, index) =>
                isNonblankCourseText(pgn) ? [{ pgn, index, facts: readItemFacts(pgn) }] : [],
            );
            const base = module.name || chapter.name;
            const orientation: Side = module.boardOrientation === 'black' ? 'black' : 'white';
            return entries.map((entry, n) => ({
                ...entry,
                chapter: c,
                module: m,
                n,
                moduleKey: module.id || `c${c}-m${m}`,
                orientation,
                positionalTitle: entries.length > 1 ? `${base} ${n + 1}` : base,
            }));
        }),
    );

    const taken = new Set<string>();
    const owners = found.map(({ facts }) => {
        if (facts.id === undefined || taken.has(facts.id)) return false;
        taken.add(facts.id);
        return true;
    });
    return found.map((entry, i): Located => {
        let id = entry.facts.id;
        const selfDescribing = owners[i];
        if (!selfDescribing || id === undefined) {
            const wanted = keyed
                ? `${entry.moduleKey}/x${fnv1a(entry.pgn)}`
                : `${entry.moduleKey}/${entry.n}`;
            let candidate = wanted;
            for (let k = 2; taken.has(candidate); k++) candidate = `${wanted}~${k}`;
            taken.add(candidate);
            id = candidate as ItemId;
        }
        const defaultMode = sections[entry.chapter]?.defaultMode ?? courseMode;
        return {
            chapter: entry.chapter,
            module: entry.module,
            index: entry.index,
            pgn: entry.pgn,
            id,
            title: entry.facts.title ?? (selfDescribing ? '' : entry.positionalTitle),
            settings: {
                mode: entry.facts.mode,
                side: entry.facts.side,
                ...(entry.facts.offeredModes && { offeredModes: entry.facts.offeredModes }),
            },
            milestone: entry.facts.milestone,
            defaults: selfDescribing
                ? { mode: defaultMode }
                : { mode: defaultMode, orientation: entry.orientation },
            selfDescribing,
        };
    });
}

/**
 * Adopt in memory on open or after accepting the server version. The first save
 * persists the tags. Repeating adoption leaves the course unchanged.
 *
 * Store inferred IDs, titles and any required side in each PGN so moves preserve reading
 * progress and working copies. Give each chapter a module ID for its section.
 * Keep non-string entries and preserve blank strings in EXERCISES modules because progress
 * depends on PGN indexes.
 *
 * A missing Dojo status means published on read but draft on write. Set PUBLISHED explicitly.
 */
export function adopt(course: Course): AdoptedCourse {
    const next = structuredClone(course);
    if (next.about) next.about = normalizeCourseAbout(next.about);
    next.itemsKeyed = true;
    if (!next.status && familyOf(next.type) === 'dojo') next.status = CourseStatus.Published;
    for (const item of walk(course)) {
        if (item.selfDescribing) continue;
        const pgns = next.chapters?.[item.chapter]?.modules[item.module]?.pgns;
        if (pgns) pgns[item.index] = adoptedPgn(item);
    }

    const chapters = (next.chapters ?? []).filter(Boolean);
    const moduleIds = new Set(
        chapters.flatMap((chapter) => (chapter.modules ?? []).flatMap((m) => m?.id || [])),
    );
    let unnamed = 0;
    for (const chapter of chapters) {
        for (const held of chapter.modules ?? []) {
            if (held?.type !== CourseModuleType.Exercises && held?.pgns?.some(isBlank)) {
                held.pgns = held.pgns.filter((pgn) => !isBlank(pgn));
            }
        }
        if ((chapter.modules ?? []).some((m) => m?.id)) continue;
        // Keep section IDs stable across rebases even when the PGNs change.
        const wanted = `c${unnamed++}-${fnv1a(chapter.name ?? '')}`;
        let stamp = wanted;
        for (let k = 2; moduleIds.has(stamp); k++) stamp = `${wanted}~${k}`;
        moduleIds.add(stamp);
        const first = chapter.modules?.find((m) => m);
        if (first) first.id = stamp;
        else chapter.modules = [...(chapter.modules ?? []), pgnModule(stamp, '')];
    }
    return next as AdoptedCourse;
}

function adoptedPgn(item: Located): string {
    if (item.selfDescribing) return item.pgn;
    const patch = itemTagPatch({ id: item.id, title: item.title });
    if (item.settings.side === 'auto') {
        const side = freezeLegacySide(
            resolvePlan(item.pgn, item.defaults).mode,
            item.defaults.orientation,
            sideToMove(item.pgn),
        );
        if (side) Object.assign(patch, itemTagPatch({ side }));
    }
    return writeTags(item.pgn, patch);
}

function isBlank(pgn: unknown): boolean {
    return typeof pgn === 'string' && pgn.trim() === '';
}

/**
 * Preserve the legacy board orientation after a move. Before adoption, Read and Book use the
 * module's `boardOrientation`, which defaults to White. After adoption, `resolvePlan` uses the
 * starting side to move unless StudySide overrides it. Save the orientation only if those sides
 * differ.
 *
 * Solve and Lesson already use the side to move. Memorize defaults to White. These modes need no
 * override.
 *
 * @param legacyMode The item's mode before adoption, including any course default.
 */
function freezeLegacySide(
    legacyMode: ItemMode,
    moduleOrientation: Side | undefined,
    sideToMove: Side,
): Side | undefined {
    const orientation = moduleOrientation ?? 'white';
    return (legacyMode === 'read' || legacyMode === 'book') && orientation !== sideToMove
        ? orientation
        : undefined;
}

function sideToMove(pgn: string): Side {
    return readTags(pgn).get('FEN')?.split(' ')[1] === 'b' ? 'black' : 'white';
}

function sectionMilestone(chapter: Chapter): MilestoneText | undefined {
    if (!chapter.milestoneDescription && !chapter.milestoneTasks) return undefined;
    return { description: chapter.milestoneDescription ?? '', tasks: chapter.milestoneTasks ?? '' };
}

function milestoneMode(course: Course) {
    return course.milestoneMode === 'section' || course.milestoneMode === 'chapter'
        ? course.milestoneMode
        : undefined;
}

function parseMode(value: unknown): ItemMode | undefined {
    return ITEM_MODES.find((mode) => mode === value);
}

/**
 * Build the same outline for the reader and editor. Keep section settings and course order
 * out of the PGNs that boards, copies and exports receive.
 */
export function readCourse(stored: Course): CourseOutline {
    const ref = { type: stored.type, id: stored.id };
    const offeredModes = stored.offeredModes;
    const located = walk(stored);
    const ids = sectionIds(stored);
    const sections = settingsBySection(stored);
    const view = (item: Located): ItemView => {
        const sectionOfferedModes = sections[item.chapter]?.offeredModes;
        const sectionDefaultMode = sections[item.chapter]?.defaultMode;
        return {
            id: item.id,
            key: itemKey(ref, item.id),
            milestone: item.milestone,
            title: item.title,
            settings: item.settings,
            ...(sectionOfferedModes && { sectionOfferedModes }),
            ...(sectionDefaultMode && { sectionDefaultMode }),
            plan: resolvePlan(item.pgn, item.defaults),
            pgn: withoutCourseSettings(item.pgn),
        };
    };
    return {
        ref,
        order: readCourseOrder(stored)?.order,
        family: familyOf(stored.type),
        owner: stored.owner,
        coverUrl: stored.coverUrl,
        ...(stored.description && { description: stored.description }),
        settings: {
            about: normalizeCourseAbout(stored.about),
            name: stored.name,
            kind: COURSE_KINDS.find((kind) => kind === stored.kind),
            defaultMode: parseMode(stored.defaultMode),
            offeredModes: Array.isArray(offeredModes)
                ? OFFERED_MODES.filter((mode) => offeredModes.includes(mode))
                : undefined,
            milestoneMode: milestoneMode(stored),
            audience: stored.status === CourseStatus.Draft ? 'editors' : 'members',
            allowExport: stored.allowExport ?? false,
        },
        sections: (stored.chapters ?? []).flatMap((chapter, c) =>
            chapter
                ? [
                      {
                          id: ids[c],
                          name: chapter.name,
                          items: located.filter((item) => item.chapter === c).map(view),
                          locked: isLocked(chapter),
                          milestone: sectionMilestone(chapter),
                          ...sections[c],
                      },
                  ]
                : [],
        ),
        size: { bytes: storedBytes(stored), limit: COURSE_BYTE_LIMIT },
    };
}

/**
 * Protect content the editor hides when deleting a chapter. This includes exercises and modules
 * without PGNs that contain videos, positions or text.
 */
function isLocked(chapter: Chapter): boolean {
    return (
        holdsExercises(chapter) ||
        (chapter.modules ?? []).some(
            (module) =>
                !!module &&
                !(module.pgns ?? []).some(isNonblankCourseText) &&
                ((module.videoUrls ?? []).some(isNonblankCourseText) ||
                    (module.positions?.length ?? 0) > 0 ||
                    !!module.description?.trim() ||
                    !!module.postscript?.trim()),
        )
    );
}

/**
 * The course viewer tracks exercise progress by index in `pgns`. Adding, moving or deleting an
 * item in a chapter with an EXERCISES module could shift those indexes.
 */
function holdsExercises(chapter: Chapter): boolean {
    return (chapter.modules ?? []).some((module) => module?.type === CourseModuleType.Exercises);
}

/**
 * Use the first available module ID in each chapter. Before adoption, chapters without module IDs
 * use `c{index}`. Append `~2` to the first duplicate.
 */
function sectionIds(course: Course): SectionId[] {
    const taken = new Set<string>();
    return (course.chapters ?? []).map((chapter, c) => {
        const wanted = (chapter?.modules ?? []).find((m) => m?.id)?.id ?? `c${c}`;
        let id = wanted;
        for (let k = 2; taken.has(id); k++) id = `${wanted}~${k}`;
        taken.add(id);
        return id as SectionId;
    });
}

/** The stored settings of each section, by chapter index. */
function settingsBySection(course: Course): (SectionSettings | undefined)[] {
    const { settings } = readSectionSettings(course);
    return settings.size ? sectionIds(course).map((id) => settings.get(id)) : [];
}

function settingsAt(course: Course, section: SectionId): SectionSettings | undefined {
    return settingsBySection(course)[sectionIds(course).indexOf(section)];
}

type MoveItems = Extract<EditOp, { type: 'moveItems' }> & { moduleId: string };

/**
 * Assign storage IDs before replay so an edit keeps its IDs on newer course versions. Only the
 * session's board binding can create a `boardEdit` with the open item's rendered PGN.
 */
export type LoggedOp =
    | Exclude<EditOp, { type: 'addSection' | 'addItems' | 'moveItems' | 'deleteSection' }>
    | (Extract<EditOp, { type: 'addSection' }> & { moduleId: string })
    | (Extract<EditOp, { type: 'addItems' }> & { ids: ItemId[]; moduleId: string })
    | MoveItems
    | (Extract<EditOp, { type: 'deleteSection' }> & {
          expected: Chapter | undefined;
          expectedSettings?: SectionSettings;
      })
    | { type: 'boardEdit'; item: ItemId; pgn: string };

// The targets resolve independently, but one placement moves them together between modules.
export type PendingOp =
    | Exclude<LoggedOp, { type: 'deleteItems' }>
    | { type: 'deleteItem'; item: ItemId; expected: string }
    | { type: 'moveGroup'; moves: MoveItems[] };

/**
 * Assign IDs once per operation. Item IDs contain ten lowercase letters or digits. Positional keys
 * contain `/`, so the two formats cannot collide.
 *
 * Keep the generated `moduleId` unchanged. `addSection` uses it as the section ID. `addItems` and
 * `moveItems` use it only if the destination has no module that accepts PGNs.
 *
 * For a section deletion, keep the entire chapter from the immutable draft the author saw, along
 * with its settings, which another chapter's game can store.
 */
export function sealOp(
    op: EditOp,
    mint: { itemId(): ItemId; moduleId(): string },
    course: Course,
): LoggedOp {
    switch (op.type) {
        case 'addSection':
        case 'moveItems':
            return { ...op, moduleId: mint.moduleId() };
        case 'addItems':
            return { ...op, ids: op.games.map(() => mint.itemId()), moduleId: mint.moduleId() };
        case 'deleteSection':
            return {
                ...op,
                expected: chapterAt(course, op.section),
                expectedSettings: settingsAt(course, op.section),
            };
        default:
            return op;
    }
}

function chapterAt(course: Course, section: SectionId): Chapter | undefined {
    return course.chapters?.[sectionIds(course).indexOf(section)];
}

/** Ignore course metadata because it can describe other chapters. */
function sameChapter(a: Chapter | undefined, b: Chapter | undefined): boolean {
    const bare = (chapter: Chapter | undefined) =>
        chapter && {
            ...chapter,
            // Stored courses can lack modules or PGNs, or hold null entries.
            modules: (chapter.modules as Chapter['modules'] | undefined)?.map((held) =>
                held?.pgns
                    ? {
                          ...held,
                          pgns: held.pgns.map((pgn) =>
                              typeof pgn === 'string' ? withoutCourseSettings(pgn) : pgn,
                          ),
                      }
                    : held,
            ),
        };
    return deepEqual(bare(a), bare(b), { strict: true });
}

function sameSettings(a: SectionSettings | undefined, b: SectionSettings | undefined): boolean {
    return deepEqual(a, b, { strict: true });
}

type Skipped = RebaseReport['skipped'][number];
interface Replay {
    course: AdoptedCourse;
    kept: PendingOp[];
    skipped: Skipped[];
}

function replayOne(course: AdoptedCourse, op: LoggedOp, shown: LoggedOp): Replay {
    const listed = listedOp(shown);
    const skipped = (error: Skipped['error']) => ({
        course,
        kept: [],
        skipped: [{ op: listed, error }],
    });
    if (op.type === 'deleteSection') {
        const chapter = chapterAt(course, op.section);
        if (!chapter) return skipped({ kind: 'missingSection', section: op.section });
        if (
            !sameChapter(chapter, op.expected) ||
            !sameSettings(settingsAt(course, op.section), op.expectedSettings)
        )
            return skipped({ kind: 'sectionChanged', section: op.section });
    }
    const result = applyOp(course, op);
    if (!result.ok) return skipped(result.error);
    return { course: result.course, kept: result.effects, skipped: [] };
}

type Identify = (id: ItemId, current: Map<ItemId, Located>) => ItemId | undefined;
type ChangedDelete = (id: ItemId, target: Located, expected: string) => Located | undefined;
type FieldOverwrite = NonNullable<RebaseReport['overwrittenFields']>[number];

function overwrittenTags(mine: Located, latest: Located, merged: Located): FieldOverwrite[] {
    if (mine.pgn === latest.pgn || latest.pgn === merged.pgn) return [];
    // Adoption writes the inferred title and side into a legacy game's PGN.
    const original = readItemFacts(latest.selfDescribing ? adoptedPgn(mine) : mine.pgn);
    const stored = readItemFacts(latest.pgn);
    const saved = latest.selfDescribing ? stored : readItemFacts(adoptedPgn(latest));
    const result = readItemFacts(merged.pgn);
    const lost = (field: 'title' | 'mode' | 'side' | 'offeredModes') =>
        !deepEqual(original[field], stored[field], { strict: true }) &&
        !deepEqual(saved[field], result[field], { strict: true });
    // The notice has one label for both reading mode settings.
    return (['title', 'mode', 'side'] as const)
        .filter((field) => lost(field) || (field === 'mode' && lost('offeredModes')))
        .map((field) => ({ item: latest.id, field, title: latest.title }));
}

/** Resolves each target against this version and keeps only effects that actually applied. */
export function replayOp(
    course: AdoptedCourse,
    op: PendingOp,
    identify: Identify = (id) => id,
    changedDelete?: ChangedDelete,
): Replay {
    const current = new Map(walk(course).map((item) => [item.id, item]));
    const skipped: Skipped[] = [];
    function resolve<T extends LoggedOp>(entry: T): T | undefined {
        const ids = new Map<ItemId, ItemId>();
        for (const id of namedItems(entry)) {
            const matched = identify(id, current);
            if (matched === undefined) {
                skipped.push({
                    op: listedOp(entry),
                    error: { kind: 'unidentifiedItem', item: id },
                });
                return undefined;
            }
            if (matched !== id) ids.set(id, matched);
        }
        return ids.size ? renameItems(entry, ids) : entry;
    }
    if (op.type === 'deleteItem') {
        const shown = { type: 'deleteItems', items: [op.item] } satisfies EditOp;
        const resolved = resolve(shown);
        if (!resolved) return { course, kept: [], skipped };
        const target = current.get(resolved.items[0]);
        if (!target) return { course, kept: [], skipped };
        const changed = changedDelete?.(op.item, target, op.expected);
        if (changed) {
            skipped.push({
                op: shown,
                error: { kind: 'itemChanged', item: target.id, title: changed.title },
            });
            return { course, kept: [], skipped };
        }
        return replayOne(course, resolved, shown);
    }
    if (op.type !== 'moveGroup') {
        const resolved = resolve(op);
        return resolved ? replayOne(course, resolved, op) : { course, kept: [], skipped };
    }
    const moves: MoveItems[] = [];
    const chapters = course.chapters ?? [];
    const sections = sectionIds(course);
    for (const move of op.moves) {
        const resolved = resolve(move);
        if (!resolved) continue;
        const target = current.get(resolved.items[0]);
        if (!target) {
            skipped.push({
                op: listedOp(move),
                error: { kind: 'missingItem', item: move.items[0] },
            });
        } else if (holdsExercises(chapters[target.chapter])) {
            skipped.push({
                op: listedOp(move),
                error: { kind: 'sectionLocked', section: sections[target.chapter] },
            });
        } else {
            moves.push(resolved);
        }
    }
    if (!moves.length) return { course, kept: [], skipped };
    const result = applyOp(course, { ...moves[0], items: moves.map((move) => move.items[0]) });
    if (!result.ok) {
        for (const move of moves) skipped.push({ op: listedOp(move), error: result.error });
        return { course, kept: [], skipped };
    }
    return { course: result.course, kept: result.effects, skipped };
}

/** Omit board PGNs and deletion snapshots from reports. */
function listedOp(op: LoggedOp): Skipped['op'] {
    switch (op.type) {
        case 'boardEdit':
            return { type: op.type, item: op.item };
        case 'deleteSection':
            return { type: op.type, section: op.section };
        default:
            return op;
    }
}

type Created = Extract<ApplyResult, { ok: true }>['created'];
type Edit = { ok: true; created: Created; effects: PendingOp[] } | { ok: false; error: EditError };

function applied(op: PendingOp, created: Created = { items: [] }): Edit {
    return { ok: true, created, effects: [op] };
}

/**
 * Apply an edit to a copy. Replaying the same edit must not duplicate sections or items.
 * Ignore missing targets if some remain. Deleting an absent item or section succeeds.
 *
 * Insert before the anchor in its module or append after the section's last item. Use the
 * first compatible module in an empty section or create a PGN_VIEWER. Keep empty modules
 * because the admin form uses them and their IDs identify sections.
 *
 * A move preserves reading order. If the selection includes the anchor, use the next
 * unmoved item. If another editor removed the anchor, append only incoming items so replay
 * leaves the destination's existing items in place.
 *
 * Exercise progress depends on PGN indexes. Sections with exercises allow renames and
 * settings changes but block additions, moves and deletions. Section settings stay with
 * their section even if the game carrying them moves or disappears.
 */
export function applyOp(
    course: AdoptedCourse,
    op: LoggedOp,
):
    | { ok: true; course: AdoptedCourse; created: Created; effects: PendingOp[] }
    | { ok: false; error: EditError } {
    const draft = structuredClone(course) as Course;
    const sections = holdSettings(draft);
    const order = readCourseOrder(draft);
    const result = edit(draft, op, sections);
    if (!result.ok) return result;
    storeSettings(draft, sections);
    const orderError = writeCourseOrder(
        draft,
        order,
        op.type === 'setCourseOrder' ? op.order : undefined,
    );
    if (orderError) return { ok: false, error: orderError };
    return { ...result, course: draft as AdoptedCourse };
}

interface HeldSettings {
    stored: StoredSectionSettings;
    /** Keyed by the chapter itself, because repeated module IDs make section IDs depend on order. */
    byChapter: Map<Chapter, SectionSettings>;
}

function holdSettings(draft: Course): HeldSettings {
    const stored = readSectionSettings(draft);
    const byChapter = new Map<Chapter, SectionSettings>();
    if (stored.settings.size) {
        const ids = sectionIds(draft);
        for (const [c, chapter] of (draft.chapters ?? []).entries()) {
            const settings = stored.settings.get(ids[c]);
            if (chapter && settings) byChapter.set(chapter, settings);
        }
    }
    return { stored, byChapter };
}

function storeSettings(draft: Course, { stored, byChapter }: HeldSettings) {
    const next = new Map<string, SectionSettings>();
    if (byChapter.size) {
        const ids = sectionIds(draft);
        for (const [c, chapter] of (draft.chapters ?? []).entries()) {
            const settings = byChapter.get(chapter);
            if (settings) next.set(ids[c], settings);
        }
    }
    writeSectionSettings(draft, stored, next);
}

function aboutFields(course: Course) {
    return normalizeCourseAbout(course.about) ?? defaultCourseAbout();
}

/** Applies `op` to `draft` and the settings of its sections in place. */
function edit(draft: Course, op: LoggedOp, sections: HeldSettings): Edit {
    const tooLong = (text?: Partial<MilestoneText>) =>
        (text?.description?.length ?? 0) > MILESTONE_TEXT_LIMIT ||
        (text?.tasks?.length ?? 0) > MILESTONE_TEXT_LIMIT;
    if (
        ('milestone' in op && tooLong(op.milestone)) ||
        (op.type === 'addItems' && op.games.some((game) => tooLong(game.milestone)))
    ) {
        return {
            ok: false,
            error: {
                kind: 'invalid',
                message: `Milestone text can have at most ${MILESTONE_TEXT_LIMIT} characters per field.`,
            },
        };
    }
    const chapters = draft.chapters ?? [];
    const ids = sectionIds(draft);
    const chapterOf = (section: SectionId): Chapter | undefined =>
        chapters[ids.indexOf(section)] ?? undefined;
    const located = new Map(walk(draft).map((item) => [item.id as string, item]));
    const present = (items: ItemId[]) =>
        [...new Set(items)].flatMap((item) => located.get(item) ?? []);
    const pgnsAt = (item: Located) => chapters[item.chapter].modules[item.module].pgns ?? [];
    const lockedBy = (held: Located[]): Edit | undefined => {
        const c = held.find((item) => holdsExercises(chapters[item.chapter]))?.chapter;
        return c === undefined ? undefined : sectionLocked(ids[c]);
    };

    switch (op.type) {
        case 'setCourseOrder':
            return applied(op);
        case 'setCourseSettings': {
            const { settings } = op;
            if (settings.name !== undefined) draft.name = settings.name;
            if (settings.allowExport !== undefined) draft.allowExport = settings.allowExport;
            if (settings.audience === 'editors') draft.status = CourseStatus.Draft;
            if (settings.audience === 'members' && draft.status === CourseStatus.Draft) {
                draft.status = CourseStatus.Published;
            }
            if ('milestoneMode' in settings) {
                if (settings.milestoneMode && settings.milestoneMode !== 'off')
                    draft.milestoneMode = settings.milestoneMode;
                else delete draft.milestoneMode;
            }
            if ('defaultMode' in settings) {
                if (settings.defaultMode) draft.defaultMode = settings.defaultMode;
                else delete draft.defaultMode;
            }
            if ('offeredModes' in settings) {
                if (settings.offeredModes) draft.offeredModes = [...settings.offeredModes];
                else delete draft.offeredModes;
            }
            if ('kind' in settings) {
                if (settings.kind) draft.kind = settings.kind;
                else delete draft.kind;
            }
            return applied(op);
        }
        case 'setCourseAboutField':
        case 'setCourseAboutOrder': {
            const fields = aboutFields(draft);
            const next =
                op.type === 'setCourseAboutField'
                    ? fields.map((field) => (field.key === op.field.key ? op.field : field))
                    : op.keys.flatMap((key) => fields.find((field) => field.key === key) ?? []);
            const invalid =
                next.length !== fields.length ? 'fields' : invalidCourseAboutField(next);
            if (invalid) {
                return {
                    ok: false,
                    error: { kind: 'invalid', message: `Invalid course guide field: ${invalid}` },
                };
            }
            // An empty array clears the guide on PUT. An omitted guide preserves it.
            draft.about = normalizeCourseAbout(next) ?? [];
            return applied(op);
        }
        case 'addSection': {
            const section = op.moduleId as SectionId;
            if (!chapters.some((chapter) => chapter.modules?.some((m) => m.id === op.moduleId))) {
                const before = op.before ? chapterOf(op.before) : undefined;
                const at = before ? chapters.indexOf(before) : chapters.length;
                chapters.splice(at, 0, { name: op.name, modules: [pgnModule(op.moduleId, '')] });
                draft.chapters = chapters;
            }
            return applied(op, { section, items: [] });
        }
        case 'setSectionMilestone': {
            const chapter = chapterOf(op.section);
            if (!chapter) return missingSection(op.section);
            if (op.milestone.description !== undefined)
                chapter.milestoneDescription = op.milestone.description;
            if (op.milestone.tasks !== undefined) chapter.milestoneTasks = op.milestone.tasks;
            return applied(op);
        }
        case 'setSectionSettings': {
            const chapter = chapterOf(op.section);
            if (!chapter) return missingSection(op.section);
            const { byChapter, stored } = sections;
            let refusal: string | undefined;
            if ((op.settings.description?.length ?? 0) > SECTION_DESCRIPTION_LIMIT) {
                refusal = `A section description can have at most ${SECTION_DESCRIPTION_LIMIT} characters.`;
            } else if (stored.newer !== undefined) {
                refusal = 'A newer version of the editor saved the section settings.';
            } else if (located.size === 0) {
                refusal = 'Section settings need a game in the course.';
            }
            if (refusal) return { ok: false, error: { kind: 'invalid', message: refusal } };
            const settings = mergeSectionSettings(byChapter.get(chapter), op.settings);
            if (settings) byChapter.set(chapter, settings);
            else byChapter.delete(chapter);
            return applied(op);
        }
        case 'renameSection': {
            const chapter = chapterOf(op.section);
            if (!chapter) return missingSection(op.section);
            chapter.name = op.name;
            return applied(op);
        }
        case 'moveSection': {
            const chapter = chapterOf(op.section);
            if (!chapter) return missingSection(op.section);
            const before = op.before ? chapterOf(op.before) : undefined;
            if (before === chapter) return applied(op);
            chapters.splice(chapters.indexOf(chapter), 1);
            chapters.splice(before ? chapters.indexOf(before) : chapters.length, 0, chapter);
            return applied(op);
        }
        case 'deleteSection': {
            const chapter = chapterOf(op.section);
            if (!chapter) return applied(op);
            if (isLocked(chapter)) return sectionLocked(op.section);
            chapters.splice(chapters.indexOf(chapter), 1);
            return applied(op);
        }
        case 'addItems': {
            if (op.ids.length !== op.games.length) {
                return {
                    ok: false,
                    error: { kind: 'invalid', message: 'Every game needs one id.' },
                };
            }
            const created = { items: op.ids };
            const fresh = op.games.flatMap((game, i) =>
                located.has(op.ids[i]) ? [] : [{ game, id: op.ids[i] }],
            );
            if (fresh.length === 0) return applied(op, created);
            const c = ids.indexOf(op.to.section);
            if (!chapters[c]) return missingSection(op.to.section);
            if (holdsExercises(chapters[c])) return sectionLocked(op.to.section);
            const inSection = [...located.values()].filter((item) => item.chapter === c);
            const anchor = inSection.find((item) => item.id === op.to.before);
            const first = anchor ? inSection.indexOf(anchor) : inSection.length;
            const pgns = fresh.map(({ game, id }, i) =>
                importedPgn(game, id, game.title || `${op.untitled} ${first + i + 1}`, op.defaults),
            );
            insert(draft, c, op.to.before, pgns, op.moduleId);
            return applied(op, created);
        }
        case 'moveItems': {
            const moving = present(op.items);
            if (moving.length === 0) return missingItems(op.items);
            const c = ids.indexOf(op.to.section);
            if (!chapters[c]) return missingSection(op.to.section);
            if (holdsExercises(chapters[c])) return sectionLocked(op.to.section);
            const refused = lockedBy(moving);
            if (refused) return refused;
            const moved = new Set<string>(moving.map((item) => item.id));
            const order = [...located.values()];
            const inSection = order.filter((item) => item.chapter === c);
            const from = inSection.findIndex((item) => item.id === op.to.before);
            let before = op.to.before;
            let carried = order.filter((item) => moved.has(item.id));
            if (before !== undefined && from < 0) {
                before = undefined;
                carried = carried.filter((item) => item.chapter !== c);
            } else if (before && moved.has(before)) {
                before = inSection.slice(from + 1).find((item) => !moved.has(item.id))?.id;
            }
            if (carried.length === 0) return { ok: true, created: { items: [] }, effects: [] };
            remove(draft, carried);
            insert(
                draft,
                c,
                before,
                carried.map((item) => item.pgn),
                op.moduleId,
            );
            return {
                ok: true,
                created: { items: [] },
                effects: [
                    {
                        type: 'moveGroup',
                        moves: carried.map(({ id }) => ({
                            ...op,
                            items: [id],
                            to: {
                                section: op.to.section,
                                before: from < 0 ? op.to.before : before,
                            },
                        })),
                    },
                ],
            };
        }
        case 'deleteItems': {
            const gone = present(op.items);
            const refused = lockedBy(gone);
            if (refused) return refused;
            remove(draft, gone);
            return {
                ok: true,
                created: { items: [] },
                effects: gone.map(({ id, pgn }) => ({
                    type: 'deleteItem',
                    item: id,
                    expected: pgn,
                })),
            };
        }
        case 'setItemMilestone': {
            const item = located.get(op.item);
            if (!item) return missingItems([op.item]);
            pgnsAt(item)[item.index] = writeTags(item.pgn, milestoneTagPatch(op.milestone));
            return applied(op);
        }
        case 'renameItem': {
            const item = located.get(op.item);
            if (!item) return missingItems([op.item]);
            pgnsAt(item)[item.index] = writeTags(item.pgn, itemTagPatch({ title: op.title }));
            return applied(op);
        }
        case 'setItemSettings': {
            const targets = present(op.items);
            if (targets.length === 0) return missingItems(op.items);
            for (const item of targets) {
                pgnsAt(item)[item.index] = writeTags(item.pgn, itemTagPatch(op.settings));
            }
            return {
                ok: true,
                created: { items: [] },
                effects: targets.map(({ id }) => ({ ...op, items: [id] })),
            };
        }
        case 'boardEdit': {
            const item = located.get(op.item);
            if (!item) return missingItems([op.item]);
            pgnsAt(item)[item.index] = takeBoardPgn(item.pgn, op.pgn);
            return applied(op);
        }
        default: {
            const unknown: never = op;
            throw new Error(`Unknown op ${JSON.stringify(unknown)}`);
        }
    }
}

function missingSection(section: SectionId): Edit {
    return { ok: false, error: { kind: 'missingSection', section } };
}

function sectionLocked(section: SectionId): Edit {
    return { ok: false, error: { kind: 'sectionLocked', section } };
}

function missingItems(items: ItemId[]): Edit {
    return items.length
        ? { ok: false, error: { kind: 'missingItem', item: items[0] } }
        : { ok: false, error: { kind: 'invalid', message: 'The op names no item.' } };
}

function remove(draft: Course, items: Located[]) {
    const byModule = new Map<CourseModule, Set<number>>();
    for (const item of items) {
        const holder = draft.chapters?.[item.chapter].modules[item.module];
        if (!holder) continue;
        const indexes = byModule.get(holder) ?? new Set<number>();
        byModule.set(holder, indexes.add(item.index));
    }
    for (const [holder, indexes] of byModule) {
        holder.pgns = (holder.pgns ?? []).filter((_, index) => !indexes.has(index));
    }
}

function insert(
    draft: Course,
    c: number,
    before: ItemId | undefined,
    pgns: string[],
    moduleId: string,
) {
    const chapter = (draft.chapters ?? [])[c];
    const inSection = walk(draft).filter((item) => item.chapter === c);
    const anchor = inSection.find((item) => item.id === before);
    const last = inSection.at(-1);
    if (anchor) {
        chapter.modules[anchor.module].pgns?.splice(anchor.index, 0, ...pgns);
        return;
    }
    if (last) {
        chapter.modules[last.module].pgns?.splice(last.index + 1, 0, ...pgns);
        return;
    }
    chapter.modules ??= [];
    let target = chapter.modules.find((m) => m && PGN_MODULE_TYPES.includes(m.type));
    if (!target) {
        target = pgnModule(moduleId, '');
        chapter.modules.push(target);
    }
    target.pgns = [...(target.pgns ?? []), ...pgns];
}

/**
 * Replay unsaved operations on the latest server version. Resolve targets and `before` anchors
 * against `theirs` before applying an edit.
 * - Match an item that owns its StudyKey in `base` by that key. If no item owns it in `theirs`,
 *   the original item is gone.
 * - For positional or hashed IDs, compare PGNs without item tags. The text must be unique among
 *   unkeyed items in `base`. Exactly one item in `theirs` must match the text and either lack its
 *   own StudyKey or have the original ID. Use that item's ID. Otherwise skip the operation as
 *   `unidentifiedItem`. A key alone can identify the wrong item if another editor adopted the
 *   course after the admin form reordered it.
 * - Keep the IDs of items added by earlier local operations.
 * - Let `applyOp` report missing targets unless adoption assigned the ID to a different item.
 *   Report that case as `unidentifiedItem`.
 *
 * Skip and report edits to missing targets. Deleting an absent game needs no action. Keep a game
 * if its stored PGN changed, even if a local edit hides the change.
 *
 * Apply `boardEdit` and report an overwrite if the PGN changed outside the item tags. Board edits
 * preserve concurrent renames and settings changes. Tag edits preserve new comments in the saved
 * movetext. Report changes to title, mode, side or placement only if the final replay would
 * overwrite them. The caller decides whether to save.
 *
 * `kept` contains the applied operations with IDs from `theirs` for the next replay.
 *
 * @param base The server version the author edited.
 * @param theirs The current course from the HTTP 409 response. Rebase needs no second request.
 */
export function rebase(
    base: Course,
    theirs: Course,
    pending: PendingOp[],
): { course: AdoptedCourse; kept: PendingOp[]; report: RebaseReport } {
    const untagged: TagPatch = {};
    for (const tag of Object.values(ITEM_TAGS)) untagged[tag] = null;
    const body = (item: Located) => writeTags(item.pgn, untagged);
    const before = walk(base);
    const seen = new Map(before.map((item) => [item.id as string, item]));
    const found = walk(theirs);
    const theirItems = new Map(found.map((item) => [item.id, item]));
    const theirText = new Map(found.map((item) => [item.id as string, body(item)]));
    const legacy = new Map<string, { count: number; matches: Located[] }>();
    for (const item of before) {
        if (item.selfDescribing) continue;
        const text = body(item);
        const group = legacy.get(text);
        if (group) group.count++;
        else legacy.set(text, { count: 1, matches: [] });
    }
    for (const item of found) {
        const text = theirText.get(item.id);
        if (text !== undefined) legacy.get(text)?.matches.push(item);
    }
    const added = new Set<string>();

    const changedDelete: ChangedDelete = (id, target, expected) => {
        const mine = seen.get(id);
        const latest = theirItems.get(target.id);
        if (!latest) return undefined;
        // Deleting this game moves its course metadata to another game.
        const same = (a: string, b: string) =>
            withoutCourseSettings(a) === withoutCourseSettings(b);
        // A lost save response can leave a local addition on the server and absent from base.
        if (!mine) return same(target.pgn, expected) ? undefined : latest;
        // Compare the stored versions before a local edit or adoption can hide a difference.
        return same(mine.pgn, latest.pgn) || same(adoptedPgn(mine), latest.pgn)
            ? undefined
            : latest;
    };

    /**
     * Map an item ID in `base` to its ID in adopted `theirs`. Return undefined for ambiguous
     * matches.
     */
    const identify = (itemId: ItemId, current: Map<ItemId, Located>): ItemId | undefined => {
        if (added.has(itemId)) return itemId;
        const mine = seen.get(itemId);
        if (!mine || (mine.selfDescribing && !theirItems.get(itemId)?.selfDescribing)) {
            return current.has(itemId) ? undefined : itemId;
        }
        if (mine.selfDescribing) return itemId;
        const group = legacy.get(body(mine));
        if (group?.count !== 1) return undefined;
        const matches = group.matches.filter((item) => !item.selfDescribing || item.id === itemId);
        return matches.length === 1 ? matches[0].id : undefined;
    };

    let course = adopt(theirs);
    const theirSections = sectionIds(course);
    const baseSections = pending.some((op) => op.type === 'deleteSection')
        ? sectionIds(adopt(base))
        : [];
    const kept: PendingOp[] = [];
    const report: RebaseReport = { skipped: [], overwritten: [] };
    const edited = new Set<ItemId>();
    const moved = new Set<ItemId>();
    const milestoneItems = new Set<ItemId>();
    const milestoneSections = new Set<SectionId>();
    const settingsSections = new Set<SectionId>();
    const aboutEdits = new Set<CourseAboutKey | 'order'>();
    let modeEdited = false;
    for (const op of pending) {
        if (op.type === 'deleteSection') {
            // Compare the stored chapters first. Dropping blank PGNs or adding missing keys during
            // adoption can hide differences.
            const original = base.chapters?.[baseSections.indexOf(op.section)];
            const latest = theirs.chapters?.[theirSections.indexOf(op.section)];
            if (
                latest &&
                (!sameChapter(original, latest) ||
                    !sameSettings(settingsAt(base, op.section), settingsAt(theirs, op.section)))
            ) {
                report.skipped.push({
                    op: listedOp(op),
                    error: { kind: 'sectionChanged', section: op.section },
                });
                continue;
            }
        }
        const result = replayOp(course, op, identify, changedDelete);
        report.skipped.push(...result.skipped);
        const applied = result.kept[0];
        if (!applied) continue;
        if (op.type === 'boardEdit' && applied.type === 'boardEdit') {
            const mine = seen.get(op.item);
            const target = applied.item;
            const changed = mine && body(mine) !== theirText.get(target);
            if (changed && theirText.has(target) && !report.overwritten.includes(target)) {
                report.overwritten.push(target);
            }
        }
        if (applied.type === 'addItems') for (const itemId of applied.ids) added.add(itemId);
        if (applied.type === 'setCourseAboutField') aboutEdits.add(applied.field.key);
        if (applied.type === 'setCourseAboutOrder') aboutEdits.add('order');
        if (applied.type === 'setItemMilestone') milestoneItems.add(applied.item);
        if (applied.type === 'setSectionMilestone') milestoneSections.add(applied.section);
        if (applied.type === 'setSectionSettings') settingsSections.add(applied.section);
        if (applied.type === 'setCourseSettings' && 'milestoneMode' in applied.settings)
            modeEdited = true;
        if (applied.type === 'renameItem') edited.add(applied.item);
        if (applied.type === 'setItemSettings') {
            for (const id of applied.items) edited.add(id);
        }
        if (applied.type === 'moveGroup') {
            for (const move of applied.moves) moved.add(move.items[0]);
        }
        course = result.course;
        kept.push(...result.kept);
    }

    type Overwrite = NonNullable<RebaseReport['overwrittenMilestones']>[number];
    const milestones: Overwrite[] = [];
    if (kept.some((op) => op.type === 'setCourseOrder')) {
        const latest = readCourseOrder(theirs)?.value;
        if (latest !== readCourseOrder(base)?.value && latest !== readCourseOrder(course)?.value)
            milestones.push({
                target: { kind: 'course' },
                title: theirs.name,
                field: 'courseOrder',
            });
    }
    function compareText(
        target: Overwrite['target'],
        title: string,
        original?: MilestoneText,
        saved?: MilestoneText,
        merged?: MilestoneText,
    ) {
        for (const field of ['description', 'tasks'] as const) {
            const latest = saved?.[field] ?? '';
            if ((original?.[field] ?? '') !== latest && (merged?.[field] ?? '') !== latest)
                milestones.push({ target, title, field });
        }
    }
    if (
        modeEdited &&
        milestoneMode(base) !== milestoneMode(theirs) &&
        milestoneMode(theirs) !== milestoneMode(course)
    ) {
        milestones.push({ target: { kind: 'course' }, title: theirs.name, field: 'mode' });
    }
    if (milestoneSections.size) {
        const original = adopt(base);
        for (const section of milestoneSections) {
            const before = chapterAt(original, section);
            const latest = theirs.chapters?.[theirSections.indexOf(section)];
            const final = chapterAt(course, section);
            if (before && latest && final)
                compareText(
                    { kind: 'section', section },
                    latest.name,
                    sectionMilestone(before),
                    sectionMilestone(latest),
                    sectionMilestone(final),
                );
        }
    }
    for (const section of settingsSections) {
        const latest = theirs.chapters?.[theirSections.indexOf(section)];
        // A later edit in this session can delete the section.
        if (!latest || !chapterAt(course, section)) continue;
        const original = settingsAt(base, section);
        const saved = settingsAt(theirs, section);
        const merged = settingsAt(course, section);
        const fields = {
            description: 'sectionDescription',
            defaultMode: 'sectionDefaultMode',
            offeredModes: 'sectionOfferedModes',
        } as const;
        for (const key of ['description', 'defaultMode', 'offeredModes'] as const) {
            if (
                !deepEqual(original?.[key], saved?.[key], { strict: true }) &&
                !deepEqual(merged?.[key], saved?.[key], { strict: true })
            )
                milestones.push({
                    target: { kind: 'section', section },
                    title: latest.name,
                    field: fields[key],
                });
        }
    }
    if (edited.size || moved.size || milestoneItems.size) {
        const final = walk(course);
        const finalItems = new Map(final.map((item) => [item.id, item]));
        const origins = before.flatMap((item) => {
            const id = identify(item.id, theirItems);
            return id === undefined ? [] : [{ id, item }];
        });
        const fields: FieldOverwrite[] = [];
        for (const { id, item } of origins) {
            const latest = theirItems.get(id);
            const merged = finalItems.get(id);
            if (!latest || !merged) continue;
            if (edited.has(id)) fields.push(...overwrittenTags(item, latest, merged));
            if (milestoneItems.has(id))
                compareText(
                    { kind: 'item', item: id },
                    latest.title,
                    item.milestone,
                    latest.milestone,
                    merged.milestone,
                );
        }
        if (moved.size) {
            const originalSections = sectionIds(adopt(base));
            const originalOrder = origins.map(({ id, item }) => ({
                id,
                section: originalSections[item.chapter],
            }));
            const order = (items: Located[], sections: SectionId[]) =>
                items.map((item) => ({ id: item.id, section: sections[item.chapter] }));
            const savedOrder = order(found, theirSections);
            const finalOrder = order(final, sectionIds(course));
            const movedOnServer = possiblyMovedChapters(originalOrder, savedOrder);
            for (const id of moved) {
                const latest = theirItems.get(id);
                if (
                    latest &&
                    movedOnServer.has(id) &&
                    placementChanged(id, savedOrder, finalOrder)
                ) {
                    fields.push({ item: id, field: 'placement', title: latest.title });
                }
            }
        }
        if (fields.length) report.overwrittenFields = fields;
    }
    if (aboutEdits.size) {
        const original = aboutFields(base);
        const saved = aboutFields(theirs);
        const merged = aboutFields(course);
        const value = (fields: CourseAbout, key: CourseAboutKey | 'order') =>
            key === 'order' ? fields.map((f) => f.key) : fields.find((f) => f.key === key);
        const overwritten = [...aboutEdits].filter((key) => {
            const latest = value(saved, key);
            return (
                !deepEqual(value(original, key), latest, { strict: true }) &&
                !deepEqual(value(merged, key), latest, { strict: true })
            );
        });
        if (overwritten.length) report.overwrittenAbout = overwritten;
    }
    if (milestones.length) report.overwrittenMilestones = milestones;
    return { course, kept, report };
}

/** Every item an op names, its targets first, then `before`. */
function namedItems(op: LoggedOp): ItemId[] {
    switch (op.type) {
        case 'addItems':
            return op.to.before ? [op.to.before] : [];
        case 'moveItems':
            return op.to.before ? [...op.items, op.to.before] : op.items;
        case 'deleteItems':
        case 'setItemSettings':
            return op.items;
        case 'renameItem':
        case 'setItemMilestone':
        case 'boardEdit':
            return [op.item];
        default:
            return [];
    }
}

/** The op with each item id replaced by its entry in `ids`. */
function renameItems<T extends LoggedOp>(op: T, ids: Map<ItemId, ItemId>): T {
    const to = (itemId: ItemId) => ids.get(itemId) ?? itemId;
    const placed = (placement: Placement) =>
        placement.before ? { ...placement, before: to(placement.before) } : placement;
    switch (op.type) {
        case 'addItems':
            return { ...op, to: placed(op.to) };
        case 'moveItems':
            return { ...op, items: op.items.map(to), to: placed(op.to) };
        case 'deleteItems':
        case 'setItemSettings':
            return { ...op, items: op.items.map(to) };
        case 'renameItem':
        case 'setItemMilestone':
        case 'boardEdit':
            return { ...op, item: to(op.item) };
        default:
            return op;
    }
}

/**
 * Match the Go encoder. Skip empty or false `omitEmpty` fields and nil `omitNil` fields. Encode
 * other empty strings and nil values as null. The server drops unlisted fields.
 */
type Shape = 'string' | 'number' | 'bool' | { list: Shape } | { fields: Fields };
type Fields = Record<string, { shape: Shape; omitEmpty?: true; omitNil?: true }>;

const str = { shape: 'string' } as const;
const num = { shape: 'number' } as const;
const bool = { shape: 'bool' } as const;
const strings = { shape: { list: 'string' } } as const;
const omit = <T extends { shape: Shape }>(field: T) => ({ ...field, omitEmpty: true as const });

/** Match the course and requirement structs in backend/database/course.go and requirement.go. */
const COURSE_FIELDS: Fields = {
    type: str,
    id: str,
    owner: str,
    ownerDisplayName: str,
    stripeId: str,
    name: str,
    description: str,
    whatsIncluded: strings,
    color: str,
    cohorts: strings,
    cohortRange: str,
    includedWithSubscription: bool,
    availableForFreeUsers: bool,
    purchaseOptions: {
        shape: {
            list: {
                fields: {
                    name: str,
                    fullPrice: num,
                    currentPrice: num,
                    sellingPoints: omit({
                        shape: { list: { fields: { description: str, included: bool } } },
                    }),
                    courseIds: omit(strings),
                },
            },
        },
    },
    chapters: {
        shape: {
            list: {
                fields: {
                    name: str,
                    thumbnailFen: str,
                    thumbnailOrientation: str,
                    milestoneDescription: omit(str),
                    milestoneTasks: omit(str),
                    modules: {
                        shape: {
                            list: {
                                fields: {
                                    id: str,
                                    name: str,
                                    type: str,
                                    description: str,
                                    postscript: str,
                                    videoUrls: strings,
                                    pgns: strings,
                                    coach: str,
                                    positions: {
                                        shape: {
                                            list: {
                                                fields: {
                                                    title: str,
                                                    fen: str,
                                                    limitSeconds: num,
                                                    incrementSeconds: num,
                                                    result: str,
                                                    videoUrl: omit(str),
                                                },
                                            },
                                        },
                                    },
                                    boardOrientation: str,
                                },
                            },
                        },
                    },
                },
            },
        },
    },
    imageUrl: omit(str),
    coverUrl: omit(str),
    about: omit({
        shape: {
            list: {
                fields: {
                    key: str,
                    title: omit(str),
                    hidden: omit(bool),
                    text: omit(str),
                    author: omit(str),
                    sourceLabel: omit(str),
                    sourceUrl: omit(str),
                    steps: omit(strings),
                    outcomes: omit(strings),
                    references: omit({
                        shape: { list: { fields: { label: str, url: omit(str) } } },
                    }),
                },
            },
        },
    }),
    videoUrl: omit(str),
    status: omit(str),
    hideChapterIndices: omit(bool),
    hideModuleIndices: omit(bool),
    allowExport: omit(bool),
    revision: omit(str),
    defaultMode: omit(str),
    offeredModes: { ...strings, omitNil: true },
    kind: omit(str),
    itemsKeyed: omit(bool),
    milestoneMode: omit(str),
    milestoneCount: omit(num),
};

const encoder = new TextEncoder();

function utf8Bytes(text: string): number {
    return encoder.encode(text).length;
}

function isEmpty(value: unknown): boolean {
    return (
        value === undefined ||
        value === null ||
        value === '' ||
        value === false ||
        value === 0 ||
        (Array.isArray(value) && value.length === 0)
    );
}

/**
 * Count one byte for null and for values of the wrong type in a string, list or map field. The Go
 * encoder writes a missing number as zero.
 */
function valueBytes(value: unknown, shape: Shape): number {
    if (shape === 'string') return typeof value === 'string' && value ? utf8Bytes(value) : 1;
    if (shape === 'bool') return 1;
    if (shape === 'number') {
        const digits = Math.abs(typeof value === 'number' ? value : 0)
            .toString()
            .replace(/[.e].*$/, '')
            .replace(/^0+/, '');
        return Math.ceil(Math.max(digits.length, 1) / 2) + 1;
    }
    if ('list' in shape) {
        if (!Array.isArray(value)) return 1;
        return value.reduce<number>(
            (total, element) => total + 1 + valueBytes(element, shape.list),
            3,
        );
    }
    if (typeof value !== 'object' || value === null) return 1;
    return 3 + fieldsBytes(value as Record<string, unknown>, shape.fields, 1);
}

function fieldsBytes(value: Record<string, unknown>, fields: Fields, perField: number): number {
    let total = 0;
    for (const [name, { shape, omitEmpty, omitNil }] of Object.entries(fields)) {
        if ((omitNil && value[name] == null) || (omitEmpty && isEmpty(value[name]))) continue;
        total += perField + utf8Bytes(name) + valueBytes(value[name], shape);
    }
    return total;
}

/**
 * Estimate DynamoDB storage from the attributes the Go encoder writes, including names
 * and container overhead. JSON length can overestimate the size and reject valid courses.
 */
export function storedBytes(course: Course): number {
    return fieldsBytes(
        {
            ...course,
            about: normalizeCourseAbout(course.about),
            milestoneCount: countCourseMilestones(course),
        },
        COURSE_FIELDS,
        0,
    );
}

/** Return the largest PGNs by stored byte count, largest first. */
export function largestItems(course: Course, count: number): TooLarge['largest'] {
    return walk(course)
        .map((item) => ({ item: item.id, title: item.title, bytes: utf8Bytes(item.pgn) }))
        .sort((a, b) => b.bytes - a.bytes)
        .slice(0, count);
}

function importedPgn(game: NewGame, id: ItemId, title: string, defaults?: Partial<ItemSettings>) {
    const offeredModes = game.settings.offeredModes ?? defaults?.offeredModes;
    return writeTags(game.pgn, {
        // Imported metadata can refer to sections that exist only in the source course.
        [ITEM_TAGS.sections]: null,
        [ITEM_TAGS.order]: null,
        ...milestoneTagPatch(game.milestone ?? {}),
        ...itemTagPatch({
            id,
            title,
            mode: game.settings.mode ?? defaults?.mode,
            side: game.settings.side ?? defaults?.side,
            ...(offeredModes && { offeredModes }),
        }),
    });
}

export interface ImportPart {
    base: AdoptedCourse;
    course: AdoptedCourse;
    effects: PendingOp[];
    items: ItemId[];
    bytes: number;
}

function importBytes(course: Course) {
    // The server assigns even a first save a 16-character revision.
    return storedBytes({ ...course, revision: course.revision || '0'.repeat(16) });
}

/** Uses the same sealed ops, tags and size calculation for preview and confirmation. */
export function planImport(
    source: AdoptedCourse,
    sections: ImportSection[],
    { emptyPagesAsBook, ...defaults }: ImportOptions,
    untitled: string,
    mint: Parameters<typeof sealOp>[1],
    continuation?: (number: number) => AdoptedCourse,
):
    | { ok: true; parts: ImportPart[]; skipped: ImportPreview['skipped'] }
    | { ok: false; error: ImportPlanError } {
    const part = (base: AdoptedCourse): ImportPart => ({
        base,
        course: base,
        effects: [],
        items: [],
        bytes: importBytes(base),
    });
    const parts = [part(source)];
    const skipped: ImportPreview['skipped'] = [];
    let current = parts[0];

    for (const group of sections) {
        const targetIndex = group.section ? sectionIds(source).indexOf(group.section) : -1;
        const offset =
            targetIndex >= 0
                ? walk(source).filter((item) => item.chapter === targetIndex).length
                : 0;
        const entries = group.games.flatMap((game, i) => {
            const title = game.title || `${untitled} ${offset + i + 1}`;
            const id = mint.itemId();
            const chapter = { ...game, title };
            if (emptyPagesAsBook && game.emptyPage) {
                chapter.settings = { ...game.settings, mode: 'book' };
            }
            const bytes = utf8Bytes(importedPgn(chapter, id, title, defaults));
            if (bytes >= COURSE_BYTE_LIMIT) {
                skipped.push({ title, bytes });
                return [];
            }
            return [{ game: chapter, id, bytes }];
        });
        if (group.games.length && !entries.length) continue;
        const moduleId = mint.moduleId();
        const sectionId = moduleId as SectionId;

        // A section crossing a part boundary keeps its title. Its module ID is scoped to the course.
        function stage(base: ImportPart, included: typeof entries) {
            const existing = base === parts[0] && group.section;
            const section = existing || sectionId;
            const header = existing
                ? { ok: true as const, course: base.course, effects: [] }
                : applyOp(base.course, { type: 'addSection', name: group.name, moduleId });
            if (!header.ok) return header;
            const added = included.length
                ? applyOp(header.course, {
                      type: 'addItems',
                      to: { section },
                      games: included.map((e) => e.game),
                      ids: included.map((e) => e.id),
                      defaults,
                      untitled,
                      moduleId,
                  })
                : { ok: true as const, course: header.course, effects: [], created: { items: [] } };
            if (!added.ok) return added;
            return {
                ok: true as const,
                part: {
                    ...base,
                    course: added.course,
                    bytes: importBytes(added.course),
                    effects: [...base.effects, ...header.effects, ...added.effects],
                    items: [...base.items, ...added.created.items],
                },
            };
        }

        function accept(next: ImportPart) {
            if (next.base === current.base) parts[parts.length - 1] = next;
            else parts.push(next);
            current = next;
        }

        const here = stage(current, entries);
        if (!here.ok) return here;
        if (here.part.bytes <= COURSE_BYTE_LIMIT) {
            accept(here.part);
            continue;
        }

        if (!continuation) return { ok: false, error: { kind: 'catalogueRequired' } };
        let fresh = part(continuation(parts.length + 1));
        const together = stage(fresh, entries);
        if (!together.ok) return together;
        if (together.part.bytes <= COURSE_BYTE_LIMIT) {
            accept(together.part);
            continue;
        }
        const emptySection = stage(fresh, []);
        if (!emptySection.ok) return emptySection;
        if (emptySection.part.bytes > COURSE_BYTE_LIMIT) {
            return {
                ok: false,
                error: {
                    kind: 'tooLarge',
                    bytes: together.part.bytes,
                    limit: COURSE_BYTE_LIMIT,
                    largest: largestItems(together.part.course, 3),
                },
            };
        }

        // Skip chapters that cannot fit on their own. The rest of the section may fit together.
        const usable: typeof entries = [];
        for (const entry of entries) {
            const single = stage(fresh, [entry]);
            if (!single.ok) return single;
            if (single.part.bytes > COURSE_BYTE_LIMIT) {
                const inSource = stage(current, [entry]);
                if (!inSource.ok) return inSource;
                if (inSource.part.bytes > COURSE_BYTE_LIMIT) {
                    skipped.push({ title: entry.game.title, bytes: entry.bytes });
                    continue;
                }
            }
            usable.push(entry);
        }
        if (!usable.length) continue;
        if (usable.length < entries.length) {
            const keptHere = stage(current, usable);
            if (!keptHere.ok) return keptHere;
            if (keptHere.part.bytes <= COURSE_BYTE_LIMIT) {
                accept(keptHere.part);
                continue;
            }
            const keptTogether = stage(fresh, usable);
            if (!keptTogether.ok) return keptTogether;
            if (keptTogether.part.bytes <= COURSE_BYTE_LIMIT) {
                accept(keptTogether.part);
                continue;
            }
        }

        let start = 0;
        let destination = current;
        while (start < usable.length) {
            let low = start;
            let high = usable.length;
            let best: ImportPart | undefined;
            while (low < high) {
                const end = Math.ceil((low + high) / 2);
                const candidate = stage(destination, usable.slice(start, end));
                if (!candidate.ok) return candidate;
                if (candidate.part.bytes > COURSE_BYTE_LIMIT) high = end - 1;
                else {
                    best = candidate.part;
                    low = end;
                }
            }
            if (best) {
                accept(best);
                start = low;
            } else if (destination === fresh) {
                // A longer part number can leave one chapter just over this part's limit.
                const entry = usable[start++];
                skipped.push({ title: entry.game.title, bytes: entry.bytes });
                continue;
            }
            if (start < usable.length) {
                if (destination === fresh) fresh = part(continuation(parts.length + 1));
                destination = fresh;
            }
        }
    }
    if (skipped.length && parts.every((p) => !p.items.length)) {
        return { ok: true, parts: [part(source)], skipped };
    }
    return { ok: true, parts, skipped };
}

/** Create an empty PGN_VIEWER module as the admin form's `emptyModule` does. */
function pgnModule(id: string, name: string): CourseModule {
    return {
        id,
        name,
        type: CourseModuleType.PgnViewer,
        description: '',
        postscript: '',
        videoUrls: [''],
        pgns: [],
        coach: Coach.Jesse,
        positions: [],
        boardOrientation: 'white',
    };
}

/** 32-bit FNV-1a over the UTF-8 bytes, as 8 hex digits. */
function fnv1a(text: string): string {
    let hash = 0x811c9dc5;
    for (const byte of encoder.encode(text)) {
        hash = Math.imul(hash ^ byte, 0x01000193);
    }
    return (hash >>> 0).toString(16).padStart(8, '0');
}
