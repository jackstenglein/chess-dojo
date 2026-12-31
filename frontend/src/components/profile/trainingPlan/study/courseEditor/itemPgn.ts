/**
 * Use `writeTags` to change item metadata without rewriting movetext. For board edits,
 * `takeBoardPgn` combines the new movetext with the stored item tags.
 */
import {
    STUDY_EXPORT_HEADER,
    STUDY_ITEM_HEADER,
    STUDY_STAMP_HEADER,
} from '@/components/profile/trainingPlan/study/copies';
import { Chess, CommentType, Move } from '@jackstenglein/chess';
import { parseGame } from '@jackstenglein/pgn-parser';
import {
    CourseSettings,
    DEFAULT_OFFERED_MODES,
    ImportProblem,
    ITEM_MODES,
    ItemId,
    ItemMode,
    ItemPlan,
    ItemSettings,
    ItemView,
    MilestoneText,
    MoveTexts,
    NewGame,
    OFFERED_MODES,
    PgnImport,
    SectionView,
    Side,
    STEP_KINDS,
    StepKind,
    TextResult,
    UnsafeText,
} from './model';

export const ITEM_TAGS = {
    key: 'StudyKey',
    title: 'StudyTitle',
    mode: 'StudyMode',
    side: 'StudySide',
    allowedModes: 'StudyAllowedModes',
    /** Read for older chapters. An edit replaces it with `allowedModes`. */
    offeredModes: 'StudyOfferedModes',
    defaultStep: 'StudyDefaultStep',
    guidedArrows: 'StudyGuidedArrows',
    description: 'StudyMilestoneDescription',
    tasks: 'StudyMilestoneTasks',
    /** One item stores the settings for all sections. See sectionSettings.ts. */
    sections: 'StudySectionSettings',
    order: 'StudyCourseOrder',
} as const;

/** The StudyAllowedModes value of a chapter that offers only its opening mode. */
const NO_EXTRA_MODES = 'none';
/** The same choice in StudyOfferedModes. */
const OWN_MODE_ONLY = 'own';
/** The only modes StudyOfferedModes can name. */
const OLDER_MODES: readonly ItemMode[] = ['read', 'solve', 'book'];

/** Tags a working copy carries. Import removes them, so a pasted copy becomes a fresh item. */
const COPY_TAGS = [STUDY_ITEM_HEADER, STUDY_STAMP_HEADER, STUDY_EXPORT_HEADER] as const;

/** Read mode displays plain comments and hides lesson commands. */
const LESSON_COMMANDS = {
    hint: 'dojoHint',
    wrong: 'dojoWrong',
    accepted: 'dojoAccept',
    step: 'dojoStep',
    start: 'dojoStart',
} as const;

/** The value of a command that only marks a move. */
const MARKED = '1';
const ARROWS_ON = 'on';
/** The `start` value for a lesson that hides the moves before it. */
const SKIP_EARLIER = 'skip';
const LESSON_COMMAND = new RegExp(`\\[%(?:${Object.values(LESSON_COMMANDS).join('|')}) `);

/** Remove foreign tags after import. A null entry skips translation. */
const FOREIGN_TAGS: Record<string, ((value: string) => Partial<ItemFacts>) | null> = {
    ChapterName: (value) => ({ title: value }),
    ChapterMode: (value) => (value === 'gamebook' ? { mode: 'lesson' } : {}),
    Orientation: (value) => (value === 'white' || value === 'black' ? { side: value } : {}),
    StudyName: null,
    ChapterURL: null,
};

const START_POSITION = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -';
const ITEM_ID = /^\P{Cc}{1,200}$/u;
/**
 * Match a tag and trailing whitespace through at most one line break. Accept all characters
 * in the library's `[-a-zA-Z0-9_.]` pattern. The optional line break lets both parsers read
 * multiple tags on one line.
 */
