import type {
    CourseAbout,
    CourseAboutField,
    CourseAboutKey,
    CourseKind,
    OfferedMode,
} from '@jackstenglein/chess-dojo-common/src/database/course';

declare const brand: unique symbol;
type Brand<T, Name extends string> = T & { readonly [brand]: Name };

/**
 * The item ID follows `course:{type}/{courseId}/` in the reader key. Its StudyKey tag preserves
 * the ID across moves. Legacy items keep their original positional IDs, such as `3b24...a962/17`.
 */
export type ItemId = Brand<string, 'ItemId'>;

/**
 * In `lesson` mode, the student plays one side of the main line with comments, hints and feedback
 * on wrong moves. In `solve` mode, the student solves a puzzle without guidance.
 */
export const ITEM_MODES = ['read', 'solve', 'memorize', 'lesson', 'book'] as const;
export type ItemMode = (typeof ITEM_MODES)[number];

export {
    DEFAULT_OFFERED_MODES,
    OFFERED_MODES,
} from '@jackstenglein/chess-dojo-common/src/database/course';
export type { OfferedMode } from '@jackstenglein/chess-dojo-common/src/database/course';

export type Side = 'white' | 'black';

export interface ItemSettings {
    /** For `inherit`, use the section default, then the course default, then the position. */
    mode: ItemMode | 'inherit';
    /** For `auto`, `resolvePlan` determines the side. */
    side: Side | 'auto';
    /**
     * Extra modes offered alongside the opening mode. Inherit from the section, then the
     * course. An empty list offers only the opening mode. In edits, `undefined` restores
     * inheritance and an omitted key leaves the list unchanged. Use `chapterModes` for
     * older lists that group practice modes together.
     */
    offeredModes?: OfferedMode[];
}

/** A working copy keeps the course item's plan even when a member adds annotations. */
export interface ItemPlan {
    mode: ItemMode;
    /** The side the student plays, and the side at the bottom of the board. */
    side: Side;
}

export interface NewGame {
    milestone?: MilestoneText;
    /** The import found no moves and no set-up position. */
    emptyPage?: true;
    /**
     * Import removes foreign, editor and working copy tags. The title, settings and milestone
     * fields preserve the relevant values.
     */
    pgn: string;
    title?: string;
    /** Explicit PGN settings override the dialog defaults. */
    settings: Partial<ItemSettings>;
}

export interface ImportSection {
    name: string;
    /** Append to this section in the original course. A continuation starts a section of the same name. */
    section?: SectionId;
    games: NewGame[];
}

export interface ImportOptions extends ItemSettings {
    emptyPagesAsBook?: boolean;
}

export const MEMBER_COURSE_LIMIT = 20;

export type ImportPlanError =
    | EditError
    | { kind: 'catalogueRequired' }
    | { kind: 'courseLimit'; owned: number; creating: number; limit: number };

export type ImportResult =
    | { ok: true; items: ItemId[] }
    | { ok: false; kind: 'stale' }
    | {
          ok: false;
          kind: 'save';
          part: string;
          partIndex: number;
          uncertain: boolean;
          save: SaveState;
      };

export interface ImportPreview {
    ok: true;
    source: CourseRef;
    canImport: boolean;
    parts: { name: string; ref: CourseRef; count: number }[];
    skipped: { title: string; bytes: number }[];
    /** Repeating confirmation resumes the same import, including after a lost response. */
    confirm(): ImportResult | Promise<ImportResult>;
}

export type ImportProblem =
    | { game: number; kind: 'unreadable'; detail: string }
    /**
     * The chess library stops at an illegal move without an error. `readMoves` counts the moves it
     * kept.
     */
    | { game: number; kind: 'cutShort'; readMoves: number; detail: string };

export interface PgnImport {
    /** Only games the chess library reads completely. */
    games: NewGame[];
    problems: ImportProblem[];
    /** Present when every game in the source supplies the same nonempty study name. */
    studyName?: string;
    /** Available when a game has no moves. Only the group preceding the first heading has no heading. */
    sections?: { heading?: NewGame; games: NewGame[] }[];
}

/**
 * Reject a comment or introduction that would alter the PGN. `found` identifies the first unsafe
 * substring. The editor writes nothing.
 */
export interface UnsafeText {
    kind: 'unsafeText';
    found: '{' | '}' | '[%';
}

/** A `released` handle can no longer edit the board, which may now show another item. */
export type TextResult = { ok: true } | { ok: false; error: UnsafeText | { kind: 'released' } };

/** The lesson texts of one move. An empty string means the text is absent. */
export interface MoveTexts {
    /** The ordinary PGN comment after the move. Read mode shows it. */
    comment: string;
    /** Shown when the student asks for help before playing this move. Read mode never shows it. */
    hint: string;
    /**
     * Shown when the student plays a wrong move without a comment of its own. Read mode never
     * shows it.
     */
    wrong: string;
    /**
     * True on an alternative the author accepts as correct. Lesson mode gives full credit for it,
     * then continues with the main line. Omitted on every other move. In an edit, `false` removes
     * the mark.
     */
    accepted?: boolean;
}

