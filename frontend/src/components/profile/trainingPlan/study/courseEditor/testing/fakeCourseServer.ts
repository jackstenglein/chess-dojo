/**
 * The fake server uses the same access cases as the Go handlers in
 * backend/courseService/testdata/access_cases.json. Match Go encoding and decoding so tests
 * catch dependencies on fields the server discards.
 */
import { ListMemberCoursesResponse } from '@/api/courseApi';
import { countCourseMilestones, Course } from '@/database/course';
import { dojoCohorts, User } from '@/database/user';
import {
    COURSE_KINDS,
    CourseAbout,
    invalidCourseAboutField,
    normalizeCourseAbout,
} from '@jackstenglein/chess-dojo-common/src/database/course';
import { AxiosError, AxiosHeaders, AxiosResponse } from 'axios';
import { canShowMyCourses } from '../families';
import { CourseApi } from '../gateway';
import { readItemFacts } from '../itemPgn';
import { ITEM_MODES, MEMBER_COURSE_LIMIT, MILESTONE_TEXT_LIMIT, OFFERED_MODES } from '../model';

type GoType =
    'string' | 'int' | 'bool' | { slice: GoType } | { ptr: GoStruct } | { struct: GoStruct };
interface GoField {
    type: GoType;
    omit?: 'omitempty' | 'omitzero';
}
/** A Go struct as its JSON tags describe it. Key order is the declaration order. */
type GoStruct = Record<string, GoField>;

const validOfferedModes = new Set<string>(OFFERED_MODES);

const str: GoField = { type: 'string' };
const int: GoField = { type: 'int' };
const bool: GoField = { type: 'bool' };
const sliceOf = (type: GoType): GoField => ({ type: { slice: type } });
const strings = sliceOf('string');
const omit = (field: GoField): GoField => ({ ...field, omit: 'omitempty' });

/** backend/database/requirement.go */
const POSITION: GoStruct = {
    title: str,
    fen: str,
    limitSeconds: int,
    incrementSeconds: int,
    result: str,
    videoUrl: omit(str),
};

/** backend/database/course.go */
const COURSE_MODULE = {
    id: str,
    name: str,
    type: str,
    description: str,
    postscript: str,
    videoUrls: strings,
    pgns: strings,
    coach: str,
    positions: sliceOf({ ptr: POSITION }),
    boardOrientation: str,
} satisfies Record<keyof GoModule, GoField>;

const CHAPTER = {
    name: str,
    thumbnailFen: str,
    thumbnailOrientation: str,
    milestoneDescription: omit(str),
    milestoneTasks: omit(str),
    modules: sliceOf({ ptr: COURSE_MODULE }),
} satisfies Record<keyof GoChapter, GoField>;

const COURSE_SELLING_POINT: GoStruct = { description: str, included: bool };

const COURSE_PURCHASE_OPTION = {
    name: str,
    fullPrice: int,
    currentPrice: int,
    sellingPoints: omit(sliceOf({ struct: COURSE_SELLING_POINT })),
    courseIds: omit(strings),
} satisfies Record<keyof GoPurchaseOption, GoField>;

const COURSE_REFERENCE: GoStruct = { label: str, url: omit(str) };
const COURSE_ABOUT_FIELD: GoStruct = {
    key: str,
    title: omit(str),
    hidden: omit(bool),
    text: omit(str),
    author: omit(str),
    sourceLabel: omit(str),
    sourceUrl: omit(str),
    steps: omit(strings),
    outcomes: omit(strings),
    references: omit(sliceOf({ struct: COURSE_REFERENCE })),
};
const COURSE = {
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
    purchaseOptions: sliceOf({ struct: COURSE_PURCHASE_OPTION }),
    chapters: sliceOf({ ptr: CHAPTER }),
    imageUrl: omit(str),
    coverUrl: omit(str),
    about: omit(sliceOf({ struct: COURSE_ABOUT_FIELD })),
    videoUrl: omit(str),
    status: omit(str),
    hideChapterIndices: omit(bool),
    hideModuleIndices: omit(bool),
    allowExport: omit(bool),
    revision: omit(str),
    defaultMode: omit(str),
    offeredModes: { ...strings, omit: 'omitzero' },
    kind: omit(str),
    itemsKeyed: omit(bool),
    milestoneMode: omit(str),
    milestoneCount: omit(int),
} satisfies Record<keyof GoCourse, GoField>;

/** The structs a course body passes through, by their Go names. */
export const GO_STRUCTS = {
    Course: COURSE,
    CourseAboutField: COURSE_ABOUT_FIELD,
    CourseReference: COURSE_REFERENCE,
    CoursePurchaseOption: COURSE_PURCHASE_OPTION,
    CourseSellingPoint: COURSE_SELLING_POINT,
    Chapter: CHAPTER,
    CourseModule: COURSE_MODULE,
    Position: POSITION,
} satisfies Record<string, GoStruct>;

