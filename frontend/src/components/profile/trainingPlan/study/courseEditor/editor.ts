// The draft `doc` is the last confirmed course `base` with `pending` edits applied.
import { Course } from '@/database/course';
import { User } from '@/database/user';
import { Chess, EventType, Move, Observer } from '@jackstenglein/chess';
import { v4 as uuidv4 } from 'uuid';
import {
    adopt,
    AdoptedCourse,
    applyOp,
    COURSE_BYTE_LIMIT,
    ImportPart,
    largestItems,
    LoggedOp,
    PendingOp,
    planImport,
    readCourse,
    rebase,
    replayOp,
    sealOp,
    storedBytes,
} from './courseDoc';
import { sessionCourseStore, WritableCourseStore } from './courseStore';
import { packDraft, unpackDraft } from './draft';
import { continuationOf, FAMILIES, familyOf } from './families';
import {
    courseApiOf,
    CourseGateway,
    EditorCourseApi,
    httpCourseGateway,
    ListResult,
    WriteResult,
} from './gateway';
import {
    checkSnapshot,
    ITEM_TAGS,
    readItemFacts,
    TagPatch,
    writeGuidedArrows,
    writeIntro,
    writeLessonStart,
    writeMoveTexts,
    writeTags,
} from './itemPgn';
import {
    ApplyResult,
    CourseFamily,
    CourseOutline,
    CourseRef,
    CourseSummary,
    EditOp,
    ImportOptions,
    ImportPlanError,
    ImportPreview,
    ImportResult,
    ImportSection,
    ItemId,
    MEMBER_COURSE_LIMIT,
    MoveTexts,
    RebaseReport,
    SaveBlock,
    SaveState,
    TextResult,
    TooLarge,
} from './model';

export interface EditorDeps {
    api: EditorCourseApi;
    user: User;
    /** Autosave delay in milliseconds after the last edit. Defaults to 2000. */
    autosaveMs?: number;
    /**
     * Manual sessions save only on `flush`. They skip automatic retries and keep the draft
     * local on `close`.
     */
    manual?: boolean;
}

export interface EditorState {
    outline: CourseOutline;
    save: SaveState;
    /** False before the first save and after confirmed deletion. */
    stored: boolean;
    /**
     * Remount the board with the draft PGN when this value changes. The editor increments it
     * when the server replaces the moves or the author discards unsaved board edits.
     */
    epoch: number;
    /** Skipped and overwritten edits accumulate until `dismissReport`. */
    report: RebaseReport;
}

export interface BoundBoard {
    /**
     * Attach a comment to the move it follows. Attach hints and wrong-move text to the move the
     * student must find. Pass the `expected` move from `readLesson(...).step` or `.after`. Set
     * `accepted` on the first move of the alternative.
     *
     * If the comment contains `{`, `}` or `[%`, reject the entire edit.
     */
    setTexts(move: Move, patch: Partial<MoveTexts>): TextResult;

    /** Write the introduction before the first move. The same comment restrictions apply. */
    setIntro(text: string): TextResult;

    /** Start the lesson after a mainline move and keep the moves before it. Null clears the mark. */
    setStart(move: Move | null, skipEarlier?: boolean): void;

    /** Draw an arrow for each of the chapter's guided moves. */
    setGuidedArrows(shown: boolean): void;

    /**
     * Call on unmount to copy the final board state into the draft and stop listening. Return
     * false if the editor cannot read the final PGN. Saving then stays `blocked` with
     * `unreadableItem` until `discardBoardEdits` or a successful read after rebinding the item.
     */
    release(): boolean;
}

type Created = Extract<ApplyResult, { ok: true }>['created'];

export interface CourseEditor {
    readonly ref: CourseRef;

    /** Keep the same snapshot reference until state changes, as `useSyncExternalStore` requires. */
    getState(): EditorState;
    subscribe(listener: () => void): () => void;

    /**
     * Apply one edit and schedule a save unless the session is manual.
     * A rejected edit leaves the draft unchanged.
     */
    apply(op: EditOp): ApplyResult;

    /** Check every local draft in a grouped edit before scheduling any autosaves. */
    prepare(
        op: EditOp,
        follow?: (created: Created) => EditOp[],
    ): Exclude<ApplyResult, { ok: true }> | { ok: true; created: Created; commit(): void };

    /** List the source author's courses, including previous parts. */
    listImportCourses(): Promise<ListResult>;

    /** Check the order and size of each import part without changing the course. */
    previewImport(
        sections: ImportSection[],
        options: ImportOptions,
        untitled: string,
        courses?: CourseSummary[],
    ): ImportPreview | { ok: false; error: ImportPlanError };

    /**
     * Bind one item at a time. The board's `Chess` supplies moves, comments, arrows and lesson
     * text. The draft supplies the title, mode and side. Binding a new item releases the previous
     * board. Reloading the same PGN preserves the binding. Loading a game without the item's
     * StudyKey ends it.
     */
    bindBoard(item: ItemId, chess: Chess): BoundBoard;