const TAG = /[ \t]*\[[ \t]*([^\s[\]"]+)\s+"((?:[^"\\]|\\.)*)"[ \t]*\][ \t]*(?:\r?\n)?/y;

/** A tag change. `null` removes the tag. Values are already escaped. */
export type TagPatch = Record<string, string | null>;

export interface ItemFacts {
    id?: ItemId;
    milestone?: MilestoneText;
    title?: string;
    mode: ItemSettings['mode'];
    side: ItemSettings['side'];
    offeredModes?: ItemSettings['offeredModes'];
    defaultStep?: ItemSettings['defaultStep'];
    guidedArrows?: ItemSettings['guidedArrows'];
}

export interface PlanDefaults {
    /** The inherited mode from the section or course. */
    mode?: ItemMode;
    /**
     * Use the module orientation for course items without a StudyKey. For a member's own game, use
     * the game's orientation.
     */
    orientation?: Side;
}

/**
 * Percent-encode tag and command values so `unescapeText` can recover the original text. Leave
 * ordinary sentences readable in the PGN. Nonempty input stays nonempty because the library drops
 * falsy command values.
 *
 * The encoding accounts for these behaviors in `@jackstenglein/chess` 2.2.21.
 * - `]` ends a command. A leading `)` produces invalid PGN, and the renderer removes a space
 *   before `)`.
 * - `\` and `"` break tag values. A line break makes `setHeader` throw.
 * - The library removes control characters, U+2028, U+2029 and U+00A0 or replaces them with
 *   spaces. It also trims leading and trailing spaces and collapses runs of spaces.
 */
export function escapeText(text: string): string {
    return text.replace(
        /[%[\]{}()\\"]|[\p{Cc}\u{2028}\u{2029}\u{A0}]|^ | $| (?= )|(?<= ) /gu,
        (char) => (char === '(' ? '%28' : char === ')' ? '%29' : encodeURIComponent(char)),
    );
}

/**
 * Decode runs of `%XX` with uppercase hex digits. Leave invalid UTF-8 such as a lone `%E9`
 * unchanged. This function never throws.
 */
export function unescapeText(value: string): string {
    return value.replace(/(?:%[0-9A-F]{2})+/g, (run) => {
        try {
            return decodeURIComponent(run);
        } catch {
            return run;
        }
    });
}

/**
 * Read mode displays unescaped PGN comments. Reject text that changes the surrounding PGN before
 * writing it. A `}` can break parsing, `[%` starts a command and `{` confuses splitters that
 * ignore the PGN grammar.
 *
 * @returns The first of `{`, `}`, `[%` found in the text, or undefined when the text is safe.
 */
export function checkPlainText(text: string): UnsafeText['found'] | undefined {
    return (['{', '}', '[%'] as const).find((unsafe) => text.includes(unsafe));
}

interface TagLine {
    name: string;
    value: string;
    line: string;
}

/**
 * Read the leading tags and return the offset of the remaining text. Skip initial whitespace and
 * any byte order mark in pasted or uploaded PGNs. A blank line ends the header.
 */
function parseHead(pgn: string): { lines: TagLine[]; end: number } {
    const lines: TagLine[] = [];
    let end = pgn.length - pgn.trimStart().length;
    for (;;) {
        TAG.lastIndex = end;
        const match = TAG.exec(pgn);
        if (!match) break;
        lines.push({ name: match[1], value: match[2], line: match[0].trim() });
        end = TAG.lastIndex;
    }
    return { lines, end };
}

/** Read raw header values without parsing moves. Use `readItemFacts` for editor tags. */
export function readTags(pgn: string): ReadonlyMap<string, string> {
    return new Map(parseHead(pgn).lines.map(({ name, value }) => [name, value]));
}

/**
 * Update item tags and preserve every byte of movetext. Replace existing tags in place and append
 * new ones after the last tag. If the PGN has no header, add one followed by a blank line.
 * Applying the same patch twice leaves the result unchanged.
 */
export function writeTags(pgn: string, patch: TagPatch): string {
    const { lines, end } = parseHead(pgn);
    const eol = pgn.includes('\r\n') ? '\r\n' : '\n';
    // Use a Map so tag names cannot collide with inherited object properties.
    const changes = new Map(Object.entries(patch));
    const written = new Set<string>();
    const next: string[] = [];
    for (const { name, line } of lines) {
        const value = changes.get(name);
        if (value === undefined) {
            next.push(line);
            continue;
        }
        if (value !== null && !written.has(name)) {
            next.push(`[${name} "${value}"]`);
        }
        written.add(name);
    }
    for (const [name, value] of changes) {
        if (value !== null && !written.has(name)) {
            next.push(`[${name} "${value}"]`);
        }
    }
    if (next.length === lines.length && next.every((line, i) => line === lines[i].line)) {
        return pgn;
    }
    const rest = pgn.slice(end).replace(/^(?:[ \t]*\r?\n)+/, '');
    return next.length ? next.join(eol) + eol + eol + rest : rest;
}

/**
 * Convert item edits into tag changes. `inherit` removes the mode tag, `auto` removes the side tag
 * and an explicit undefined `offeredModes` removes the chapter's own list.
 */
export function itemTagPatch(change: Partial<ItemFacts>): TagPatch {
    const patch: TagPatch = {};
    if (change.id !== undefined) {
        patch[ITEM_TAGS.key] = escapeText(change.id);
    }
    if (change.title !== undefined) {
        patch[ITEM_TAGS.title] = change.title ? escapeText(change.title) : null;
    }
    if (change.mode !== undefined) {
        patch[ITEM_TAGS.mode] = change.mode === 'inherit' ? null : change.mode;
    }
    if (change.side !== undefined) {
        patch[ITEM_TAGS.side] = change.side === 'auto' ? null : change.side;
    }
    if ('offeredModes' in change) {
        const { offeredModes } = change;
        patch[ITEM_TAGS.allowedModes] = offeredModes
            ? OFFERED_MODES.filter((mode) => offeredModes.includes(mode)).join(',') ||
              NO_EXTRA_MODES
            : null;
        patch[ITEM_TAGS.offeredModes] = null;
    }
    if (change.defaultStep !== undefined) {
        patch[ITEM_TAGS.defaultStep] = change.defaultStep;
    }
    if (change.guidedArrows !== undefined) {
        patch[ITEM_TAGS.guidedArrows] = change.guidedArrows ? ARROWS_ON : null;
    }
    return patch;
}

export function milestoneTagPatch(milestone: Partial<MilestoneText>): TagPatch {
    const patch: TagPatch = {};
    for (const field of ['description', 'tasks'] as const) {
        const value = milestone[field];
        if (value !== undefined) patch[ITEM_TAGS[field]] = value ? escapeText(value) : null;
    }
    return patch;
}

/**
 * Keep the board's moves, comments and ordinary tags. Replace its item tags with the stored values
 * so a stale board or manual tag edit cannot change the item's identity, title or settings.
 */
export function takeBoardPgn(stored: string, board: string): string {
    const tags = readTags(stored);
    const own: TagPatch = {};
    for (const name of Object.values(ITEM_TAGS)) {
        own[name] = tags.get(name) ?? null;
    }
    return writeTags(board, own);
}

/**
 * Ignore duplicate and unknown names. If no known name remains, inherit the course setting.
 *
 * @param known The modes the tag accepts.
 * @param none The value for an empty list.
 */
function parseModes(value: string | undefined, known: readonly ItemMode[], none: string) {
    const names = (value ?? '').toLowerCase().split(/[\s,]+/);
    const modes = known.filter((mode) => names.includes(mode));
    return modes.length > 0 || names.includes(none) ? modes : undefined;
}

/** `shared` marks an older list, in which `solve` stands for any kind of practice. */
function chapterList(tags: ReadonlyMap<string, string>) {
    const modes = parseModes(tags.get(ITEM_TAGS.allowedModes), OFFERED_MODES, NO_EXTRA_MODES);
    if (modes) return { modes, shared: false };
    const older = parseModes(tags.get(ITEM_TAGS.offeredModes), OLDER_MODES, OWN_MODE_ONLY);
    return older && { modes: older, shared: true };
}

function ownPractice(mode: ItemMode): boolean {
    return mode === 'memorize' || mode === 'lesson';
}

/** An older list must not add Solve to a chapter that opens in Memorize or Lesson. */
function readSharedList(modes: readonly ItemMode[], opening: ItemMode): ItemMode[] {
    return modes.filter((mode) => mode !== 'solve' || !ownPractice(opening));
}

/** Where a chapter's list of modes can come from, nearest first. */
export interface ModeLists {
    item?: Pick<ItemView, 'pgn' | 'settings'>;
    section?: Pick<SectionView, 'offeredModes'>;
    course?: Pick<CourseSettings, 'offeredModes'>;
}

/**
 * The modes a reader can choose for a chapter. They always include the mode it opens in. Without
 * any list, use the Reader's default choices.
 */
export function chapterModes(opening: ItemMode, { item, section, course }: ModeLists): ItemMode[] {
    const own = item?.settings.offeredModes;
    let modes: readonly ItemMode[];
    if (item && own) {
        modes = chapterList(readTags(item.pgn))?.shared ? readSharedList(own, opening) : own;
    } else if (section?.offeredModes) {
        modes = section.offeredModes;
    } else {
        modes = course?.offeredModes ?? DEFAULT_OFFERED_MODES;
        // Only newer lists distinguish Solve from Memorize and Lesson.
        if (!modes.some(ownPractice)) modes = readSharedList(modes, opening);
    }
    return ITEM_MODES.filter((mode) => mode === opening || modes.includes(mode));
}

/**
 * Match mode and side without regard to case. Unknown values default to `inherit` and `auto`.
 * Decode StudyKey and ignore it if it's empty, exceeds 200 characters or contains a control
 * character.
 */
export function readItemFacts(pgn: string): ItemFacts {
    return factsFromTags(readTags(pgn));
}

function factsFromTags(tags: ReadonlyMap<string, string>): ItemFacts {
    const facts: ItemFacts = { mode: 'inherit', side: 'auto' };
    const id = unescapeText(tags.get(ITEM_TAGS.key) ?? '');
    if (ITEM_ID.test(id)) {
        facts.id = id as ItemId;
    }
    const title = unescapeText(tags.get(ITEM_TAGS.title) ?? '');
    if (title) {
        facts.title = title;
    }
    const description = unescapeText(tags.get(ITEM_TAGS.description) ?? '');
    const tasks = unescapeText(tags.get(ITEM_TAGS.tasks) ?? '');
    if (description || tasks) facts.milestone = { description, tasks };
    const mode = tags.get(ITEM_TAGS.mode)?.toLowerCase();
    facts.mode = ITEM_MODES.find((known) => known === mode) ?? 'inherit';
    const side = tags.get(ITEM_TAGS.side)?.toLowerCase();
    facts.side = side === 'white' || side === 'black' ? side : 'auto';
    const offeredModes = chapterList(tags)?.modes;
    if (offeredModes) facts.offeredModes = offeredModes;
    const defaultStep = stepKind(tags.get(ITEM_TAGS.defaultStep));
    if (defaultStep) facts.defaultStep = defaultStep;
    if (tags.get(ITEM_TAGS.guidedArrows) === ARROWS_ON) facts.guidedArrows = true;
    return facts;
}

function stepKind(value: string | undefined): StepKind | undefined {
    const name = value?.toLowerCase();
    return STEP_KINDS.find((known) => known === name);
}

function startsFromPosition(fen: string | undefined, setup: string | undefined): boolean {
    return fen ? !fen.startsWith(START_POSITION) : setup === '1';
}

function modeFromPosition(tags: ReadonlyMap<string, string>) {
    return startsFromPosition(tags.get('FEN'), tags.get('SetUp')) ? 'solve' : 'read';
}

export function automaticMode(pgn: string) {
    return modeFromPosition(readTags(pgn));
}

/** @param chosen The mode a reader chose instead of the one the chapter opens in. */
export function resolvePlan(pgn: string, defaults: PlanDefaults, chosen?: ItemMode): ItemPlan {
    const tags = readTags(pgn);
    const facts = factsFromTags(tags);
    const preset = facts.mode === 'inherit' ? defaults.mode : facts.mode;
    const mode = chosen ?? preset ?? modeFromPosition(tags);
    const toMove = tags.get('FEN')?.split(' ')[1] === 'b' ? 'black' : 'white';
    let side: Side;
    if (facts.side !== 'auto') {
        side = facts.side;
    } else if (mode === 'memorize') {
        side = 'white';
    } else if (mode === 'read' || mode === 'book') {
        side = defaults.orientation ?? toMove;
    } else {
        side = toMove;
    }
    return { mode, side };
}

function text(value: unknown): string {
    // A command without a value parses as `true`.
    return typeof value === 'string' ? value : '';
}

/**
 * The library stores commands in the comment after a move. Read the next mainline move's
 * comment for hints and wrong-move feedback. Read the intro from the game comment.
 */
export function readMoveTexts(move: Move): MoveTexts {
    const accepted = text(move.commentDiag?.[LESSON_COMMANDS.accepted]) === MARKED;
    const step = stepKind(text(move.commentDiag?.[LESSON_COMMANDS.step]));
    return {
        comment: move.commentAfter ?? '',
        hint: unescapeText(text(move.commentDiag?.[LESSON_COMMANDS.hint])),
        wrong: unescapeText(text(move.commentDiag?.[LESSON_COMMANDS.wrong])),
        ...(accepted ? { accepted } : {}),
        ...(step ? { step } : {}),
    };
}

/**
 * Validate the plain comment with `checkPlainText` before writing any field. Reject the entire
 * patch if the comment fails. Encode hints and wrong-move text with `escapeText`. An empty string
 * deletes the text or mark because the renderer skips commands with falsy values.
 */
export function writeMoveTexts(chess: Chess, move: Move, patch: Partial<MoveTexts>): TextResult {
    if (patch.comment !== undefined) {
        const found = checkPlainText(patch.comment);
        if (found) {
            return { ok: false, error: { kind: 'unsafeText', found } };
        }
        chess.setComment(patch.comment, CommentType.After, move);
    }
    if (patch.hint !== undefined) {
        chess.setCommand(LESSON_COMMANDS.hint, escapeText(patch.hint), move);
    }
    if (patch.wrong !== undefined) {
        chess.setCommand(LESSON_COMMANDS.wrong, escapeText(patch.wrong), move);
    }
    if (patch.accepted !== undefined) {
        chess.setCommand(LESSON_COMMANDS.accepted, patch.accepted ? MARKED : '', move);
    }
    if (patch.step !== undefined) {
        chess.setCommand(LESSON_COMMANDS.step, patch.step, move);
    }
    return { ok: true };
}

/** Older lessons have no default tag and still ask for every student move. */
export function readDefaultStep(chess: Chess): StepKind {
    return stepKind(chess.header().getRawValue(ITEM_TAGS.defaultStep)) ?? 'question';
}

export function readGuidedArrows(chess: Chess): boolean {
    return chess.header().getRawValue(ITEM_TAGS.guidedArrows) === ARROWS_ON;
}

/** Update the board's copy of the tag. The draft keeps the stored one. */
export function writeGuidedArrows(chess: Chess, shown: boolean): void {
    chess.setHeader(ITEM_TAGS.guidedArrows, shown ? ARROWS_ON : '');
}

/** The start marker follows its mainline move when the author edits the game. */
export function readLessonStart(chess: Chess): { move: Move; skipEarlier: boolean } | undefined {
    const move = chess.history().find((move) => startMark(move));
    return move && { move, skipEarlier: startMark(move) === SKIP_EARLIER };
}

/**
 * Start the lesson after a mainline move. Null starts it at the beginning of the game.
 *
 * @param skipEarlier Hide the moves before the start. Omit it to keep the author's last choice.
 */
export function writeLessonStart(
    chess: Chess,
    start: Move | null,
    skipEarlier = readLessonStart(chess)?.skipEarlier ?? false,
): void {
    // A mark in a variation would move the start if the author promotes that variation.
    for (const move of allMoves(chess.history())) {
        if (move !== start && startMark(move)) {
            chess.setCommand(LESSON_COMMANDS.start, '', move);
        }
    }
    if (start) chess.setCommand(LESSON_COMMANDS.start, skipEarlier ? SKIP_EARLIER : MARKED, start);
}

function startMark(move: Move): string | undefined {
    const value = text(move.commentDiag?.[LESSON_COMMANDS.start]);
    return value === MARKED || value === SKIP_EARLIER ? value : undefined;
}

function allMoves(line: Move[]): Move[] {
    return line.flatMap((move) => [move, ...move.variations.flatMap(allMoves)]);
}

/** Read mode shows the plain PGN game comment before the first move. */
export function readIntro(chess: Chess): string {
    return chess.getComment(CommentType.After, null);
}

export function writeIntro(chess: Chess, intro: string): TextResult {
    const found = checkPlainText(intro);
    if (found) {
        return { ok: false, error: { kind: 'unsafeText', found } };
    }
    chess.setComment(intro, CommentType.After, null);
    return { ok: true };
}

interface Line {
    variations: Line[][];
}

function countMoves(line: Line[]): number {
    return line.reduce(
        (total, move) => total + 1 + move.variations.reduce((n, v) => n + countMoves(v), 0),
        0,
    );
}

function messageOf(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

/**
 * Check the board PGN before copying it into the draft. Other editors can bypass `checkPlainText`
 * by calling `chess.setComment` directly. The chess library can drop moves after an invalid move
 * without reporting an error.
 *
 * @returns ok if the PGN parses and the total move count across all lines matches the live game.
 */
export function checkSnapshot(
    chess: Chess,
    pgn: string,
): { ok: true } | { ok: false; detail: string } {
    let reloaded: Chess;
    try {
        reloaded = new Chess({ pgn });
    } catch (error) {
        return { ok: false, detail: messageOf(error) };
    }
    const expected = countMoves(chess.history());
    const actual = countMoves(reloaded.history());
    return actual === expected
        ? { ok: true }
        : { ok: false, detail: `The PGN reads ${actual} of ${expected} moves.` };
}

// Keep escaped quotes inside tag values.
const TAG_LINE = /\[\s*([^\s"\]]*)[^"\]\n]*"(?:[^"\\]|\\.)*"[^\]\n]*\]?/y;

/**
 * Split games in one pass. Trim each game at both ends and preserve the rest verbatim. Ignore
 * everything in brace comments through the next `}` and in semicolon comments through the end of
 * the line.
 *
 * After movetext, a tag at the start of a line starts a new game. After a header alone, require a
 * blank line and an `Event` tag. Games without headers stay together because their boundaries are
 * ambiguous.
 */
function splitGames(text: string): string[] {
    const games: string[] = [];
    let start = -1;
    let hasMovetext = false;
    let newlines = 0;
    let atLineStart = true;
    let i = 0;
    while (i < text.length) {
        const char = text[i];
        if (/\s/.test(char)) {
            if (char === '\n') {
                atLineStart = true;
                newlines++;
            }
            i++;
            continue;
        }
        if (char === '[' && atLineStart) {
            TAG_LINE.lastIndex = i;
            const tag = TAG_LINE.exec(text);
            if (start >= 0 && (hasMovetext || (newlines >= 2 && tag?.[1] === 'Event'))) {
                games.push(text.slice(start, i).trimEnd());
                start = -1;
                hasMovetext = false;
            }
            if (start < 0) start = i;
            i += tag ? tag[0].length : 1;
        } else {
            if (start < 0) start = i;
            hasMovetext = true;
            if (char === '{') {
                const close = text.indexOf('}', i + 1);
                i = close < 0 ? text.length : close + 1;
            } else if (char === ';') {
                const end = text.indexOf('\n', i);
                i = end < 0 ? text.length : end;
            } else {
                i++;
            }
        }
        atLineStart = false;
        newlines = 0;
    }
    if (start >= 0) games.push(text.slice(start).trimEnd());
    return games;
}

/** Decode `\"` as `"` and `\\` as `\` in tag values. */
function decodeTagValue(value: string): string {
    return value.replace(/\\(.)/g, '$1');
}

function isKnownName(name: string | undefined): name is string {
    return !!name && !/^\?+$/.test(name);
}

export function isEmptyPage(game: Chess): boolean {
    const header = game.header();
    return (
        !game.history().length &&
        !startsFromPosition(header.getRawValue('FEN'), header.getRawValue('SetUp'))
    );
}

/**
 * Preserve the movetext. Use one-based game numbers to report parsing failures and
 * games the chess library cut short.
 *
 * Explicit StudyTitle, StudyMode and StudySide tags override foreign tags. Fall back
 * to `White vs Black` when both names are known. Strip foreign, item and working copy
 * tags so `addItems` assigns a fresh ID.
 */
export function readPgnImport(pgn: string): PgnImport {
    const games: NewGame[] = [];
    const problems: ImportProblem[] = [];
    const sections: NonNullable<PgnImport['sections']> = [];
    const studyNames = new Set<string>();
    for (const [index, source] of splitGames(pgn).entries()) {
        const game = index + 1;
        const tags = readTags(source);
        studyNames.add(decodeTagValue(tags.get('StudyName') ?? '').trim());
        let parsed: ReturnType<typeof parseGame>;
        let chess: Chess;
        try {
            parsed = parseGame(source);
            chess = new Chess({ pgn: source });
        } catch (error) {
            problems.push({ game, kind: 'unreadable', detail: messageOf(error) });
            continue;
        }
        const seen = countMoves(parsed.moves);
        const kept = countMoves(chess.history());
        if (kept < seen) {
            problems.push({
                game,
                kind: 'cutShort',
                readMoves: kept,
                detail: `Read ${kept} of ${seen} moves.`,
            });
            continue;
        }
        const item = newGame(source, tags);
        if (isEmptyPage(chess)) {
            item.emptyPage = true;
            const event = tags.get('Event');
            const heading =
                !item.title && isKnownName(event)
                    ? { ...item, title: decodeTagValue(event) }
                    : item;
            if (!sections.length && games.length) sections.push({ games: [...games] });
            const comment = parsed.gameComment;
            const keep =
                comment &&
                Object.entries(comment).some(
                    ([key, value]) => key !== 'comment' || text(value).trim().length > 0,
                );
            sections.push({ heading, games: keep ? [heading] : [] });
        } else {
            sections.at(-1)?.games.push(item);
        }
        games.push(item);
    }
    const [studyName] = studyNames;
    return {
        games,
        problems,
        ...(studyNames.size === 1 && studyName ? { studyName } : {}),
        ...(sections.length ? { sections } : {}),
    };
}

function newGame(pgn: string, tags: ReadonlyMap<string, string>): NewGame {
    const foreign: Partial<ItemFacts> = {};
    for (const [name, translate] of Object.entries(FOREIGN_TAGS)) {
        const value = tags.get(name);
        if (translate && value !== undefined) {
            Object.assign(foreign, translate(decodeTagValue(value)));
        }
    }
    const own = readItemFacts(pgn);
    const settings: Partial<ItemSettings> = {};
    const mode = own.mode !== 'inherit' ? own.mode : foreign.mode;
    const side = own.side !== 'auto' ? own.side : foreign.side;
    if (mode) settings.mode = mode;
    if (side) settings.side = side;
    const list = chapterList(tags);
    // The import saves a new list, so read an older one the way its chapter did.
    if (list) {
        settings.offeredModes =
            list.shared && mode && mode !== 'inherit'
                ? readSharedList(list.modes, mode)
                : list.modes;
    }
    // Preserve questions in older Reader lessons, even if the import defaults to Guided.
    const defaultStep =
        own.defaultStep ??
        (own.mode === 'lesson' || LESSON_COMMAND.test(pgn) ? 'question' : undefined);
    if (defaultStep) settings.defaultStep = defaultStep;
    if (own.guidedArrows) settings.guidedArrows = true;

    const white = tags.get('White');
    const black = tags.get('Black');
    const players =
        isKnownName(white) && isKnownName(black)
            ? `${decodeTagValue(white)} vs ${decodeTagValue(black)}`
            : undefined;
    const title = own.title ?? foreign.title ?? players;

    const removed: TagPatch = {};
    for (const name of [...Object.keys(FOREIGN_TAGS), ...Object.values(ITEM_TAGS), ...COPY_TAGS]) {
        removed[name] = null;
    }
    return {
        pgn: writeTags(pgn, removed),
        ...(title ? { title } : {}),
        ...(own.milestone ? { milestone: own.milestone } : {}),
        settings,
    };
}

/** Start an empty game at the given FEN or the initial position. */
export function blankGame(
    fen?: string,
): { ok: true; game: NewGame } | { ok: false; detail: string } {
    try {
        const chess = new Chess(fen ? { fen } : undefined);
        return { ok: true, game: { pgn: chess.renderPgn(), settings: {} } };
    } catch (error) {
        return { ok: false, detail: messageOf(error) };
    }
}