/** Decoding populates every field and represents nil slices and pointers as null. */
interface GoCourse {
    type: string;
    id: string;
    owner: string;
    ownerDisplayName: string;
    stripeId: string;
    name: string;
    description: string;
    whatsIncluded: string[] | null;
    color: string;
    cohorts: string[] | null;
    cohortRange: string;
    includedWithSubscription: boolean;
    availableForFreeUsers: boolean;
    purchaseOptions: GoPurchaseOption[] | null;
    chapters: (GoChapter | null)[] | null;
    imageUrl: string;
    coverUrl: string;
    about: CourseAbout | null;
    videoUrl: string;
    status: string;
    hideChapterIndices: boolean;
    hideModuleIndices: boolean;
    allowExport: boolean;
    revision: string;
    defaultMode: string;
    offeredModes: string[] | null;
    kind: string;
    itemsKeyed: boolean;
    milestoneMode: string;
    milestoneCount: number;
}
interface GoPurchaseOption {
    name: string;
    fullPrice: number;
    currentPrice: number;
    sellingPoints: { description: string; included: boolean }[] | null;
    courseIds: string[] | null;
}
interface GoChapter {
    name: string;
    thumbnailFen: string;
    thumbnailOrientation: string;
    milestoneDescription: string;
    milestoneTasks: string;
    modules: (GoModule | null)[] | null;
}
interface GoModule {
    id: string;
    name: string;
    type: string;
    description: string;
    postscript: string;
    videoUrls: string[] | null;
    pgns: string[] | null;
    coach: string;
    positions: unknown[] | null;
    boardOrientation: string;
}

class DecodeError extends Error {}

/** Match json.Unmarshal by ignoring unknown keys and rejecting incorrect JSON types. */
function decodeStruct(spec: GoStruct, value: unknown): Record<string, unknown> {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        throw new DecodeError('not an object');
    }
    const input = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [name, field] of Object.entries(spec)) {
        out[name] = decodeValue(field.type, input[name]);
    }
    return out;
}

function decodeValue(type: GoType, value: unknown): unknown {
    if (value === undefined || value === null) return zero(type);
    if (type === 'string') {
        if (typeof value !== 'string') throw new DecodeError('not a string');
        return value;
    }
    if (type === 'int') {
        if (typeof value !== 'number' || !Number.isInteger(value)) {
            throw new DecodeError('not an integer');
        }
        return value;
    }
    if (type === 'bool') {
        if (typeof value !== 'boolean') throw new DecodeError('not a boolean');
        return value;
    }
    if ('slice' in type) {
        if (!Array.isArray(value)) throw new DecodeError('not an array');
        return value.map((element) => decodeValue(type.slice, element));
    }
    return decodeStruct('ptr' in type ? type.ptr : type.struct, value);
}

function zero(type: GoType): unknown {
    if (type === 'string') return '';
    if (type === 'int') return 0;
    if (type === 'bool') return false;
    if ('struct' in type) return zeroStruct(type.struct);
    return null;
}

function zeroStruct(spec: GoStruct): Record<string, unknown> {
    return Object.fromEntries(Object.entries(spec).map(([name, f]) => [name, zero(f.type)]));
}

function isEmpty(value: unknown): boolean {
    return (
        value === '' ||
        value === 0 ||
        value === false ||
        value === null ||
        (Array.isArray(value) && value.length === 0)
    );
}

function omitted(field: GoField, value: unknown): boolean {
    if (field.omit === 'omitzero') return value == null;
    return field.omit === 'omitempty' && isEmpty(value);
}

/** Match json.Marshal by preserving declaration order and omitting empty `omitempty` fields. */
function encodeStruct(spec: GoStruct, value: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [name, field] of Object.entries(spec)) {
        if (omitted(field, value[name])) continue;
        out[name] = encodeValue(field.type, value[name]);
    }
    return out;
}

function encodeValue(type: GoType, value: unknown): unknown {
    if (value === null || typeof type === 'string') return value;
    if ('slice' in type) return (value as unknown[]).map((v) => encodeValue(type.slice, v));
    return encodeStruct('ptr' in type ? type.ptr : type.struct, value as Record<string, unknown>);
}

const utf8 = new TextEncoder();

/**
 * Estimate DynamoDB item size from the attributes dynamodbattribute writes. It omits empty
 * `omitempty` fields and stores other empty strings, empty or nil slices and nil pointers as NULL.
 */
function itemBytes(spec: GoStruct, value: Record<string, unknown>): number {
    let total = 0;
    for (const [name, field] of Object.entries(spec)) {
        if (omitted(field, value[name])) continue;
        total +=
            utf8.encode(name).length +
            attributeBytes(field.type, value[name], field.omit === 'omitzero');
    }
    return total;
}