    /** Save now. Resolve when the save succeeds or cannot continue. */
    flush(): Promise<SaveState>;

    /** Save pending edits before updating the cover. Queue later saves behind the cover update. */
    setCover(image: string | null): Promise<WriteResult['kind'] | 'unsaved'>;

    /**
     * `keepMine` replays local edits and replaces the boards and fields listed in the report.
     * If replay would skip or overwrite anything else, update the report and ask again.
     * `takeTheirs` discards unsaved edits.
     */
    resolveConflict(choice: 'keepMine' | 'takeTheirs'): Promise<SaveState>;

    dismissReport(): void;

    /**
     * Discard board changes absent from the draft, including unreadable snapshots. Clear the
     * `unreadableItem` block, release any bound board and increment `epoch`.
     */
    discardBoardEdits(item: ItemId): void;

    /**
     * Revert to the last saved version and increment `epoch` without sending a request.
     * Ignore the call while a request is in flight.
     */
    discardDraft(): void;

    /** Serialize pending edits for `restoreDraft`. Return undefined if the draft is clean. */
    takeDraft(): string | undefined;

    /** `changed` means the course was saved elsewhere after `takeDraft` produced this text. */
    checkDraft(text: string): 'current' | 'changed' | 'unusable';

    /**
     * Restore pending edits in a clean session. The next save rebases them if the course
     * changed. Return false for an unusable draft.
     */
    restoreDraft(text: string): boolean;

    /** Release the board and flush pending edits. Manual sessions keep their edits local. */
    close(): Promise<SaveState>;
}

export type OpenResult =
    | { ok: true; editor: CourseEditor }
    | { ok: false; error: 'notFound' | 'blocked' | 'forbidden' | 'unavailable' };

export type NewResult = { ok: true; editor: CourseEditor } | { ok: false; error: 'forbidden' };

/** Tests use a counter to generate predictable item, module and course IDs. */
export interface Mint {
    itemId(): ItemId;
    moduleId(): string;
    /** Use 8 to 40 characters from `A-Z a-z 0-9 _ -` for the random part of a course ID. */
    courseSuffix(): string;
}

/** `openCourse` and `newCourse` supply the browser implementations. */
export interface SessionEnv {
    gateway: CourseGateway;
    store: Pick<WritableCourseStore, 'mark' | 'put' | 'drop'>;
    mint: Mint;
}

export type SessionOptions = Omit<EditorDeps, 'api'>;

/** Fetch the latest revision directly from the server and adopt it in memory. */
export function openCourse(deps: EditorDeps, ref: CourseRef): Promise<OpenResult> {
    return openCourseVia(browserEnv(deps), deps, ref);
}

/**
 * Assign the ID before saving so the UI can route to the course and retries reuse the same ID.
 * Send the first request after the first edit.
 */
export function newCourse(
    deps: EditorDeps,
    options: { family: CourseFamily; name: string },
): NewResult {
    return newCourseVia(browserEnv(deps), deps, options);
}

/** List the caller's member courses, including drafts. Admins can choose another member. */
export async function listMyCourses(
    deps: EditorDeps,
    owner?: string,
): Promise<{ ok: true; courses: CourseSummary[] } | { ok: false; error: 'unavailable' }> {
    const list = await browserEnv(deps).gateway.listMember(owner);
    return list.kind === 'ok'
        ? { ok: true, courses: list.courses }
        : { ok: false, error: list.kind };
}

type DeleteResult =
    { ok: true } | { ok: false; error: 'notFound' | 'invalid' | 'forbidden' | 'unavailable' };

/** Only the owner or an admin can delete a member course. Open readers lose access. */
export function deleteCourse(deps: EditorDeps, ref: CourseRef): Promise<DeleteResult> {
    return deleteCourseVia(browserEnv(deps), ref);
}

export async function deleteCourseVia(
    env: Pick<SessionEnv, 'gateway' | 'store'>,
    ref: CourseRef,
): Promise<DeleteResult> {
    const mark = env.store.mark();
    const result = await env.gateway.remove(ref);
    if (result.kind === 'deleted' || result.kind === 'notFound') env.store.drop(ref, mark);
    return result.kind === 'deleted' ? { ok: true } : { ok: false, error: result.kind };
}

export async function openCourseVia(
    env: SessionEnv,
    options: SessionOptions,
    ref: CourseRef,
): Promise<OpenResult> {
    const read = await env.gateway.read(ref);
    switch (read.kind) {
        case 'ok':
            break;
        case 'blocked':
        case 'notFound':
        case 'unavailable':
            return { ok: false, error: read.kind };
        default:
            return unreachable(read);
    }
    if (!FAMILIES[familyOf(read.course.type)].canEdit(options.user, read.course)) {
        return { ok: false, error: 'forbidden' };
    }
    return { ok: true, editor: createSession(env, options, read.course, true) };
}