/** The first available module ID identifies the stored chapter across reloads. */
export type SectionId = Brand<string, 'SectionId'>;

export interface CourseRef {
    /** Use a string as in TaskMaterial so unknown CourseType values still load. */
    type: string;
    id: string;
}

export type CourseFamily = 'dojo' | 'personal';

/** The course kind sets the overview label and the default mode preset. */
export { COURSE_KINDS } from '@jackstenglein/chess-dojo-common/src/database/course';
export type { CourseKind } from '@jackstenglein/chess-dojo-common/src/database/course';

/**
 * `editors` restricts access to people who can edit the course, such as the owner of a personal
 * course or a Dojo admin. `members` opens the course to its readers.
 */
export type Audience = 'editors' | 'members';

export type MilestoneMode = 'off' | 'chapter' | 'section';
export const MILESTONE_TEXT_LIMIT = 2000;
export interface MilestoneText {
    description: string;
    tasks: string;
}

export interface CourseSettings {
    about?: CourseAbout;
    milestoneMode?: MilestoneMode;
    name: string;
    kind?: CourseKind;
    /** Applies when the item and its section both inherit their mode. */
    defaultMode?: ItemMode;
    /** Omit to offer Read and Solve. An empty list offers only the chapter's mode. */
    offeredModes?: OfferedMode[];
    audience: Audience;
    /** Whether members may clone, download or copy the items as PGN. */
    allowExport: boolean;
}

export interface ItemView {
    milestone?: MilestoneText;
    id: ItemId;
    /** The reader's item key. Done marks and working copies are stored under it. */
    key: string;
    title: string;
    settings: ItemSettings;
    /** The section's list, which applies before the course's while the item has none of its own. */
    sectionOfferedModes?: ItemMode[];
    /** Opening inherited from the saved section before the catalog updates. */
    sectionDefaultMode?: ItemMode;
    plan: ItemPlan;
    pgn: string;
}

export const SECTION_DESCRIPTION_LIMIT = 1000;

/**
 * Optional settings of one section. The mode settings apply independently to items without their
 * own and take precedence over the course's. In an edit, an explicit `undefined` clears a field and
 * an omitted key leaves it unchanged.
 */
export interface SectionSettings {
    /** Shown to readers under the section name. The milestone description is separate. */
    description?: string;
    /** The mode of every item in the section whose own mode is `inherit`. */
    defaultMode?: ItemMode;
    /** Omit to use the course's list. An empty list offers only the mode an item opens in. */
    offeredModes?: ItemMode[];
}

export interface SectionView extends SectionSettings {
    milestone?: MilestoneText;
    id: SectionId;
    name: string;
    items: ItemView[];
    /**
     * Block section deletion to protect hidden videos, positions, other content and exercise
     * modules. Exercise progress depends on item indexes, so sections with exercises also block
     * additions, moves and item deletions. Authors can still rename items and change settings.
     */
    locked: boolean;
}

/** The first course stores the reading order. IDs start with the course index and a colon. */
export interface CourseOrder {
    courses: string[];
    sections: { id: string; items: string[] }[];
}

export interface CourseOutline {
    owner: string;
    coverUrl?: string;
    description?: string;
    ref: CourseRef;
    family: CourseFamily;
    settings: CourseSettings;
    order?: CourseOrder;
    /** Every section, including empty ones. The reader's book leaves the empty ones out. */
    sections: SectionView[];
    /** The estimated stored size against the hard limit. */
    size: { bytes: number; limit: number };
}

/** Omit `before` to append to the section. */
export interface Placement {
    section: SectionId;
    before?: ItemId;
}

/** Target items by ID so the session can replay edits after a save conflict. */
export type EditOp =
    | { type: 'setCourseOrder'; order: CourseOrder }
    | { type: 'setCourseSettings'; settings: Partial<Omit<CourseSettings, 'about'>> }
    | { type: 'setCourseAboutField'; field: CourseAboutField }
    | { type: 'setCourseAboutOrder'; keys: CourseAboutKey[] }
    | { type: 'addSection'; name: string; before?: SectionId }
    | { type: 'renameSection'; section: SectionId; name: string }
    | { type: 'moveSection'; section: SectionId; before?: SectionId }
    | { type: 'deleteSection'; section: SectionId }
    | {
          type: 'addItems';
          to: Placement;
          games: NewGame[];
          /** Use the dialog's mode and side when the game omits them. */
          defaults?: Partial<ItemSettings>;
          /** Append the item's number to this label when a title is missing. */
          untitled: string;
      }
    /** Reorders inside a section and moves between sections. The items keep their reading order. */
    | { type: 'moveItems'; items: ItemId[]; to: Placement }
    | { type: 'deleteItems'; items: ItemId[] }
    | { type: 'setItemMilestone'; item: ItemId; milestone: Partial<MilestoneText> }
    | { type: 'setSectionMilestone'; section: SectionId; milestone: Partial<MilestoneText> }
    /** Needs at least one item in the course, because an item's PGN stores the settings. */
    | { type: 'setSectionSettings'; section: SectionId; settings: Partial<SectionSettings> }
    | { type: 'renameItem'; item: ItemId; title: string }
    | { type: 'setItemSettings'; items: ItemId[]; settings: Partial<ItemSettings> };