function attributeBytes(type: GoType, value: unknown, keepEmptyList = false): number {
    if (value === null || value === '') return 1;
    if (Array.isArray(value) && value.length === 0) return keepEmptyList ? 3 : 1;
    if (type === 'string') return utf8.encode(value as string).length;
    if (type === 'bool') return 1;
    if (type === 'int') return Math.ceil(String(Math.abs(value as number)).length / 2) + 1;
    if ('slice' in type) {
        return (value as unknown[]).reduce<number>(
            (sum, element) => sum + 1 + attributeBytes(type.slice, element),
            3,
        );
    }
    const spec = 'ptr' in type ? type.ptr : type.struct;
    const fields = value as Record<string, unknown>;
    let total = 3;
    for (const [name, field] of Object.entries(spec)) {
        if (omitted(field, fields[name])) continue;
        total += 1 + utf8.encode(name).length + attributeBytes(field.type, fields[name]);
    }
    return total;
}

/** Read an empty list as nil after a round trip through dynamodbattribute. */
function persisted<T>(value: T): T {
    if (Array.isArray(value)) return (value.length ? value.map(persisted) : null) as T;
    if (value && typeof value === 'object') {
        return Object.fromEntries(
            Object.entries(value).map(([name, field]) => [name, persisted(field)]),
        ) as T;
    }
    return value;
}

const ITEM_BYTE_LIMIT = 409_600;

/** Combine two 32-bit FNV-1a hashes with different offsets into a stable 16-digit hex value. */
function contentRevision(text: string): string {
    const bytes = utf8.encode(text);
    const fnv = (offset: number) => {
        let hash = offset;
        for (const byte of bytes) hash = Math.imul(hash ^ byte, 0x01000193);
        return (hash >>> 0).toString(16).padStart(8, '0');
    };
    return fnv(0x811c9dc5) + fnv(0x01234567);
}

/**
 * Hash the base revision, a line feed and the content without the revision field. Retries
 * produce the same revision. Including the base revision prevents an old request from
 * succeeding when the content later returns to its original value.
 */
function revisionOf(course: GoCourse, base: string): string {
    const content = JSON.stringify(encodeStruct(COURSE, { ...course, revision: '' }));
    return contentRevision(`${base}\n${content}`);
}

export interface FakeResponse {
    status: number;
    body: unknown;
}

/** Error responses include the stored course for HTTP 409. */
class Refusal extends Error {
    constructor(
        readonly status: number,
        message: string,
        readonly course?: unknown,
    ) {
        super(message);
    }
}

const NOT_FOUND = 'Invalid request: course not found';
const MEMBER = 'MEMBER';
const MEMBER_TEXT_LIMIT = 100;
const MEMBER_ID_SUFFIX = /^[A-Za-z0-9_-]{8,40}$/;
const VALID_COHORTS = new Set<string>([...dojoCohorts, 'ALL_COHORTS']);

function fail(status: number, message: string): never {
    throw new Refusal(status, message);
}

function isSubscribed(user: User): boolean {
    return user.subscriptionStatus === 'SUBSCRIBED';
}

function isPublished(course: GoCourse): boolean {
    return course.status === '' || course.status === 'PUBLISHED';
}

function characters(text: string): number {
    return [...text].length;
}

interface Owner {
    username: string;
    displayName: string;
    stripeId: string;
}

/** A request the transport can delay, fail or drop. */
export type Fault =
    | { kind: 'delay'; ms: number }
    /** Process the request and discard the response. */
    | { kind: 'drop' }
    /** Bypass the handler. Omit the status to simulate network failure. */
    | { kind: 'fail'; status?: number };

export type FakeMethod = 'GET' | 'PUT' | 'LIST' | 'DELETE';

export interface FakeCourseServer {
    /** Seed a test course using Go's decoding rules without validating it. */
    seed(course: unknown): void;
    /** The stored course as GET returns it to an admin, or undefined. */
    stored(type: string, id: string): Course | undefined;
    /** The number of PUT requests that stored a course. Seeds do not count. */
    readonly writes: number;

    put(caller: User | undefined, body: unknown): FakeResponse;
    get(caller: User | undefined, type: string, id: string): FakeResponse;
    list(
        caller: User | undefined,
        request: { type: string; owner?: string; publicRoute?: boolean; startKey?: string },
    ): FakeResponse;
    delete(caller: User | undefined, type: string, id: string): FakeResponse;

    /** Simulate the signed-in caller's asynchronous course API, including Axios errors. */
    api(caller: () => User | undefined): CourseApi;
    /** Apply faults in order to the next matching request. Omit `method` to match any request. */
    schedule(fault: Fault, method?: FakeMethod): void;
    /** Every request the transport received, in order. */
    readonly requests: { method: FakeMethod; caller?: string }[];
    readonly inFlight: number;
    readonly maxInFlight: number;
}