export function newCourseVia(
    env: SessionEnv,
    options: SessionOptions,
    course: { family: CourseFamily; name: string },
): NewResult {
    const rules = FAMILIES[course.family];
    if (!rules.canCreate(options.user)) {
        return { ok: false, error: 'forbidden' };
    }
    const id = rules.newId(options.user, env.mint.courseSuffix());
    return {
        ok: true,
        editor: createSession(env, options, rules.blank(options.user, id, course.name), false),
    };
}

function browserEnv(deps: EditorDeps): SessionEnv {
    return {
        gateway: httpCourseGateway(courseApiOf(deps.api)),
        store: sessionCourseStore,
        mint: randomMint(),
    };
}

const ID_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

function randomMint(): Mint {
    return {
        itemId: () =>
            Array.from(crypto.getRandomValues(new Uint8Array(10)), (n) => ID_ALPHABET[n % 36]).join(
                '',
            ) as ItemId,
        moduleId: () => uuidv4(),
        courseSuffix: () => uuidv4(),
    };
}

/** The reader also watches these board events for changes to the PGN. */
const EDIT_EVENTS = [
    EventType.NewVariation,
    EventType.UpdateComment,
    EventType.UpdateCommand,
    EventType.UpdateNags,
    EventType.UpdateDrawables,
    EventType.DeleteMove,
    EventType.DeleteBeforeMove,
    EventType.PromoteVariation,
    EventType.UpdateHeader,
];

/** Wait after each board event so typing a comment produces one edit. */
const BOARD_QUIET_MS = 300;

/** Retry delays for unanswered requests. Repeat the last delay until the server responds. */
const RETRY_MS = [2000, 8000, 30_000];

const NO_REPORT: RebaseReport = { skipped: [], overwritten: [] };

/** Retry the same request body until the server returns a 2xx or 4xx response. */
interface Outbox {
    body: Course;
    /** Count of pending edits in the request body. */
    sent: number;
    /** The store's request sequence at the last send. */
    mark: number;
    /** True if the server may have stored a request based on `base` without confirming it. */
    doubt: boolean;
}

/**
 * The request phase and board snapshot together determine `SaveState`.
 * After a missing response or a 5xx, retry the same outbox on a timer or on the next
 * manual `flush`. Keep `doubt` through idle and blocked phases because the server may
 * have saved the previous request.
 */
type Phase =
    | { kind: 'cover' }
    | { kind: 'idle'; doubt: boolean }
    | { kind: 'sending'; outbox: Outbox; attempt: number }
    | {
          kind: 'waiting';
          outbox: Outbox;
          error: unknown;
          attempt: number;
          timer?: ReturnType<typeof setTimeout>;
      }
    | { kind: 'conflict'; theirs: Course; mark: number; report: RebaseReport; uncertain: boolean }
    | { kind: 'blocked'; reason: Exclude<SaveBlock, { kind: 'unreadableItem' }>; doubt: boolean };

/**
 * A held snapshot is already in the draft. A waiting snapshot replaces it after the
 * debounce delay or on the next pull. Keep the last valid PGN if the new one fails to
 * parse or belongs to another item.
 */
type Snapshot =
    | { kind: 'held' }
    | { kind: 'waiting'; pgn: string; timer: ReturnType<typeof setTimeout> }
    | { kind: 'unreadable'; detail: string };

interface Binding {
    item: ItemId;
    chess: Chess;
    observer: Observer;
    /** The board's PGN at the latest snapshot. */
    latest: string;
    /** The last PGN the draft accepted from this binding. */
    taken: string;
    snapshot: Snapshot;
}

const UNTAGGED: TagPatch = Object.fromEntries(Object.values(ITEM_TAGS).map((tag) => [tag, null]));