/** The three largest items help the author decide what to shorten or move. */
export interface TooLarge {
    kind: 'tooLarge';
    bytes: number;
    limit: number;
    largest: { item: ItemId; title: string; bytes: number }[];
}

export type EditError =
    | { kind: 'missingItem'; item: ItemId }
    /**
     * The item ID came from position or text. During a save conflict, the editor could not find a
     * unique text match in the saved version.
     */
    | { kind: 'unidentifiedItem'; item: ItemId }
    | { kind: 'missingSection'; section: SectionId }
    | { kind: 'sectionLocked'; section: SectionId }
    | TooLarge
    | {
          kind: 'invalid';
          message: string;
          reason?: 'orderChanged' | 'orderEmpty' | 'linkedSection' | 'partialOrder';
      };

export type ApplyResult =
    | { ok: true; created: { section?: SectionId; items: ItemId[] } }
    | { ok: false; error: EditError };

/** Report changes the editor cannot merge automatically after a save conflict. */
export interface RebaseReport {
    /**
     * Report edits with missing or ambiguous targets. Apply bulk edits to the remaining targets. A
     * delete ignores games that are already gone. It preserves changed games and reports their
     * stored titles. `sectionChanged` means the section differs from the one the author chose to
     * delete.
     */
    skipped: {
        op: EditOp | { type: 'boardEdit'; item: ItemId };
        error:
            | EditError
            | { kind: 'sectionChanged'; section: SectionId }
            | { kind: 'itemChanged'; item: ItemId; title: string };
    }[];
    /** Items both editors changed on the board. Keeping mine replaces the other editor's moves. */
    overwritten: ItemId[];
    overwrittenAbout?: (CourseAboutKey | 'order')[];
    /** Milestones, course order and section settings both editors changed. */
    overwrittenMilestones?: {
        target:
            | { kind: 'item'; item: ItemId }
            | { kind: 'section'; section: SectionId }
            | { kind: 'course' };
        title: string;
        field:
            | keyof MilestoneText
            | 'mode'
            | 'courseOrder'
            | 'sectionDescription'
            | 'sectionDefaultMode'
            | 'sectionOfferedModes';
    }[];
    /** Keeping mine replaces these fields on the named chapters in the saved version. */
    overwrittenFields?: {
        item: ItemId;
        field: 'title' | 'mode' | 'side' | 'placement';
        title: string;
    }[];
}

/** One of the caller's own courses, for the overview. A list row holds only summary fields. */
export interface CourseSummary {
    coverUrl?: string;
    kind?: string;
    milestoneCount?: number;
    ref: CourseRef;
    name: string;
    audience: Audience;
}

/**
 * The next edit clears the block and retries the save, except for `unreadableItem`. That block
 * concerns board changes missing from the draft.
 */
export type SaveBlock =
    | TooLarge
    /**
     * The board PGN belongs to another item or no longer parses. For example, a `}` in a board
     * comment can break parsing. Keep the last valid PGN in the draft until the board supplies a
     * readable snapshot or the author calls `discardBoardEdits`.
     */
    | { kind: 'unreadableItem'; item: ItemId; detail: string }
    /** The server accepted the course but dropped author or source details. */
    | { kind: 'creditsNotSaved' }
    /** The server answered 400, or the family's rules say it would. */
    | { kind: 'invalid'; message: string }
    /** The server answered 403. */
    | { kind: 'forbidden' }
    /** The server returned HTTP 404 because someone deleted the course after it opened. */
    | { kind: 'notFound' };

/**
 * The session sends at most one save request at a time. An `unsaved` draft enters `saving`, then
 * `saved` on success.
 *
 * - Return to `unsaved` if an edit arrives during the request or a conflict merges cleanly.
 * - Enter `conflict` if the author needs to choose. See `RebaseReport`.
 * - Enter `blocked` if a local check or the server rejects the draft. Retry after an edit.
 * - Enter `failed` after a missing response or a 5xx. Keep the draft and retry the same body.
 * - An unreadable board reports `blocked` with `unreadableItem` even while draft saves continue.
 *   Only `conflict` takes precedence.
 *
 * After a retry, `uncertain` means the server may have saved the earlier request before the other
 * editor's changes. The session asks the author to choose before merging.
 */
export type SaveState =
    | { status: 'saved' }
    | { status: 'unsaved' }
    | { status: 'saving' }
    | { status: 'conflict'; report: RebaseReport; uncertain: boolean }
    | { status: 'blocked'; reason: SaveBlock }
    | { status: 'failed'; error: unknown; retrying: boolean };