/**
 * @param options.pageSize Read this many rows before filtering each page, as DynamoDB does. Omit
 *     to read all rows on one page.
 */
export function createFakeCourseServer(
    options: { newId?: () => string; pageSize?: number } = {},
): FakeCourseServer {
    const newId = options.newId ?? (() => crypto.randomUUID());
    const courses = new Map<string, GoCourse>();
    const key = (type: string, id: string) => `${type}/${id}`;
    let writes = 0;

    const lookup = (type: string, id: string): GoCourse | undefined => {
        const found = courses.get(key(type, id));
        return found && structuredClone(found);
    };
    const encode = (course: GoCourse) => encodeStruct(COURSE, { ...course });
    const store = (course: GoCourse) =>
        courses.set(key(course.type, course.id), {
            ...persisted(course),
            offeredModes: course.offeredModes,
        });
    // json.Unmarshal leaves the zero-valued course unchanged for a null body.
    const decodeCourse = (body: unknown) => {
        const raw: unknown = JSON.parse(JSON.stringify(body ?? null));
        return decodeValue({ struct: COURSE }, raw) as GoCourse;
    };

    const respond = (handle: () => unknown): FakeResponse => {
        try {
            return { status: 200, body: handle() };
        } catch (error) {
            if (error instanceof Refusal) {
                const { status, message, course } = error;
                return {
                    status,
                    body: course ? { code: status, message, course } : { code: status, message },
                };
            }
            throw error;
        }
    };

    /** set/main.go authorizeWrite. */
    function authorizeWrite(
        caller: User,
        course: GoCourse,
        stored: GoCourse | undefined,
        owned: number,
    ): Owner {
        if (caller.isAdmin) {
            const owner = {
                username: course.owner || stored?.owner || caller.username,
                displayName:
                    course.ownerDisplayName || stored?.ownerDisplayName || caller.displayName,
                stripeId: course.stripeId || stored?.stripeId || '',
            };
            owner.stripeId ||= caller.coachInfo?.stripeId ?? '';
            return owner;
        }
        if (course.type === MEMBER) {
            if (!isSubscribed(caller)) {
                fail(403, 'Invalid request: a subscription is required to save your own courses');
            }
            if (!stored) {
                if (owned >= MEMBER_COURSE_LIMIT) {
                    fail(
                        400,
                        `Invalid request: you can have at most ${MEMBER_COURSE_LIMIT} courses of your own`,
                    );
                }
                return { username: caller.username, displayName: caller.displayName, stripeId: '' };
            }
            if (stored.owner !== caller.username) {
                fail(403, 'Invalid request: this course belongs to someone else');
            }
            return storedOwner(stored);
        }
        if (caller.isCoach) {
            const stripeId = caller.coachInfo?.stripeId;
            if (!stripeId) fail(400, 'Invalid request: user must complete Stripe onboarding first');
            if (!stored)
                return { username: caller.username, displayName: caller.displayName, stripeId };
            if (stored.owner !== caller.username) {
                fail(403, 'Invalid request: this course belongs to someone else');
            }
            return storedOwner(stored);
        }
        return fail(403, 'Invalid request: user is not a coach or admin');
    }

    function storedOwner(stored: GoCourse): Owner {
        return {
            username: stored.owner,
            displayName: stored.ownerDisplayName,
            stripeId: stored.stripeId,
        };
    }

    /** set/main.go setNewCourseId. */
    function setNewCourseId(caller: User, course: GoCourse, owner: string) {
        if (course.type !== MEMBER) {
            course.id ||= newId();
            return;
        }
        if (!course.id) {
            course.id = `${owner}.${newId()}`;
            return;
        }
        const prefix = `${caller.isAdmin ? owner : caller.username}.`;
        const suffix = course.id.startsWith(prefix) ? course.id.slice(prefix.length) : undefined;
        if (suffix === undefined || !MEMBER_ID_SUFFIX.test(suffix)) {
            fail(
                400,
                `Invalid request: id must be \`${prefix}\` followed by 8 to 40 of A-Z, a-z, 0-9, _ and -`,
            );
        }
    }

    /** set/main.go checkCourse. */
    function checkCourse(course: GoCourse) {
        if (course.about) {
            const raw = encodeValue(COURSE.about.type, course.about) as CourseAbout;
            const invalid = invalidCourseAboutField(raw);
            if (invalid) fail(400, `Invalid request: about.${invalid} is invalid`);
            course.about = decodeValue(
                COURSE.about.type,
                normalizeCourseAbout(raw),
            ) as CourseAbout | null;
        }
        const modes = course.offeredModes ?? [];
        if (
            modes.some((mode) => !validOfferedModes.has(mode)) ||
            new Set(modes).size !== modes.length
        ) {
            fail(
                400,
                'Invalid request: offeredModes must contain only read, solve, memorize, lesson or book, each at most once',
            );
        }
        if (!['', 'off', 'chapter', 'section'].includes(course.milestoneMode)) {
            fail(400, 'Invalid request: milestoneMode must be empty, off, chapter or section');
        }
        const checkText = (value: string | undefined, field: string) => {
            if (value && value.length > MILESTONE_TEXT_LIMIT)
                fail(
                    400,
                    `Invalid request: ${field} must have at most ${MILESTONE_TEXT_LIMIT} characters`,
                );
        };
        for (const [i, chapter] of (course.chapters ?? []).entries()) {
            if (!chapter) continue;
            const path = `chapters[${i}]`;
            checkText(chapter.milestoneDescription, path + '.milestoneDescription');
            checkText(chapter.milestoneTasks, path + '.milestoneTasks');
            for (const [j, module] of (chapter.modules ?? []).entries()) {
                for (const [k, pgn] of (module?.pgns ?? []).entries()) {
                    if (!pgn.includes('StudyMilestone')) continue;
                    const { milestone } = readItemFacts(pgn);
                    const at = `${path}.modules[${j}].pgns[${k}]`;
                    checkText(milestone?.description, at + '.StudyMilestoneDescription');
                    checkText(milestone?.tasks, at + '.StudyMilestoneTasks');
                }
            }
        }
        if (course.type === MEMBER) return checkMemberCourse(course);
        if (!course.type) fail(400, 'Invalid course type: ``');
        checkStatus(course);
        if (!course.name) fail(400, 'Invalid request: course name cannot be empty');
        if (!course.description) fail(400, 'Invalid request: course description cannot be empty');
        if (!['White', 'Black', 'None'].includes(course.color)) {
            fail(400, `Invalid course color: \`${course.color}\``);
        }
        if (!course.cohorts?.length) fail(400, 'Invalid request: cohorts cannot be empty');
        for (const cohort of course.cohorts) {
            if (!VALID_COHORTS.has(cohort)) fail(400, `Invalid cohort: \`${cohort}\``);
        }
        if (!course.cohortRange) fail(400, 'Invalid request: cohortRange cannot be empty');
        const options = course.purchaseOptions ?? [];
        if (
            (course.availableForFreeUsers || !course.includedWithSubscription) &&
            options.length === 0
        ) {
            fail(
                400,
                'Invalid request: purchaseOptions cannot be empty when availableForFreeUsers is true or includedWithSubscription is false',
            );
        }
        for (const option of options) {
            if (option.fullPrice < 100) fail(400, 'Invalid request: fullPrice must be at least $1');
            if (option.currentPrice > 0 && option.currentPrice < 100) {
                fail(400, 'Invalid request: currentPrice must be at least $1 if set');
            }
            if (option.currentPrice > option.fullPrice) {
                fail(400, 'Invalid request: currentPrice must be less than or equal to fullPrice');
            }
            if ((option.sellingPoints ?? []).some((point) => !point.description)) {
                fail(400, 'Invalid request: selling point description cannot be empty');
            }
        }
    }

    /** set/main.go checkMemberCourse. */
    function checkMemberCourse(course: GoCourse) {
        const invalid = (field: string, rule: string) =>
            fail(400, `Invalid request: ${field} ${rule}`);
        const length = characters(course.name);
        if (length === 0 || length > MEMBER_TEXT_LIMIT) {
            invalid('name', `must have 1 to ${MEMBER_TEXT_LIMIT} characters`);
        }
        checkStatus(course);
        if (course.kind && !COURSE_KINDS.some((kind) => kind === course.kind)) {
            invalid('kind', 'must be empty or one of ' + COURSE_KINDS.join(', '));
        }
        if (course.defaultMode && !ITEM_MODES.some((mode) => mode === course.defaultMode)) {
            invalid('defaultMode', 'must be empty or one of ' + ITEM_MODES.join(', '));
        }
        (course.chapters ?? []).forEach((chapter, i) => {
            const field = `chapters[${i}]`;
            if (!chapter) return invalid(field, 'cannot be null');
            if (characters(chapter.name) > MEMBER_TEXT_LIMIT) {
                invalid(`${field}.name`, `must have at most ${MEMBER_TEXT_LIMIT} characters`);
            }
            (chapter.modules ?? []).forEach((module, j) => {
                const at = `${field}.modules[${j}]`;
                if (!module) return invalid(at, 'cannot be null');
                const id = characters(module.id);
                if (id === 0 || id > MEMBER_TEXT_LIMIT) {
                    invalid(`${at}.id`, `must have 1 to ${MEMBER_TEXT_LIMIT} characters`);
                }
                if (characters(module.name) > MEMBER_TEXT_LIMIT) {
                    invalid(`${at}.name`, `must have at most ${MEMBER_TEXT_LIMIT} characters`);
                }
                if (!['', 'white', 'black'].includes(module.boardOrientation)) {
                    invalid(`${at}.boardOrientation`, 'must be empty, white or black');
                }
            });
        });
    }

    function checkStatus(course: GoCourse) {
        if (!['', 'DRAFT', 'PUBLISHED'].includes(course.status)) {
            fail(400, `Invalid course status: \`${course.status}\``);
        }
    }

    /** set/main.go setDefaults and normalizeMemberCourse. */
    function setDefaults(course: GoCourse, owner: Owner): GoCourse {
        course.owner = owner.username;
        course.ownerDisplayName = owner.displayName;
        course.stripeId = owner.stripeId;
        course.status ||= 'DRAFT';
        course.color ||= 'None';
        for (const option of course.purchaseOptions ?? []) {
            if (option.courseIds?.length && !option.courseIds.includes(course.id)) {
                option.courseIds.push(course.id);
            }
        }
        if (course.type !== MEMBER) return course;
        const memberCourse = zeroStruct(COURSE) as unknown as GoCourse;
        return Object.assign(memberCourse, {
            type: course.type,
            id: course.id,
            owner: course.owner,
            ownerDisplayName: course.ownerDisplayName,
            name: course.name,
            color: 'None',
            chapters:
                course.chapters?.map((chapter) => ({
                    ...(zeroStruct(CHAPTER) as unknown as GoChapter),
                    name: chapter?.name ?? '',
                    milestoneDescription: chapter?.milestoneDescription ?? '',
                    milestoneTasks: chapter?.milestoneTasks ?? '',
                    modules:
                        chapter?.modules?.map((module) => ({
                            ...(zeroStruct(COURSE_MODULE) as unknown as GoModule),
                            id: module?.id ?? '',
                            name: module?.name ?? '',
                            type: 'PGN_VIEWER',
                            pgns: module?.pgns ?? null,
                            boardOrientation: module?.boardOrientation ?? '',
                        })) ?? null,
                })) ?? null,
            status: course.status,
            allowExport: course.allowExport,
            revision: course.revision,
            defaultMode: course.defaultMode,
            offeredModes: course.offeredModes,
            kind: course.kind,
            about: course.about,
            itemsKeyed: course.itemsKeyed,
            milestoneMode: course.milestoneMode,
        });
    }

    /** Match the DynamoDB condition in `putCourseInput`. */
    function putAllowed(course: GoCourse, base: string, requireOwner: boolean): boolean {
        const stored = courses.get(key(course.type, course.id));
        if (requireOwner && stored && stored.owner !== course.owner) return false;
        if (stored?.revision === course.revision) return true;
        if (base === '') return !stored || stored.revision === '';
        return !!stored && stored.revision === base;
    }

    /** set/main.go handler. */
    function put(caller: User | undefined, body: unknown): unknown {
        if (!caller) fail(403, 'Invalid request: username is required');
        let course: GoCourse;
        try {
            course = decodeCourse(body);
        } catch (error) {
            if (error instanceof DecodeError) {
                fail(400, 'Invalid request: body could not be unmarshalled');
            }
            throw error;
        }
        const base = course.revision;

        // Check access before lookup so the response cannot reveal whether a course exists.
        if (course.type === MEMBER && !canShowMyCourses(caller)) {
            fail(403, 'Only admins can create or change personal courses.');
        }
        if (
            !caller.isAdmin &&
            course.type === MEMBER &&
            course.id &&
            !course.id.startsWith(`${caller.username}.`)
        ) {
            fail(403, 'Invalid request: a course id must start with your username and a dot');
        }
        const stored = course.id && course.type ? lookup(course.type, course.id) : undefined;
        if (base && !stored) fail(404, 'This course no longer exists.');

        let owned = 0;
        if (course.type === MEMBER && !stored) {
            owned = [...courses.values()].filter(
                (c) => c.type === MEMBER && c.owner === caller.username,
            ).length;
        }
        const owner = authorizeWrite(caller, course, stored, owned);
        if (!stored) setNewCourseId(caller, course, owner.username);
        const aboutProvided = course.about !== null;
        checkCourse(course);
        const editable =
            (course.type === 'STUDY' && caller.isAdmin) ||
            (course.type === MEMBER &&
                caller.username === (stored?.owner ?? owner.username) &&
                course.id.startsWith(caller.username + '.') &&
                (isSubscribed(caller) || caller.isAdmin));
        if (!aboutProvided) course.about = stored?.about ?? null;
        else if (
            !editable &&
            JSON.stringify(normalizeCourseAbout(course.about)) !==
                JSON.stringify(normalizeCourseAbout(stored?.about))
        )
            fail(403, 'You do not have permission to edit this course guide.');
        course = setDefaults(course, owner);
        course.coverUrl = stored?.coverUrl ?? '';
        course.milestoneCount = countCourseMilestones(course);
        course.revision = revisionOf(course, base);

        if (itemBytes(COURSE, course as unknown as Record<string, unknown>) > ITEM_BYTE_LIMIT) {
            fail(413, 'Invalid request: the course is larger than the 400 KB a course can hold');
        }
        if (!putAllowed(course, base, !caller.isAdmin)) {
            const current = lookup(course.type, course.id);
            if (!current) fail(404, 'Invalid request: resource not found');
            authorizeWrite(caller, course, current, 0);
            throw new Refusal(
                409,
                'Invalid request: the course was changed by someone else since you loaded it',
                encode(current),
            );
        }
        store(course);
        writes++;
        return encode(course);
    }

    /** get/main.go handler, without the checkout of an anonymous purchase. */
    function get(caller: User | undefined, type: string, id: string): unknown {
        if (!type || !id) fail(400, 'Invalid request: type and id are required');
        const course = lookup(type, id);
        if (!course) fail(404, type === MEMBER ? NOT_FOUND : 'Invalid request: resource not found');
        const granted = () => ({ course: encode(course), isBlocked: false });
        const denied = () => ({ course: encode({ ...course, chapters: null }), isBlocked: true });

        if (course.type === MEMBER) {
            if (
                caller &&
                (caller.isAdmin ||
                    caller.username === course.owner ||
                    (isSubscribed(caller) && course.status === 'PUBLISHED'))
            ) {
                return granted();
            }
            return fail(404, NOT_FOUND);
        }
        if (!caller) return isPublished(course) ? denied() : fail(404, NOT_FOUND);
        if (caller.isAdmin) return granted();
        if (!isPublished(course)) fail(404, NOT_FOUND);
        if (!course.availableForFreeUsers && !isSubscribed(caller)) return denied();
        if (isSubscribed(caller) && course.includedWithSubscription) return granted();
        if (caller.purchasedCourses?.[course.id]) return granted();
        return denied();
    }

    /** Match coursetest.Summary with the fields projected by CourseSummaryIndex. */
    function summary(course: GoCourse): Record<string, unknown> {
        const row = zeroStruct(COURSE) as unknown as GoCourse;
        for (const field of [
            'type',
            'id',
            'name',
            'description',
            'whatsIncluded',
            'color',
            'cohorts',
            'cohortRange',
            'includedWithSubscription',
            'availableForFreeUsers',
            'purchaseOptions',
            'owner',
            'ownerDisplayName',
            'imageUrl',
            'coverUrl',
            'kind',
            'status',
            'milestoneCount',
        ] as const) {
            Object.assign(row, { [field]: course[field] });
        }
        return encode(row);
    }

    /** list/main.go handler. */
    function list(
        caller: User | undefined,
        request: { type: string; owner?: string; publicRoute?: boolean; startKey?: string },
    ): unknown {
        const signedIn = request.publicRoute ? undefined : caller;
        const isAdmin = !!signedIn?.isAdmin;
        // DynamoDB filters each page after reading it.
        let read: (course: GoCourse) => boolean;
        let keep: (course: GoCourse) => boolean;
        if (request.type === MEMBER) {
            if (!signedIn) fail(403, 'Invalid request: username is required');
            const owner = isAdmin && request.owner ? request.owner : signedIn.username;
            read = (c) => c.type === MEMBER;
            keep = (c) => c.owner === owner;
        } else if (request.type === '') {
            read = () => true;
            keep = (c) => c.type !== MEMBER && (isAdmin || isPublished(c));
        } else {
            read = (c) => c.type === request.type;
            keep = (c) => isAdmin || isPublished(c);
        }
        const readable = [...courses.entries()]
            .filter(([, course]) => read(course))
            .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
        const after = request.startKey ? startAfter(request.startKey) : '';
        const from = after ? readable.findIndex(([k]) => k > after) : 0;
        const start = from === -1 ? readable.length : from;
        const page = readable.slice(start, start + (options.pageSize ?? readable.length));
        const rows = page
            .map(([, course]) => course)
            .filter(keep)
            .map(summary);
        const more = start + page.length < readable.length;
        const last = page[page.length - 1]?.[1];
        // UnmarshalListOfMaps fills an empty, non-nil slice even for a page without rows.
        return {
            courses: rows,
            ...(more && {
                lastEvaluatedKey: JSON.stringify({ id: { S: last.id }, type: { S: last.type } }),
            }),
        };
    }

    /** Match repository.go by decoding the start key as a JSON representation of a DynamoDB key. */
    function startAfter(startKey: string): string {
        let parsed: unknown;
        try {
            parsed = JSON.parse(startKey);
        } catch {
            fail(400, 'Invalid request: startKey is not valid');
        }
        if (parsed === null) return '';
        if (typeof parsed !== 'object' || Array.isArray(parsed)) {
            fail(400, 'Invalid request: startKey is not valid');
        }
        const { type, id } = parsed as Record<string, { S?: unknown } | undefined>;
        // DynamoDB refuses a start key without the table's key, and the handler answers 500.
        if (typeof type?.S !== 'string' || typeof id?.S !== 'string') {
            fail(500, 'Temporary server error');
        }
        return key(type.S, id.S);
    }

    /** delete/main.go handler. */
    function remove(caller: User | undefined, type: string, id: string): unknown {
        if (!caller) fail(403, 'Invalid request: username is required');
        if (!type || !id) fail(400, 'Invalid request: type and id are required');
        const stored = lookup(type, id);
        if (type !== MEMBER) fail(400, 'Invalid request: only member courses can be deleted');
        if (!stored || (stored.owner !== caller.username && !caller.isAdmin)) fail(404, NOT_FOUND);
        courses.delete(key(type, id));
        return encode(stored);
    }

    const faults: { fault: Fault; method?: FakeMethod }[] = [];
    const requests: { method: FakeMethod; caller?: string }[] = [];
    let inFlight = 0;
    let maxInFlight = 0;

    async function transport<T>(
        method: FakeMethod,
        caller: User | undefined,
        handle: () => FakeResponse,
    ): Promise<T> {
        requests.push({ method, caller: caller?.username });
        const at = faults.findIndex((rule) => !rule.method || rule.method === method);
        const fault = at === -1 ? undefined : faults.splice(at, 1)[0].fault;
        inFlight++;
        maxInFlight = Math.max(maxInFlight, inFlight);
        try {
            if (fault?.kind === 'fail') {
                await Promise.resolve();
                throw fault.status
                    ? axiosError(fault.status, {
                          code: fault.status,
                          message: 'Temporary server error',
                      })
                    : axiosError(undefined, undefined);
            }
            const response = handle();
            if (fault?.kind === 'delay') {
                await new Promise((resolve) => setTimeout(resolve, fault.ms));
            } else {
                await Promise.resolve();
            }
            if (fault?.kind === 'drop') throw axiosError(undefined, undefined);
            if (response.status !== 200) throw axiosError(response.status, response.body);
            return response.body as T;
        } finally {
            inFlight--;
        }
    }

    const server: FakeCourseServer = {
        seed(course) {
            const decoded = decodeCourse(course);
            decoded.about = decodeValue(
                COURSE.about.type,
                normalizeCourseAbout(decoded.about),
            ) as CourseAbout | null;
            store(decoded);
        },
        stored(type, id) {
            const found = lookup(type, id);
            return found && (encode(found) as unknown as Course);
        },
        get writes() {
            return writes;
        },
        put: (caller, body) => respond(() => put(caller, body)),
        get: (caller, type, id) => respond(() => get(caller, type, id)),
        list: (caller, request) => respond(() => list(caller, request)),
        delete: (caller, type, id) => respond(() => remove(caller, type, id)),

        api(caller) {
            return {
                getCourse: async (type, id) =>
                    axiosResponse(
                        await transport('GET', caller(), () => server.get(caller(), type, id)),
                    ),
                setCourse: async (course) =>
                    axiosResponse(
                        await transport('PUT', caller(), () => server.put(caller(), course)),
                    ),
                deleteCourse: async (type, id) =>
                    axiosResponse(
                        await transport('DELETE', caller(), () =>
                            server.delete(caller(), type, id),
                        ),
                    ),
                listCourses: async (type, startKey) => {
                    const courses: Course[] = [];
                    do {
                        const page = await transport<ListMemberCoursesResponse>(
                            'LIST',
                            caller(),
                            () => server.list(caller(), { type, startKey }),
                        );
                        courses.push(...(page.courses ?? []));
                        startKey = page.lastEvaluatedKey;
                    } while (startKey);
                    return courses;
                },
                listMemberCoursePage: async (owner, startKey) =>
                    axiosResponse(
                        await transport<ListMemberCoursesResponse>('LIST', caller(), () =>
                            server.list(caller(), { type: MEMBER, owner, startKey }),
                        ),
                    ),
            };
        },
        schedule(fault, method) {
            faults.push({ fault, method });
        },
        requests,
        get inFlight() {
            return inFlight;
        },
        get maxInFlight() {
            return maxInFlight;
        },
    };
    return server;
}

function axiosResponse<T>(data: T): AxiosResponse<T> {
    return {
        data,
        status: 200,
        statusText: 'OK',
        headers: {},
        config: { headers: new AxiosHeaders() },
    };
}

function axiosError(status: number | undefined, data: unknown): AxiosError {
    const config = { headers: new AxiosHeaders() };
    if (status === undefined) return new AxiosError('Network Error', 'ERR_NETWORK', config, {});
    return new AxiosError(
        `Request failed with status code ${status}`,
        'ERR_BAD_REQUEST',
        config,
        {},
        {
            status,
            statusText: '',
            data,
            headers: {},
            config,
        },
    );
}