function createSession(
    env: SessionEnv,
    options: SessionOptions,
    initial: Course,
    initiallyStored: boolean,
    imported?: ImportPart,
): CourseEditor {
    const ref = { type: initial.type, id: initial.id };
    const rules = FAMILIES[familyOf(initial.type)];
    const autosaveMs = options.autosaveMs ?? 2000;
    const manual = options.manual === true;
    /** True from an explicit `flush` until it settles. Manual sessions send only then. */
    let submitting = false;
    /** A restored draft can have an older `base` than the version this session opened. */
    let restored: { base: Course; opened: Course } | undefined;

    let base = initial;
    let stored = initiallyStored;
    let pending: PendingOp[] = imported?.effects.slice() ?? [];
    let doc: AdoptedCourse = imported?.course ?? adopt(base);
    let phase: Phase = { kind: 'idle', doubt: false };
    let epoch = 0;
    let report = NO_REPORT;
    let bound: Binding | undefined;
    /** Each item with an unreadable final snapshot blocks saving until the author resolves it. */
    const stranded = new Map<ItemId, string>();
    let autosave: ReturnType<typeof setTimeout> | undefined;
    const listeners = new Set<() => void>();
    const waiters: ((state: SaveState) => void)[] = [];

    let outlineOf: { doc: AdoptedCourse; outline: CourseOutline } = {
        doc,
        outline: readCourse(saveBody(doc)),
    };
    let snapshot: EditorState = {
        outline: outlineOf.outline,
        save: saveState(),
        stored,
        epoch,
        report,
    };

    function saveBody(course: Course): Course {
        return { ...rules.completed(course), revision: base.revision };
    }

    function outline(): CourseOutline {
        if (outlineOf.doc !== doc) outlineOf = { doc, outline: readCourse(saveBody(doc)) };
        return outlineOf.outline;
    }

    function boardBlock(): SaveBlock | undefined {
        if (bound?.snapshot.kind === 'unreadable') {
            return { kind: 'unreadableItem', item: bound.item, detail: bound.snapshot.detail };
        }
        for (const [item, detail] of stranded) return { kind: 'unreadableItem', item, detail };
        return undefined;
    }

    function saveState(): SaveState {
        if (phase.kind === 'conflict') {
            return { status: 'conflict', report: phase.report, uncertain: phase.uncertain };
        }
        // The draft can still save. The block concerns board changes missing from the draft.
        const board = boardBlock();
        if (board) return { status: 'blocked', reason: board };
        switch (phase.kind) {
            case 'idle':
                return pending.length || bound?.snapshot.kind === 'waiting'
                    ? { status: 'unsaved' }
                    : { status: 'saved' };
            case 'cover':
            case 'sending':
                return { status: 'saving' };
            case 'waiting':
                return { status: 'failed', error: phase.error, retrying: !manual };
            case 'blocked':
                return { status: 'blocked', reason: phase.reason };
            default:
                return unreachable(phase);
        }
    }

    function notify() {
        snapshot = { outline: outline(), save: saveState(), stored, epoch, report };
        for (const listener of listeners) listener();
    }

    function settle() {
        submitting = false;
        const state = saveState();
        for (const resolve of waiters.splice(0)) resolve(state);
    }

    /** A manual save must include all board changes the author sees. */
    function withheld(): boolean {
        return manual && (!submitting || boardBlock() !== undefined);
    }

    /** True if the server may have stored a request without confirming it. */
    function inDoubt(): boolean {
        switch (phase.kind) {
            case 'idle':
            case 'blocked':
                return phase.doubt;
            case 'conflict':
                return phase.uncertain;
            case 'sending':
            case 'waiting':
                return true;
            case 'cover':
                return false;
            default:
                return unreachable(phase);
        }
    }

    function addReport(next: RebaseReport) {
        const added = reportDifference(next, report);
        if (!hasEntries(added)) return;
        report = {
            ...report,
            skipped: [...report.skipped, ...added.skipped],
            overwritten: [...report.overwritten, ...added.overwritten],
        };
        if (added.overwrittenAbout?.length) {
            report.overwrittenAbout = [
                ...(report.overwrittenAbout ?? []),
                ...added.overwrittenAbout,
            ];
        }
        if (added.overwrittenMilestones?.length) {
            report.overwrittenMilestones = [
                ...(report.overwrittenMilestones ?? []),
                ...added.overwrittenMilestones,
            ];
        }
        if (added.overwrittenFields?.length) {
            report.overwrittenFields = [
                ...(report.overwrittenFields ?? []),
                ...added.overwrittenFields,
            ];
        }
    }

    function tooLarge(course: Course): TooLarge {
        return {
            kind: 'tooLarge',
            bytes: storedBytes(course),
            limit: COURSE_BYTE_LIMIT,
            largest: largestItems(course, 3),
        };
    }

    /** Only pending edits outside the current request can change. */
    function sentCount(): number {
        if (phase.kind === 'sending' || phase.kind === 'waiting') return phase.outbox.sent;
        return 0;
    }

    function edited() {
        if (phase.kind === 'blocked') phase = { kind: 'idle', doubt: phase.doubt };
        if (phase.kind === 'idle' && !manual) {
            clearTimeout(autosave);
            autosave = setTimeout(() => trySave(), autosaveMs);
        }
        notify();
    }

    /** The bound item's moves and comments in the draft, without its item tags. */
    function boundBody(): string | undefined {
        if (!bound) return undefined;
        const item = bound.item;
        const view = outline()
            .sections.flatMap((s) => s.items)
            .find((v) => v.id === item);
        return view && writeTags(view.pgn, UNTAGGED);
    }

    /** Detach the old board so its next edit cannot undo moves saved elsewhere. */
    function remountIfChanged(before: string | undefined) {
        if (bound && boundBody() !== before) {
            detach(bound);
            epoch++;
        }
    }

    function boardProblem(binding: Binding, pgn: string): string | undefined {
        const check = checkSnapshot(binding.chess, pgn);
        if (!check.ok) return check.detail;
        const shown = readItemFacts(pgn).id;
        const items = outline().sections.flatMap((s) => s.items);
        if (shown && shown !== binding.item && items.some((view) => view.id === shown)) {
            return `The board shows the game of item ${shown}.`;
        }
        return undefined;
    }

    /**
     * Board.tsx reuses a Chess instance across items. Capture the PGN on each edit so a
     * switch during the debounce delay cannot erase the last edit.
     */
    function takeSnapshot(binding: Binding) {
        const pgn = binding.chess.renderPgn();
        if (pgn === binding.latest) return;
        binding.latest = pgn;
        const problem = boardProblem(binding, pgn);
        if (problem) {
            take(binding);
            binding.snapshot = { kind: 'unreadable', detail: problem };
            notify();
            return;
        }
        const before = binding.snapshot.kind;
        const unstranded = stranded.delete(binding.item);
        if (binding.snapshot.kind === 'waiting') clearTimeout(binding.snapshot.timer);
        binding.snapshot =
            pgn === binding.taken
                ? { kind: 'held' }
                : { kind: 'waiting', pgn, timer: setTimeout(() => take(binding), BOARD_QUIET_MS) };
        if (unstranded || binding.snapshot.kind !== before) notify();
    }

    function take(binding: Binding) {
        if (binding.snapshot.kind !== 'waiting') return;
        const { pgn, timer } = binding.snapshot;
        clearTimeout(timer);
        binding.snapshot = { kind: 'held' };
        binding.taken = pgn;

        // Keep oversized edits visible in the draft and report the size error on save.
        const op: LoggedOp = { type: 'boardEdit', item: binding.item, pgn };
        const result = applyOp(doc, op);
        if (!result.ok) {
            addReport({
                skipped: [{ op: { type: 'boardEdit', item: binding.item }, error: result.error }],
                overwritten: [],
            });
            notify();
            return;
        }
        const last = pending.length - 1;
        const previous = pending[last];
        if (
            last >= sentCount() &&
            previous?.type === 'boardEdit' &&
            previous.item === binding.item
        ) {
            pending[last] = op;
        } else {
            pending.push(op);
        }
        doc = result.course;
        edited();
    }

    function pullBoard() {
        const binding = bound;
        if (!binding) return;
        takeSnapshot(binding);
        take(binding);
    }

    /** Stop listening and discard any board changes missing from the draft. */
    function detach(binding: Binding) {
        if (binding.snapshot.kind === 'waiting') {
            clearTimeout(binding.snapshot.timer);
            binding.snapshot = { kind: 'held' };
        }
        if (binding.snapshot.kind === 'unreadable') {
            stranded.set(binding.item, binding.snapshot.detail);
        }
        binding.chess.removeObserver(binding.observer);
        if (bound === binding) bound = undefined;
    }

    /** Pull the latest snapshot only if the board still shows this item. */
    function endBinding(binding: Binding, pull: boolean) {
        if (pull) takeSnapshot(binding);
        take(binding);
        detach(binding);
    }

    /**
     * Save unless a request is pending, a conflict needs a decision or the draft failed
     * validation. After a refusal, only an edit can trigger another attempt. Ignore older timers.
     * Retry unanswered requests with the original body.
     */
    function trySave(retryWaiting = false) {
        pullBoard();
        clearTimeout(autosave);
        switch (phase.kind) {
            case 'cover':
            case 'sending':
                return;
            case 'conflict':
            case 'blocked':
                settle();
                return;
            case 'waiting':
                if (!retryWaiting || withheld()) {
                    settle();
                    return;
                }
                clearTimeout(phase.timer);
                void send(phase.outbox, phase.attempt);
                return;
            case 'idle':
                break;
            default:
                unreachable(phase);
        }

        if (!pending.length || withheld()) {
            settle();
            return;
        }
        const doubt = phase.doubt;
        const body = saveBody(doc);
        const refusals = rules.problems(body);
        if (refusals.length) {
            block({ kind: 'invalid', message: refusals.join(' ') }, doubt);
        } else if (storedBytes(body) > COURSE_BYTE_LIMIT) {
            block(tooLarge(body), doubt);
        } else {
            void send({ body, sent: pending.length, mark: 0, doubt }, 0);
        }
    }

    async function send(outbox: Outbox, attempt: number) {
        const out = { ...outbox, mark: env.store.mark() };
        phase = { kind: 'sending', outbox: out, attempt };
        notify();
        receive(await env.gateway.write(out.body), out, attempt);
    }

    function receive(result: WriteResult, outbox: Outbox, attempt: number) {
        if (bound) take(bound);
        switch (result.kind) {
            case 'saved': {
                base = result.course;
                stored = true;
                pending = pending.slice(outbox.sent);
                const intro = unsavedCredits(outbox.body, base);
                const blocked = intro && !pending.length;
                if (intro) pending.unshift({ type: 'setCourseAboutField', field: intro });
                const replayed = replay(adopt(base), pending);
                pending = replayed.kept;
                doc = replayed.course;
                addReport(replayed.report);
                phase = blocked
                    ? { kind: 'blocked', reason: { kind: 'creditsNotSaved' }, doubt: false }
                    : { kind: 'idle', doubt: false };
                env.store.put(base, outbox.mark);
                notify();
                trySave();
                return;
            }
            case 'conflict':
                return merge(result.current, outbox);
            case 'tooLarge':
                return refuse(tooLarge(outbox.body), outbox);
            case 'forbidden':
                return block({ kind: 'forbidden' }, outbox.doubt);
            case 'invalid':
                return refuse({ kind: 'invalid', message: result.message }, outbox);
            case 'notFound':
                stored = false;
                env.store.drop(ref, outbox.mark);
                return block({ kind: 'notFound' }, outbox.doubt);
            case 'unavailable': {
                const wait = RETRY_MS[Math.min(attempt, RETRY_MS.length - 1)];
                phase = {
                    kind: 'waiting',
                    outbox: { ...outbox, doubt: true },
                    error: result.error,
                    attempt: attempt + 1,
                    timer: manual ? undefined : setTimeout(() => trySave(true), wait),
                };
                notify();
                trySave();
                return;
            }
            default:
                unreachable(result);
        }
    }

    function block(reason: Extract<Phase, { kind: 'blocked' }>['reason'], doubt: boolean) {
        phase = { kind: 'blocked', reason, doubt };
        notify();
        trySave();
    }

    /**
     * An edit made during the rejected request may have fixed the problem. Send the newer draft
     * once without waiting for another edit.
     */
    function refuse(reason: Extract<Phase, { kind: 'blocked' }>['reason'], outbox: Outbox) {
        if (pending.length === outbox.sent) {
            block(reason, outbox.doubt);
            return;
        }
        phase = { kind: 'idle', doubt: outbox.doubt };
        trySave();
    }

    /**
     * On HTTP 409, replay local edits on the saved course. Ask before skipping or overwriting
     * edits. Also ask if a previous save went unconfirmed. Another editor may have removed
     * those changes since the save.
     */
    function merge(theirs: Course, outbox: Outbox) {
        pullBoard();
        const before = boundBody();
        const merged = rebase(base, theirs, pending);
        if (outbox.doubt || hasEntries(merged.report)) {
            phase = {
                kind: 'conflict',
                theirs,
                mark: outbox.mark,
                report: merged.report,
                uncertain: outbox.doubt,
            };
            notify();
            trySave();
            return;
        }
        base = theirs;
        pending = merged.kept;
        doc = merged.course;
        if (!pending.length) {
            stored = true;
            env.store.put(theirs, outbox.mark);
        }
        remountIfChanged(before);
        phase = { kind: 'idle', doubt: false };
        notify();
        trySave();
    }

    const editor: CourseEditor = {
        ref,

        getState: () => snapshot,

        subscribe(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },

        apply(op) {
            const result = editor.prepare(op);
            if (!result.ok) return result;
            result.commit();
            return { ok: true, created: result.created };
        },

        prepare(op, follow) {
            pullBoard();
            const original = doc;
            const first = applyOp(doc, sealOp(op, env.mint, doc));
            if (!first.ok) return first;
            let draft = first.course;
            const effects = [...first.effects];
            const created = { ...first.created, items: [...first.created.items] };
            for (const change of follow?.(created) ?? []) {
                const result = applyOp(draft, sealOp(change, env.mint, draft));
                if (!result.ok) return result;
                effects.push(...result.effects);
                draft = result.course;
                created.items.push(...result.created.items);
            }
            const body = saveBody(draft);
            const bytes = storedBytes(body);
            if (bytes > COURSE_BYTE_LIMIT && bytes > outline().size.bytes) {
                return { ok: false, error: tooLarge(body) };
            }
            return {
                ok: true,
                created,
                commit() {
                    if (doc !== original) throw new Error('Stale edit');
                    pending.push(...effects);
                    doc = draft;
                    edited();
                },
            };
        },

        listImportCourses: () => env.gateway.listImportCourses(doc.type, doc.owner),

        previewImport(sections, importOptions, untitled, courses) {
            const original = doc;
            const source = { ...doc, ...rules.completed(doc) };
            const continuation = courses && continuationOf(source, courses);
            const plan = planImport(
                source,
                sections,
                importOptions,
                untitled,
                env.mint,
                continuation && ((number) => adopt(continuation(number, env.mint.courseSuffix()))),
            );
            if (!plan.ok) return plan;
            const first = plan.parts[0];
            const parts = plan.parts.filter((part) => part.effects.length > 0);
            const split = parts.some((part) => part !== first);
            if (split) {
                if (courses && familyOf(source.type) === 'personal' && !options.user.isAdmin) {
                    const listed = courses.some((course) => course.ref.id === source.id);
                    const owned = courses.length + (stored && !listed ? 1 : 0);
                    const creating = parts.filter(
                        (part) => part !== first || (!stored && !listed),
                    ).length;
                    if (owned + creating > MEMBER_COURSE_LIMIT)
                        return {
                            ok: false,
                            error: {
                                kind: 'courseLimit',
                                owned,
                                creating,
                                limit: MEMBER_COURSE_LIMIT,
                            },
                        };
                }
                for (const part of parts) {
                    const problems = rules.problems(part.course);
                    if (problems.length) {
                        return {
                            ok: false,
                            error: { kind: 'invalid', message: problems.join(' ') },
                        };
                    }
                }
            }

            const canImport = parts.length > 0;
            let applied = false;
            let next = 0;
            let uncertain = false;
            let sibling: CourseEditor | undefined;
            let inFlight: Promise<ImportResult> | undefined;
            const success = { ok: true as const, items: first.items };

            function applyFirst(): ImportResult {
                if (applied) return success;
                pullBoard();
                if (doc !== original) return { ok: false, kind: 'stale' };
                applied = true;
                if (first.effects.length) {
                    pending.push(...first.effects);
                    doc = first.course;
                    edited();
                }
                return success;
            }

            const saveParts = async (): Promise<ImportResult> => {
                const result = applyFirst();
                if (!result.ok) return result;
                while (next < parts.length) {
                    const part = parts[next];
                    if (part !== first && !sibling) {
                        sibling = createSession(env, options, part.base, false, part);
                    }
                    const save = await (sibling ?? editor).flush();
                    if (save.status !== 'saved') {
                        // A 4xx has ended that session's attempts. Retrying uses the original ID and edits.
                        if (sibling && save.status === 'blocked') sibling = undefined;
                        uncertain ||=
                            save.status === 'failed' ||
                            (save.status === 'conflict' && save.uncertain);
                        return {
                            ok: false,
                            kind: 'save',
                            part: part.course.name,
                            partIndex: next,
                            uncertain,
                            save,
                        };
                    }
                    next++;
                    uncertain = false;
                    sibling = undefined;
                }
                return success;
            };

            return {
                ok: true,
                source: ref,
                canImport,
                skipped: plan.skipped,
                parts: parts.map(({ course, items }) => ({
                    ref: { type: course.type, id: course.id },
                    name: course.name,
                    count: items.length,
                })),
                confirm() {
                    if (!split) return applyFirst();
                    inFlight ??= Promise.resolve()
                        .then(saveParts)
                        .finally(() => {
                            inFlight = undefined;
                        });
                    return inFlight;
                },
            };
        },

        bindBoard(item, chess) {
            if (bound) endBinding(bound, true);
            const rendered = chess.renderPgn();
            const binding: Binding = {
                item,
                chess,
                latest: rendered,
                taken: rendered,
                snapshot: { kind: 'held' },
                observer: {
                    types: [...EDIT_EVENTS, EventType.Initialized],
                    handler: (event) => {
                        if (bound !== binding) return;
                        if (
                            event.type === EventType.Initialized &&
                            readItemFacts(event.pgn ?? '').id !== item
                        ) {
                            endBinding(binding, false);
                            notify();
                            return;
                        }
                        takeSnapshot(binding);
                    },
                },
            };
            chess.addObserver(binding.observer);
            bound = binding;
            const released: TextResult = { ok: false, error: { kind: 'released' } };
            return {
                setTexts: (move, patch) =>
                    bound === binding ? writeMoveTexts(chess, move, patch) : released,
                setIntro: (text) => (bound === binding ? writeIntro(chess, text) : released),
                setStart(move, skipEarlier) {
                    if (bound === binding) writeLessonStart(chess, move, skipEarlier);
                },
                setGuidedArrows(shown) {
                    if (bound !== binding) return;
                    // The draft supplies the item tags on save. The board needs its own copy to
                    // refresh the editor and the preview.
                    const result = editor.apply({
                        type: 'setItemSettings',
                        items: [item],
                        settings: { guidedArrows: shown },
                    });
                    if (result.ok) writeGuidedArrows(chess, shown);
                },
                release() {
                    if (bound === binding) {
                        endBinding(binding, true);
                        notify();
                    }
                    return binding.snapshot.kind !== 'unreadable';
                },
            };
        },

        flush() {
            return new Promise((resolve) => {
                waiters.push(resolve);
                submitting = true;
                // An explicit save retries a rejected draft even without a new edit.
                if (manual && phase.kind === 'blocked') {
                    phase = { kind: 'idle', doubt: phase.doubt };
                }
                trySave(true);
            });
        },

        async setCover(image) {
            const flushed = await editor.flush();
            if (flushed.status !== 'saved' || phase.kind !== 'idle' || !stored) return 'unsaved';
            const outbox = { body: base, mark: env.store.mark(), sent: 0, doubt: false };
            phase = { kind: 'cover' };
            notify();
            const result = await env.gateway.writeCover(base, image);
            if (
                result.kind === 'saved' ||
                result.kind === 'conflict' ||
                result.kind === 'notFound'
            ) {
                receive(result, outbox, 0);
            } else {
                phase = { kind: 'idle', doubt: false };
                notify();
                trySave();
            }
            return result.kind;
        },

        resolveConflict(choice) {
            if (phase.kind !== 'conflict') return editor.flush();
            const conflict = phase;
            pullBoard();
            const before = boundBody();
            if (choice === 'keepMine') {
                const merged = rebase(base, conflict.theirs, pending);
                if (hasEntries(reportDifference(merged.report, conflict.report))) {
                    phase = { ...conflict, report: merged.report };
                    notify();
                    return editor.flush();
                }
                pending = merged.kept;
                doc = merged.course;
                addReport(merged.report);
            } else {
                pending = [];
                doc = adopt(conflict.theirs);
            }
            base = conflict.theirs;
            stored = true;
            env.store.put(conflict.theirs, conflict.mark);
            remountIfChanged(before);
            phase = { kind: 'idle', doubt: false };
            notify();
            return editor.flush();
        },

        dismissReport() {
            report = NO_REPORT;
            notify();
        },

        discardBoardEdits(item) {
            if (bound?.item === item) {
                detach(bound);
                epoch++;
            }
            stranded.delete(item);
            notify();
        },

        discardDraft() {
            if (phase.kind === 'sending' || phase.kind === 'cover') return;
            let doubt = inDoubt();
            if (bound) detach(bound);
            stranded.clear();
            clearTimeout(autosave);
            if (phase.kind === 'waiting') clearTimeout(phase.timer);
            if (phase.kind === 'conflict') {
                base = phase.theirs;
                stored = true;
                doubt = false;
                env.store.put(phase.theirs, phase.mark);
            } else if (restored?.base === base) {
                base = restored.opened;
            }
            restored = undefined;
            pending = [];
            doc = adopt(base);
            report = NO_REPORT;
            phase = { kind: 'idle', doubt };
            epoch++;
            notify();
            settle();
        },

        takeDraft() {
            pullBoard();
            return pending.length ? packDraft({ base, pending, doubt: inDoubt() }) : undefined;
        },

        checkDraft(text) {
            const draft = unpackDraft(text, ref);
            if (!draft) return 'unusable';
            return draft.base.revision === base.revision ? 'current' : 'changed';
        },

        restoreDraft(text) {
            const draft = unpackDraft(text, ref);
            if (!draft || phase.kind !== 'idle' || pending.length) return false;
            let replayed: ReturnType<typeof replay>;
            try {
                replayed = replay(adopt(draft.base), draft.pending);
            } catch {
                return false;
            }
            if (!replayed.kept.length) return false;
            if (bound) detach(bound);
            restored = { base: draft.base, opened: base };
            base = draft.base;
            pending = replayed.kept;
            doc = replayed.course;
            phase = { kind: 'idle', doubt: draft.doubt };
            epoch++;
            addReport(replayed.report);
            edited();
            return true;
        },

        close() {
            if (bound) endBinding(bound, true);
            return manual ? Promise.resolve(saveState()) : editor.flush();
        },
    };
    return editor;
}

function hasEntries(report: RebaseReport): boolean {
    return !!(
        report.skipped.length ||
        report.overwritten.length ||
        report.overwrittenFields?.length ||
        report.overwrittenAbout?.length ||
        report.overwrittenMilestones?.length
    );
}

function reportDifference(next: RebaseReport, shown: RebaseReport): RebaseReport {
    function added<T>(entries: T[], previous: T[]) {
        const seen = new Set(previous.map((entry) => JSON.stringify(entry)));
        return entries.filter((entry) => !seen.has(JSON.stringify(entry)));
    }
    return {
        skipped: added(next.skipped, shown.skipped),
        overwritten: next.overwritten.filter((item) => !shown.overwritten.includes(item)),
        overwrittenAbout: added(next.overwrittenAbout ?? [], shown.overwrittenAbout ?? []),
        overwrittenMilestones: added(
            next.overwrittenMilestones ?? [],
            shown.overwrittenMilestones ?? [],
        ),
        overwrittenFields: added(next.overwrittenFields ?? [], shown.overwrittenFields ?? []),
    };
}

function unsavedCredits(sent: Course, saved: Course) {
    const intro = sent.about?.find((field) => field.key === 'introduction');
    if (!intro) return;
    const stored = saved.about?.find((field) => field.key === 'introduction');
    for (const key of ['author', 'sourceLabel', 'sourceUrl'] as const) {
        if (intro[key] && intro[key] !== stored?.[key]) return intro;
    }
}

/** Apply edits in order. `replayOp` reports any changes it skipped. */
function replay(
    course: AdoptedCourse,
    ops: PendingOp[],
): { course: AdoptedCourse; kept: PendingOp[]; report: RebaseReport } {
    const report: RebaseReport = { skipped: [], overwritten: [] };
    const kept: PendingOp[] = [];
    for (const op of ops) {
        const result = replayOp(course, op);
        kept.push(...result.kept);
        course = result.course;
        report.skipped.push(...result.skipped);
    }
    return { course, kept, report };
}

function unreachable(value: never): never {
    throw new Error(`Unexpected value: ${JSON.stringify(value)}`);
}
