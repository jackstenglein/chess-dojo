import type { CourseApiContextType } from '@/api/courseApi';
import { Course, CourseModuleType, CourseStatus, CourseType } from '@/database/course';
import { Requirement } from '@/database/requirement';
import { SubscriptionStatus, User } from '@/database/user';
import { renderWithIntl } from '@/i18n/intl.test';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { useNavigationGuard } from 'next-navigation-guard';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { courseStore, deleteCourse, newCourse, openCourse, readCourse } from '../courseEditor';
import { createFakeCourseServer, FakeCourseServer } from '../courseEditor/testing/fakeCourseServer';
import { allowSubscriberCourses } from '../courseEditor/testing/memberCourses';
import { polgarTask } from '../overviewFixtures';
import { CourseManagePage } from './CourseManagePage';
import { handOver } from './sessionHandoff';

beforeEach(allowSubscriberCourses);

type GuardOptions = Parameters<typeof useNavigationGuard>[0];

const mocks = vi.hoisted(() => ({
    server: undefined as unknown as FakeCourseServer,
    user: undefined as unknown as User,
    push: vi.fn(),
    cover: vi.fn<CourseApiContextType['setCourseCover']>(),
    guard: undefined as GuardOptions | undefined,
    query: '',
    tasks: [] as Requirement[],
}));

vi.mock('next/navigation', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    useSearchParams: () => new URLSearchParams(mocks.query),
}));
vi.mock('@/api/cache/requirements', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    useRequirements: () => ({ requirements: mocks.tasks, isLoaded: true }),
}));

vi.mock('next-navigation-guard', () => ({
    useNavigationGuard: (options: GuardOptions) => {
        mocks.guard = options;
        return { active: false, accept: vi.fn(), reject: vi.fn() };
    },
}));
const api = () => ({ ...mocks.server.api(() => mocks.user), setCourseCover: mocks.cover });

vi.mock('@/api/Api', () => ({ useApi: () => api() }));
vi.mock('@/api/courseApi', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    deleteCourse: (type: string, id: string) => api().deleteCourse(type, id),
    listMemberCoursePage: (owner?: string, startKey?: string) =>
        api().listMemberCoursePage(owner, startKey),
}));
vi.mock('@/auth/Auth', () => ({
    AuthStatus: { Loading: 'Loading', Authenticated: 'Authenticated' },
    useAuth: () => ({ user: mocks.user, status: 'Authenticated' }),
}));
vi.mock('@/hooks/useRouter', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('@/components/navigation/Link', () => ({
    Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
        <a href={href} {...rest}>
            {children}
        </a>
    ),
}));

const member = {
    username: 'member',
    displayName: 'Member',
    isAdmin: false,
    subscriptionStatus: SubscriptionStatus.Subscribed,
} as User;
const admin = { ...member, username: 'admin', isAdmin: true } as User;

const REF = { type: 'MEMBER', id: 'member.polgar-0001' };

function item(key: string, title: string, moves = '1. e4 e5 *'): string {
    return `[StudyKey "${key}"]\n[StudyTitle "${title}"]\n\n${moves}`;
}

function module(id: string, pgns: string[]) {
    return {
        id,
        name: '',
        type: CourseModuleType.PgnViewer,
        description: '',
        postscript: '',
        pgns,
        coach: '',
        boardOrientation: 'white' as const,
    };
}

function polgar(): Course {
    return {
        type: CourseType.Member,
        id: REF.id,
        owner: 'member',
        ownerDisplayName: 'Member',
        stripeId: '',
        name: 'Polgar mates',
        description: '',
        color: 'None',
        cohorts: [],
        cohortRange: '',
        includedWithSubscription: false,
        availableForFreeUsers: false,
        status: CourseStatus.Draft,
        itemsKeyed: true,
        chapters: [
            {
                name: 'Mate in one',
                modules: [
                    module('s1', [
                        item('p1', 'Problem 1'),
                        item('p2', 'Problem 2'),
                        item('p3', 'Problem 3'),
                    ]),
                ],
            },
            { name: 'Mate in two', modules: [module('s2', [item('p4', 'Problem 4')])] },
        ],
    };
}

/** Read the saved course in the Reader's format. */
function stored() {
    const course = mocks.server.stored(REF.type, REF.id);
    if (!course) throw new Error('not stored');
    return readCourse(course);
}

/** Return the raw course from the server. */
function serverCourse(ref: { type: string; id: string } = REF): Course {
    const course = mocks.server.stored(ref.type, ref.id);
    if (!course) throw new Error('not stored');
    return course;
}

/** Simulate a request to navigate to the games page. */
function otherPage() {
    const confirm = mocks.guard?.confirm;
    if (!confirm) throw new Error('no navigation guard');
    return confirm({ to: '/games', type: 'push' });
}

function storedItem(title: string) {
    const found = stored()
        .sections.flatMap((s) => s.items)
        .find((view) => view.title === title);
    if (!found) throw new Error(`no item ${title}`);
    return found;
}

function rowOf(title: string): HTMLElement {
    const row = within(screen.getByRole('tabpanel'))
        .getByText(title)
        .closest<HTMLElement>('[role="row"]');
    if (!row) throw new Error(`no row for ${title}`);
    return row;
}

function choose(combobox: HTMLElement, option: string) {
    fireEvent.mouseDown(combobox);
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: option }));
}

function tab(name: string) {
    fireEvent.click(screen.getByRole('tab', { name }));
}

function openChapter(title: string) {
    if (screen.queryByTestId('selected-item')) closeChapter();
    tab('Content');
    fireEvent.click(within(rowOf(title)).getByText(title));
}

function closeChapter() {
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
}

function titleField() {
    const title = screen.queryByRole<HTMLInputElement>('textbox', { name: 'Course title' });
    if (title) return title;
    tab('Reader Overview');
    return screen.getByRole<HTMLInputElement>('textbox', { name: 'Course title' });
}

async function openedTitle() {
    fireEvent.click(await screen.findByRole('tab', { name: 'Reader Overview' }));
    return titleField();
}

function dragChapter(from: string, to: string) {
    const handle = rowOf(from).querySelector('[draggable=true]');
    if (!handle) throw Error('Missing drag handle');
    fireEvent.dragStart(handle);
    fireEvent.dragOver(rowOf(to));
    fireEvent.drop(rowOf(to));
    fireEvent.dragEnd(handle);
}

function toggleAdvanced() {
    fireEvent.click(screen.getByRole('switch', { name: 'Advanced' }));
}

async function openPage(ref = REF) {
    renderWithIntl(<CourseManagePage courseRef={ref} />);
    await screen.findByText('Problem 1');
}

const COVER_PNG =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a1bcAAAAASUVORK5CYII=';

const COVER_WEBP =
    'UklGRlwAAABXRUJQVlA4WAoAAAAQAAAAAAAAAAAAQUxQSAIAAAAAgFZQOCA0AAAA8AEAnQEqAQABAAEAHCWgAnS6AfgABEwAAP71uH/+mkeNI8aR8XD/7oE/dAn7oE/9zaAAAA==';

/** Happy DOM has no image decoder or canvas encoder. */
function decodedCover(width: number, height: number) {
    const drawImage = vi.fn();
    vi.spyOn(HTMLImageElement.prototype, 'src', 'set').mockImplementation(function (
        this: HTMLImageElement,
    ) {
        queueMicrotask(() => this.dispatchEvent(new Event('load')));
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
        vi.fn().mockReturnValue({ drawImage }),
    );
    const encoded = new Blob([Uint8Array.from(atob(COVER_WEBP), (c) => c.charCodeAt(0))], {
        type: 'image/webp',
    });
    const encode = vi
        .spyOn(HTMLCanvasElement.prototype, 'toBlob')
        .mockImplementation((callback) => callback(encoded));
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:course-cover-input');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.stubGlobal(
        'Image',
        class extends Image {
            get naturalWidth() {
                return width;
            }
            get naturalHeight() {
                return height;
            }
            decode() {
                return Promise.resolve();
            }
        },
    );
    return { drawImage, encode };
}

function selectCover(name = 'Upload cover') {
    const bytes = Uint8Array.from(atob(COVER_PNG), (char) => char.charCodeAt(0));
    fireEvent.change(screen.getByLabelText(name, { selector: 'input' }), {
        target: { files: [new File([bytes], 'cover.png', { type: 'image/png' })] },
    });
}

async function done() {
    if (screen.queryByTestId('selected-item')) closeChapter();
    fireEvent.click(screen.getByText('Done', { selector: 'button' }));
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/study'));
}

describe('CourseManagePage', () => {
    beforeEach(() => {
        window.localStorage.clear();
        mocks.server = createFakeCourseServer();
        mocks.user = member;
        mocks.push.mockReset();
        mocks.cover.mockReset();
        mocks.query = '';
        mocks.tasks = [];
        const seeded = mocks.server.put(member, polgar());
        if (seeded.status !== 200) throw new Error(JSON.stringify(seeded.body));
    });

    it('opens Content first and keeps course details and settings on separate tabs', async () => {
        await openPage();
        expect(screen.getByRole('tab', { name: 'Content', selected: true })).toBeVisible();
        expect(screen.getByRole('button', { name: 'Add chapters' })).toBeVisible();
        expect(screen.queryByRole('switch', { name: 'Advanced' })).toBeNull();
        expect(screen.queryByRole('textbox', { name: 'Introduction' })).toBeNull();
        expect(screen.queryByRole('combobox', { name: 'Default mode' })).toBeNull();

        tab('Reader Overview');
        expect(screen.getByRole('tabpanel', { name: 'Reader Overview' })).toBeVisible();
        expect(screen.getByRole('combobox', { name: 'Course type' })).toBeVisible();
        expect(screen.getByRole('button', { name: 'Upload cover' })).toBeVisible();
        expect(screen.queryByRole('textbox', { name: 'Reference 1' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Delete course' })).toBeNull();

        tab('Contents Page');
        expect(screen.getByRole('tabpanel', { name: 'Contents Page' })).toBeVisible();
        expect(screen.getByRole('textbox', { name: 'Introduction' })).toBeVisible();
        expect(screen.getByRole('textbox', { name: 'Author' })).toBeVisible();
        expect(screen.queryByRole('textbox', { name: 'Course title' })).toBeNull();
        tab('Course Settings');
        expect(screen.getByRole('tabpanel', { name: 'Course Settings' })).toBeVisible();
        expect(screen.getByRole('combobox', { name: 'Who can open this course' })).toBeVisible();
        expect(screen.getByRole('combobox', { name: 'Default mode' })).toBeVisible();
        expect(screen.getByRole('switch', { name: 'Students can switch modes' })).toBeEnabled();
        expect(screen.getByRole('switch', { name: 'Allow PGN export' })).toBeEnabled();
        expect(screen.getByRole('group', { name: 'Milestone unit' })).toBeVisible();
        expect(screen.getByRole('button', { name: 'Delete course' })).toBeVisible();
        expect(screen.queryByRole('switch', { name: 'Advanced' })).toBeNull();

        tab('Content');
        expect(screen.getByRole('button', { name: 'Add chapters' })).toBeVisible();
    });

    it('keeps PGN export and chapter milestones when the author changes the course title', async () => {
        mocks.server.seed({ ...polgar(), allowExport: true, milestoneMode: 'chapter' });
        await openPage();
        tab('Course Settings');
        expect(screen.getByRole('switch', { name: 'Allow PGN export' })).toBeChecked();
        expect(screen.getByRole('button', { name: 'Each chapter', pressed: true })).toBeVisible();

        const title = titleField();
        fireEvent.change(title, { target: { value: 'Rook endings' } });
        fireEvent.blur(title);
        await done();
        expect(serverCourse()).toMatchObject({
            name: 'Rook endings',
            milestoneMode: 'chapter',
            allowExport: true,
        });
    });

    it('keeps Advanced in the import dialog when an admin reopens it', async () => {
        mocks.user = admin;
        await openPage();
        expect(screen.queryByRole('switch', { name: 'Advanced' })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Add chapters' }));
        expect(screen.getByRole('switch', { name: 'Advanced' })).not.toBeChecked();
        toggleAdvanced();
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        expect(screen.queryByRole('switch', { name: 'Advanced' })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Add chapters' }));
        expect(
            within(screen.getByRole('dialog')).getByRole('switch', { name: 'Advanced' }),
        ).toBeChecked();
        toggleAdvanced();
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        expect(screen.getByRole('tab', { name: 'Content', selected: true })).toBeVisible();
    });

    it('opens additional fields on Contents Page and saves the five answers', async () => {
        await openPage();
        tab('Contents Page');
        const toggle = screen.getByRole('button', { name: 'Additional fields' });
        expect(toggle).toHaveAttribute('aria-expanded', 'false');
        fireEvent.click(toggle);
        expect(toggle).toHaveAttribute('aria-expanded', 'true');
        const type = (label: string, text: string) => {
            const field = screen.getByLabelText(label, { selector: 'input, textarea' });
            fireEvent.change(field, { target: { value: text } });
            fireEvent.blur(field);
            return field;
        };
        type('Introduction', 'Study two endgames.');
        type(
            'How should the reader work through one item?',
            'Set up the position.\nPlay for a draw.',
        );
        type(
            'How long should readers try before checking their work or moving on?',
            'Check after two minutes.',
        );
        type(
            'What should the reader be able to spot, explain or do afterward?',
            'Find the opposition.',
        );
        type('Reference 1', 'Workbook');
        expect(type('Link 1 (optional)', 'javascript:alert(1)')).toHaveAttribute(
            'aria-invalid',
            'true',
        );
        type('Link 1 (optional)', 'https://example.org/collection');
        tab('Reader Overview');
        const kind = screen.getByRole('combobox', { name: 'Course type' });
        choose(kind, 'Middlegame & Strategy');
        tab('Contents Page');
        expect(
            screen.getByText(/Which plans or candidate moves should they compare/),
        ).toBeVisible();
        await done();
        expect(serverCourse()).toMatchObject({
            kind: 'middlegame',
            about: [
                { key: 'introduction', text: 'Study two endgames.' },
                { key: 'steps', steps: ['Set up the position.', 'Play for a draw.'] },
                { key: 'whenToCheck', text: 'Check after two minutes.' },
                { key: 'outcomes', outcomes: ['Find the opposition.'] },
                {
                    key: 'references',
                    references: [{ label: 'Workbook', url: 'https://example.org/collection' }],
                },
            ],
        });
    });

    it('shows the saved introduction in the editor and preview with additional fields collapsed', async () => {
        mocks.server.seed({
            ...polgar(),
            about: [{ key: 'introduction', text: 'Study the rook ending.' }],
        });
        await openPage();
        tab('Contents Page');
        const toggle = screen.getByRole('button', { name: 'Additional fields' });
        expect(toggle).toHaveAttribute('aria-expanded', 'false');
        expect(screen.getByRole('textbox', { name: 'Introduction' })).toHaveValue(
            'Study the rook ending.',
        );
        const preview = within(screen.getByRole('region', { name: 'Live preview' }));
        expect(preview.getByText('Study the rook ending.')).toBeVisible();
        fireEvent.click(toggle);
        expect(screen.getByRole('textbox', { name: 'Reference 1' })).toBeVisible();
    });

    it('retains field titles, visibility, order and hidden answers when the course is saved', async () => {
        mocks.server.seed({
            ...polgar(),
            about: [
                { key: 'introduction', text: 'Rook endings' },
                { key: 'steps', steps: ['Set up both kings.'] },
                { key: 'outcomes', outcomes: ['Recognize opposition.'] },
            ],
        });
        await openPage();
        tab('Contents Page');
        fireEvent.click(screen.getByRole('button', { name: 'Additional fields' }));
        const question = screen.getByRole('textbox', {
            name: 'What should the reader be able to spot, explain or do afterward?',
        });
        const section = question.closest('section');
        if (!section) throw new Error('Missing outcome editor');
        const region = within(section);
        fireEvent.click(region.getByText('Display options'));
        const rename = region.getByRole('textbox', { name: 'Title shown to readers' });
        fireEvent.change(rename, { target: { value: 'Endgame skills' } });
        fireEvent.blur(rename);
        fireEvent.click(region.getByRole('button', { name: 'Move Endgame skills up' }));
        fireEvent.click(region.getByRole('button', { name: 'Move Endgame skills up' }));
        fireEvent.click(region.getByRole('checkbox', { name: 'Hide from Contents' }));
        expect(question).toHaveValue('Recognize opposition.');
        await done();
        expect(serverCourse()).toMatchObject({
            about: [
                { key: 'introduction' },
                {
                    key: 'outcomes',
                    title: 'Endgame skills',
                    hidden: true,
                    outcomes: ['Recognize opposition.'],
                },
                { key: 'steps' },
                { key: 'whenToCheck' },
                { key: 'references' },
            ],
        });
    });

    it('offers a cover to the owner and rejects oversized and corrupt files before upload', async () => {
        await openPage();
        tab('Reader Overview');
        const input = screen.getByLabelText('Upload cover', { selector: 'input' });
        fireEvent.change(input, {
            target: {
                files: [
                    new File([new Uint8Array(25 * 1024 * 1024 + 1)], 'large.png', {
                        type: 'image/png',
                    }),
                ],
            },
        });
        expect(await screen.findByText(/choose an image of 25 MiB or less/i)).toBeInTheDocument();
        fireEvent.change(input, {
            target: { files: [new File(['hello'], 'invalid.png', { type: 'image/png' })] },
        });
        expect(await screen.findByText(/valid PNG, JPEG or WebP/i)).toBeInTheDocument();
        expect(serverCourse().coverUrl).toBeUndefined();
        expect(mocks.cover).not.toHaveBeenCalled();
    });

    it.each([
        [16_385, 1],
        [1, 16_385],
        [8001, 8000],
    ])('rejects a %i × %i cover before sending its bytes', async (width, height) => {
        decodedCover(width, height);
        const decode = vi.spyOn(Image.prototype, 'decode');
        try {
            await openPage();
            tab('Reader Overview');
            selectCover();
            expect(
                await screen.findByText(/choose an image no larger than 16,384 pixels per side/i),
            ).toBeInTheDocument();
            expect(decode).not.toHaveBeenCalled();
            expect(mocks.cover).not.toHaveBeenCalled();
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it('uploads the encoded cover from a 50 MP phone photo larger than 2 MiB', async () => {
        const { drawImage } = decodedCover(8192, 6144);
        const photo = new File(
            [new Uint8Array([0xff, 0xd8, 0xff]), new Uint8Array(4 * 1024 * 1024)],
            'phone.jpg',
            { type: 'image/jpeg' },
        );
        try {
            await openPage();
            tab('Reader Overview');
            fireEvent.change(screen.getByLabelText('Upload cover', { selector: 'input' }), {
                target: { files: [photo] },
            });
            await waitFor(() => expect(mocks.cover).toHaveBeenCalledTimes(1));
            expect(mocks.cover.mock.calls[0]?.[3]).toBe(COVER_WEBP);
            expect(drawImage).toHaveBeenCalledWith(
                expect.any(Image),
                1024,
                0,
                6144,
                6144,
                0,
                0,
                768,
                768,
            );
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it('explains a size refusal without offering to retry the same image', async () => {
        decodedCover(4096, 4096);
        mocks.cover.mockRejectedValue({ isAxiosError: true, response: { status: 413, data: {} } });
        try {
            await openPage();
            tab('Reader Overview');
            selectCover();
            expect(await screen.findByText(/server rejected the size/i)).toBeInTheDocument();
            expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
            expect(mocks.cover).toHaveBeenCalledTimes(1);
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it('retries the encoded centered square bytes after a lost response', async () => {
        const { drawImage, encode } = decodedCover(2400, 1200);
        mocks.cover.mockRejectedValue(new Error('offline'));
        try {
            await openPage();
            tab('Reader Overview');
            selectCover();
            const retry = await screen.findByRole('button', { name: 'Try again' });
            expect(mocks.cover.mock.calls[0]?.[3]).toBe(COVER_WEBP);
            expect(drawImage).toHaveBeenCalledWith(
                expect.any(Image),
                600,
                0,
                1200,
                1200,
                0,
                0,
                768,
                768,
            );
            fireEvent.click(retry);
            await waitFor(() => expect(mocks.cover).toHaveBeenCalledTimes(2));
            expect(mocks.cover.mock.calls[1]?.[3]).toBe(COVER_WEBP);
            expect(encode).toHaveBeenCalledTimes(1);
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it.each(['decode', 'encode'])(
        'keeps the old cover when a valid-looking file fails to %s',
        async (failure) => {
            const { encode } = decodedCover(20, 16);
            if (failure === 'decode')
                vi.spyOn(Image.prototype, 'decode').mockRejectedValue(new Error());
            else encode.mockImplementation((done) => done(null));
            try {
                mocks.server.seed({ ...serverCourse(), coverUrl: '/old.png' });
                await openPage();
                tab('Reader Overview');
                selectCover('Replace cover');
                expect(await screen.findByText(/valid PNG, JPEG or WebP/i)).toBeInTheDocument();
                expect(screen.getByRole('button', { name: 'Replace cover' })).toBeEnabled();
                expect(mocks.cover).not.toHaveBeenCalled();
            } finally {
                vi.unstubAllGlobals();
            }
        },
    );

    it('uploads, replaces and removes the cover against the latest saved revision', async () => {
        const { drawImage } = decodedCover(9, 13);
        let changes = 0;
        mocks.cover.mockImplementation(async (type, id, revision, body) => {
            const current = serverCourse({ type, id });
            expect(current.revision).toBe(revision);
            expect(body === null || body === COVER_WEBP).toBe(true);
            const updated = {
                ...current,
                coverUrl: body === null ? undefined : `/covers/${changes + 1}`,
                revision: `cover-${++changes}`,
            };
            mocks.server.seed(updated);
            return { ...(await api().getCourse(type, id)), data: updated };
        });
        try {
            await openPage();
            tab('Contents Page');
            fireEvent.click(screen.getByRole('button', { name: 'Additional fields' }));
            const text = screen.getByRole('textbox', { name: 'Reference 1' });
            fireEvent.change(text, { target: { value: 'Club archive' } });
            fireEvent.blur(text);
            tab('Reader Overview');
            for (const [index, name] of ['Upload cover', 'Replace cover'].entries()) {
                selectCover(name);
                await waitFor(() =>
                    expect(
                        document.querySelector(`img[src="/covers/${index + 1}"]`),
                    ).toBeInTheDocument(),
                );
                expect(serverCourse().about).toContainEqual({
                    key: 'references',
                    references: [{ label: 'Club archive' }],
                });
            }
            expect(drawImage).toHaveBeenCalledWith(expect.any(Image), 0, 2, 9, 9, 0, 0, 9, 9);
            fireEvent.click(screen.getByRole('button', { name: 'Remove cover' }));
            await screen.findByRole('button', { name: 'Upload cover' });
            expect(serverCourse().coverUrl).toBeUndefined();
            expect(mocks.cover.mock.calls.map((call) => call[2]).slice(1)).toEqual([
                'cover-1',
                'cover-2',
            ]);
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it('hides cover and About controls from admins editing a course they do not own', async () => {
        mocks.user = admin;
        await openPage();
        tab('Reader Overview');
        expect(screen.queryByRole('button', { name: 'Upload cover' })).not.toBeInTheDocument();
        expect(screen.queryByTestId('manager-course-about')).toBeNull();
    });

    afterEach(() => {
        cleanup();
        vi.restoreAllMocks();
    });

    it('shows the read-only message when a subscriber opens Manage while member courses are closed', async () => {
        vi.stubEnv('NEXT_PUBLIC_MEMBER_COURSES', 'admins');
        renderWithIntl(<CourseManagePage courseRef={REF} />);
        expect(await screen.findByTestId('course-open-failed')).toHaveTextContent(
            'You may read this course but not change it.',
        );
        expect(screen.queryByRole('button', { name: 'Add chapters' })).toBeNull();
    });

    it('opens a course and shows its sections and items', async () => {
        await openPage();

        expect(screen.getByText('Mate in one')).toBeTruthy();
        expect(screen.getByText('Mate in two')).toBeTruthy();
        for (const title of ['Problem 1', 'Problem 2', 'Problem 3', 'Problem 4']) {
            expect(screen.getByText(title)).toBeTruthy();
        }
        expect(titleField().value).toBe('Polgar mates');
        expect(screen.getByTestId('course-save-state').textContent).toBe('Saved');
    });

    function linkedCourse() {
        const second = {
            ...polgar(),
            id: 'member.second-course',
            name: 'Polgar mates, Part II',
            chapters: [
                { name: 'Mate in three', modules: [module('s1', [item('p1', 'Final problem')])] },
            ],
        };
        mocks.server.seed({ ...polgar(), name: 'Polgar mates, Part I' });
        mocks.server.seed(second);
        mocks.query = 'task=polgar';
        mocks.tasks = [
            {
                ...polgarTask,
                material: [REF.id, second.id].map((courseId) => ({
                    kind: 'COURSE',
                    courseType: 'MEMBER',
                    courseId,
                })),
            },
        ];
        return second;
    }
    it('opens the returned tab, previews inherited credits, changes just the author and keeps the original task intact', async () => {
        linkedCourse();
        const description =
            'Study [Study Polgar mates | Chess by A. Player](https://example.org/study).';
        mocks.tasks[0].description = description;
        mocks.query += '&tab=contents';
        renderWithIntl(<CourseManagePage courseRef={REF} />);
        expect(
            await screen.findByRole('tab', { name: 'Contents Page', selected: true }),
        ).toBeVisible();
        const author = screen.getByRole('textbox', { name: 'Author' });
        const source = screen.getByRole('textbox', { name: 'Source URL' });
        expect(author).toHaveValue('A. Player');
        expect(screen.getByRole('textbox', { name: 'Source title' })).toHaveValue('Chess');
        expect(source).toHaveValue('https://example.org/study');
        fireEvent.change(source, { target: { value: 'javascript:alert(1)' } });
        expect(source).toHaveAttribute('aria-invalid', 'true');
        expect(screen.queryByRole('link', { name: 'Chess by A. Player' })).toBeNull();
        fireEvent.keyDown(source, { key: 'Escape' });
        fireEvent.change(author, { target: { value: 'J. Player' } });
        expect(screen.getByRole('link', { name: 'Chess by J. Player' })).toHaveAttribute(
            'href',
            'https://example.org/study',
        );
        fireEvent.blur(author);
        const href = new URL(
            screen.getByRole<HTMLAnchorElement>('link', { name: 'Preview' }).href,
            'https://example.org',
        );
        expect(href.searchParams.get('view')).toBe('contents');
        expect(href.searchParams.get('preview')).toBe(
            '/study/course/MEMBER/member.polgar-0001/manage?task=polgar&tab=contents',
        );
        await done();
        expect(serverCourse().about?.[0]).toMatchObject({
            key: 'introduction',
            author: 'J. Player',
            sourceLabel: 'Chess',
            sourceUrl: 'https://example.org/study',
        });
        expect(mocks.tasks[0].description).toBe(description);
    });

    it('keeps unsaved credits on the Contents Page when an older server drops them', async () => {
        const put = mocks.server.put.bind(mocks.server);
        mocks.server.put = (caller, body) => put(caller, { ...(body as Course), about: [] });
        await openPage();
        tab('Contents Page');
        const author = screen.getByRole('textbox', { name: 'Author' });
        fireEvent.change(author, { target: { value: 'J. Player' } });
        fireEvent.blur(author);
        fireEvent.click(screen.getByRole('button', { name: 'Done' }));
        await waitFor(() =>
            expect(screen.getByTestId('course-save-state')).toHaveTextContent('Not saved'),
        );
        expect(screen.getByRole('alert')).toHaveTextContent(/author or source details/i);
        expect(screen.getByRole('textbox', { name: 'Author' })).toHaveValue('J. Player');
        expect(mocks.push).not.toHaveBeenCalled();
    });

    it.each(['Content', 'Reader Overview', 'Contents Page', 'Course Settings'])(
        'expands and exits the live preview without leaving %s',
        async (name) => {
            await openPage();
            tab(name);
            const section = within(screen.getByRole('region', { name: 'Live preview' }));
            fireEvent.click(section.getByRole('button', { name: 'Expand' }));
            const dialog = within(screen.getByRole('dialog', { name: 'Preview mode' }));
            fireEvent.click(dialog.getByRole('button', { name: 'Exit preview' }));
            expect(screen.getByRole('tab', { name, selected: true })).toBeVisible();
            expect(mocks.push).not.toHaveBeenCalled();
        },
    );

    it('edits both courses as a single outline, preserving the original keys across a move and reload', async () => {
        const second = linkedCourse();
        await openPage();
        expect(screen.getByRole('heading', { name: 'Polgar mates' })).toBeVisible();
        expect(screen.queryByText(/Part [12] of 2/)).toBeNull();
        expect(screen.getByText('Final problem')).toBeVisible();
        expect(screen.getByRole('link', { name: 'Preview' })).toHaveAttribute(
            'href',
            '/study/polgar?view=read&preview=' +
                encodeURIComponent(
                    '/study/course/MEMBER/member.polgar-0001/manage?task=polgar&tab=content',
                ),
        );
        const key = readCourse(serverCourse(second)).sections[0].items[0].key;
        for (const name of ['Problem 1', 'Final problem'])
            fireEvent.click(within(rowOf(name)).getByRole('checkbox'));
        choose(screen.getByRole('combobox', { name: 'Set side' }), 'Black');
        fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }));
        dragChapter('Final problem', 'Problem 2');
        await done();
        expect(storedItem('Problem 1').settings.side).toBe('black');
        expect(readCourse(serverCourse(second)).sections[0].items[0]).toMatchObject({
            key,
            settings: { side: 'black' },
        });
        expect(storedItem('Problem 2').settings.side).toBe('auto');
        cleanup();
        await openPage();
        expect(
            rowOf('Final problem').compareDocumentPosition(rowOf('Problem 2')) &
                Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
        openChapter('Final problem');
        expect(screen.getByRole('link', { name: 'Edit moves and comments' })).toHaveAttribute(
            'href',
            '/study/course/MEMBER/' + second.id + '?item=' + encodeURIComponent(key) + '&edit=1',
        );
    });

    it('keeps copied chapters in their sections and assigns fresh reader keys', async () => {
        const second = linkedCourse();
        await openPage();
        for (const name of ['Problem 1', 'Final problem'])
            fireEvent.click(within(rowOf(name)).getByRole('checkbox'));
        fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
        await done();
        expect(stored().sections[0].items.map((item) => item.title)).toEqual([
            'Problem 1',
            'Problem 1 (copy)',
            'Problem 2',
            'Problem 3',
        ]);
        expect(storedItem('Problem 1').key).not.toBe(storedItem('Problem 1 (copy)').key);
        const copied = readCourse(serverCourse(second)).sections[0].items;
        expect(copied.map((item) => item.title)).toEqual(['Final problem', 'Final problem (copy)']);
        expect(copied[0].key).not.toBe(copied[1].key);
    });

    it('adds a chapter to the last section of the combined course without a split prompt', async () => {
        const second = linkedCourse();
        await openPage();
        fireEvent.click(screen.getByRole('button', { name: 'Add chapters' }));
        const dialog = within(screen.getByRole('dialog'));
        fireEvent.change(dialog.getByRole('textbox', { name: 'PGN' }), {
            target: { value: '[White "Anand"]\n[Black "Carlsen"]\n\n1. e4 c5 *' },
        });
        fireEvent.click(await dialog.findByRole('button', { name: 'Add 1 chapter' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        await done();
        expect(readCourse(serverCourse(second)).sections[0].items).toHaveLength(2);
        expect(stored().sections[1].items).toHaveLength(1);
    });

    it('ignores another task when it does not contain the open course', async () => {
        mocks.query = 'task=polgar';
        mocks.tasks = [polgarTask];
        await openPage();
        expect(screen.queryByRole('navigation', { name: /Part/ })).toBeNull();
    });

    it('shows only editable material and warns about incomplete access', async () => {
        mocks.server.seed({
            ...polgar(),
            id: 'member.unowned',
            owner: 'another-user',
            status: CourseStatus.Published,
        });
        mocks.server.seed({ ...polgar(), id: 'member.own-part' });
        mocks.query = 'task=polgar';
        mocks.tasks = [
            {
                ...polgarTask,
                material: [REF.id, 'member.unowned', 'member.own-part'].map((courseId) => ({
                    kind: 'COURSE',
                    courseType: 'MEMBER',
                    courseId,
                })),
            },
        ];
        renderWithIntl(<CourseManagePage courseRef={REF} />);
        expect(await screen.findAllByText('Problem 1')).toHaveLength(2);
        expect(screen.getByRole('alert')).toHaveTextContent('Some chapters could not be opened');
    });

    it('saves two chapter milestones and reloads their descriptions and student tasks', async () => {
        await openPage();
        tab('Course Settings');
        expect(screen.getByRole('button', { name: 'Off' })).toHaveAttribute('aria-pressed', 'true');
        expect(screen.queryByRole('textbox', { name: 'Description' })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Each chapter' }));
        expect(screen.getByText('4 milestones')).toBeVisible();

        const write = (name: string, value: string) => {
            const field = screen.getByRole('textbox', { name });
            fireEvent.change(field, { target: { value } });
            fireEvent.blur(field);
        };
        const pickFourthChapter = () => {
            const field = screen.getByRole('combobox', { name: 'Edit milestone' });
            fireEvent.focus(field);
            fireEvent.change(field, { target: { value: 'Problem 4' } });
            fireEvent.click(screen.getByRole('option', { name: '4. Problem 4' }));
        };
        write('Description', 'Recognize the back-rank pattern.');
        write('Student tasks', 'Find the check.\nExplain the reply.');
        pickFourthChapter();
        expect(screen.getByRole('textbox', { name: 'Description' })).toHaveValue('');
        write('Description', 'Compare the two checks.');
        await done();
        cleanup();
        await openPage();
        tab('Course Settings');
        expect(screen.getByRole('button', { name: 'Each chapter' })).toHaveAttribute(
            'aria-pressed',
            'true',
        );
        expect(screen.getByRole('textbox', { name: 'Description' })).toHaveValue(
            'Recognize the back-rank pattern.',
        );
        expect(screen.getByRole('textbox', { name: 'Student tasks' })).toHaveValue(
            'Find the check.\nExplain the reply.',
        );
        pickFourthChapter();
        expect(screen.getByRole('textbox', { name: 'Description' })).toHaveValue(
            'Compare the two checks.',
        );
    });

    it('keeps instructions when milestones are switched off in Course Settings', async () => {
        await openPage();
        tab('Course Settings');
        expect(screen.getByRole('button', { name: 'Off', pressed: true })).toBeVisible();
        fireEvent.click(screen.getByRole('button', { name: 'Each section' }));
        expect(screen.getByText('2 milestones')).toBeVisible();
        expect(screen.getByRole('button', { name: 'Each section', pressed: true })).toBeVisible();
        const tasks = screen.getByRole('textbox', { name: 'Student tasks' });
        expect(tasks).toHaveAttribute('maxlength', '2000');
        fireEvent.change(tasks, { target: { value: 'Sketch the final position.' } });
        fireEvent.blur(tasks);
        fireEvent.click(screen.getByRole('button', { name: 'Off' }));
        expect(screen.queryByRole('combobox', { name: 'Edit milestone' })).toBeNull();
        await done();
        cleanup();
        await openPage();
        tab('Course Settings');
        expect(screen.getByRole('button', { name: 'Off' })).toHaveAttribute('aria-pressed', 'true');
        fireEvent.click(screen.getByRole('button', { name: 'Each section' }));
        expect(screen.getByRole('textbox', { name: 'Student tasks' })).toHaveValue(
            'Sketch the final position.',
        );
    });

    it('renames the course on Reader Overview and updates the header', async () => {
        await openPage();

        tab('Reader Overview');
        const title = screen.getByRole('textbox', { name: 'Course title' });
        fireEvent.change(title, { target: { value: 'Polgar, mate in one and two' } });
        expect(
            screen.getByRole('heading', { level: 1, name: 'Polgar, mate in one and two' }),
        ).toBeVisible();
        fireEvent.blur(title);
        expect(screen.getByTestId('course-save-state').textContent).toBe('Unsaved changes');
        await done();

        expect(stored().settings.name).toBe('Polgar, mate in one and two');
    });

    it("changes one item's mode", async () => {
        await openPage();

        choose(within(rowOf('Problem 2')).getByRole('combobox', { name: 'Mode' }), 'Solve');
        await done();

        expect(storedItem('Problem 2').settings.mode).toBe('solve');
        expect(storedItem('Problem 1').settings.mode).toBe('inherit');
    });

    it('edits the mode of a move-less chapter individually and in a mixed selection', async () => {
        mocks.server.seed({
            ...polgar(),
            chapters: [
                {
                    name: 'Chapters',
                    modules: [
                        module('s1', [
                            item('p1', 'Problem 1'),
                            '[StudyMode "lesson"]\n' + item('p2', 'Introduction', '{Welcome.} *'),
                        ]),
                    ],
                },
            ],
        });
        await openPage();
        const row = rowOf('Introduction');
        const rowMode = within(row).getByRole('combobox', { name: 'Mode' });
        expect(rowMode).toHaveTextContent('Lesson');
        expect(rowMode).not.toHaveAttribute('aria-disabled', 'true');
        fireEvent.mouseDown(rowMode);
        const choices = within(screen.getByRole('listbox')).getAllByRole('option');
        expect(choices.map((choice) => choice.getAttribute('aria-label'))).toEqual([
            'Course default',
            'Read',
            'Solve',
            'Memorize',
            'Lesson',
            'Book',
        ]);
        fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Read' }));
        openChapter('Introduction');
        expect(
            within(screen.getByTestId('selected-item')).getByRole('combobox', { name: 'Mode' }),
        ).toHaveTextContent('Read');
        await done();
        expect(storedItem('Introduction').settings.mode).toBe('read');
        cleanup();
        mocks.push.mockClear();
        await openPage();
        fireEvent.click(within(rowOf('Introduction')).getByRole('checkbox'));
        const setMode = screen.getByRole('combobox', { name: 'Set mode' });
        expect(setMode).not.toHaveAttribute('aria-disabled', 'true');
        fireEvent.click(within(rowOf('Problem 1')).getByRole('checkbox'));
        choose(setMode, 'Book');
        await done();
        expect(storedItem('Introduction').settings.mode).toBe('book');
        expect(storedItem('Problem 1').settings.mode).toBe('book');
    });

    it('sets the side of three selected items', async () => {
        await openPage();

        for (const title of ['Problem 1', 'Problem 3', 'Problem 4']) {
            fireEvent.click(within(rowOf(title)).getByRole('checkbox'));
        }
        const bar = screen.getByTestId('contents-selection');
        expect(within(bar).getByText('3 selected')).toBeTruthy();
        choose(within(bar).getByRole('combobox', { name: 'Set side' }), 'Black');
        await done();

        expect(storedItem('Problem 1').settings.side).toBe('black');
        expect(storedItem('Problem 3').settings.side).toBe('black');
        expect(storedItem('Problem 4').settings.side).toBe('black');
        expect(storedItem('Problem 2').settings.side).toBe('auto');
    });

    it('imports pasted PGN and identifies the skipped game', async () => {
        await openPage();

        fireEvent.click(screen.getByRole('button', { name: 'Add chapters' }));
        const dialog = screen.getByRole('dialog');
        fireEvent.change(within(dialog).getByRole('textbox', { name: 'PGN' }), {
            target: {
                value: [
                    '[White "Anand"]\n[Black "Carlsen"]\n\n1. e4 c5 *',
                    '[White "Broken"]\n[Black "Game"]\n\n1. e4 e5 2. Ke3 *',
                    '[White "Polgar"]\n[Black "Kasparov"]\n\n1. d4 d5 *',
                ].join('\n\n'),
            },
        });

        expect(within(dialog).getByTestId('add-read-line').textContent).toMatch(
            /2 games read\. Game 2 left out/,
        );
        fireEvent.click(within(dialog).getByRole('button', { name: 'Add 2 chapters' }));

        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(screen.getByText('Anand vs Carlsen')).toBeTruthy();
        expect(screen.getByText('Polgar vs Kasparov')).toBeTruthy();
        await done();
        expect(
            stored()
                .sections.at(-1)
                ?.items.map((view) => view.title),
        ).toEqual(['Problem 4', 'Anand vs Carlsen', 'Polgar vs Kasparov']);
    });

    async function upload(name: string, content: string) {
        fireEvent.click(screen.getByRole('button', { name: 'Add chapters' }));
        const dialog = within(screen.getByRole('dialog'));
        fireEvent.click(dialog.getByRole('tab', { name: 'Upload file' }));
        fireEvent.change(dialog.getByTestId('add-file'), {
            target: { files: [new File([content], name)] },
        });
        await dialog.findByText(/games? read\./);
        return dialog;
    }

    const study = [
        '[ChapterName "Opening game"]\n\n1. e4 *',
        '[ChapterName "Endgames"]\n\n{ Start here. } *',
        '[ChapterName "Example"]\n\n1. d4 *',
        '[ChapterName "Exercises"]\n\n*',
    ]
        .map((pgn) => '[StudyName "My study"]\n' + pgn)
        .join('\n\n');
    const splitLabel = 'Start a new section at each game without moves';

    const textPageLabel = 'Chapters without moves are text pages';

    it.each([true, false])('stores the text-page choice (%s) for pasted PGN', async (checked) => {
        await openPage();
        fireEvent.click(screen.getByRole('button', { name: 'Add chapters' }));
        toggleAdvanced();
        const dialog = within(screen.getByRole('dialog'));
        const pasted = [
            '[ChapterName "Introduction"]\n[ChapterMode "gamebook"]\n\n{ Intro. } *',
            '[StudyTitle "Notes"]\n[StudyMode "solve"]\n\n{ Notes. } *',
            '[StudyTitle "Preface"]\n\n{ Preface. } *',
            '[ChapterName "Example"]\n[ChapterMode "gamebook"]\n\n1. e4 *',
            '[StudyTitle "Exercise"]\n[SetUp "1"]\n[FEN "7k/6pp/8/8/8/8/6PP/4R1K1 w - - 0 1"]\n\n*',
        ].join('\n\n');
        fireEvent.change(dialog.getByRole('textbox', { name: 'PGN' }), {
            target: { value: pasted },
        });
        const checkbox = dialog.getByRole('checkbox', { name: textPageLabel });
        expect(checkbox).toBeChecked();
        expect(checkbox).toHaveAccessibleDescription(/3 chapters have no moves/);
        choose(dialog.getByRole('combobox', { name: 'Mode' }), 'Read');
        if (!checked) fireEvent.click(checkbox);
        fireEvent.click(dialog.getByRole('button', { name: 'Add 5 chapters' }));
        await done();
        expect(storedItem('Introduction').settings.mode).toBe(checked ? 'book' : 'lesson');
        expect(storedItem('Notes').settings.mode).toBe(checked ? 'book' : 'solve');
        expect(storedItem('Preface').settings.mode).toBe(checked ? 'book' : 'read');
        expect(storedItem('Example').settings.mode).toBe('lesson');
        expect(storedItem('Exercise').settings.mode).toBe('read');
    });

    it('uses the mode select alone for a new empty board or position', async () => {
        await openPage();
        const dialog = await upload('pages.pgn', study);
        toggleAdvanced();
        expect(dialog.getByRole('checkbox', { name: textPageLabel })).toBeChecked();
        fireEvent.click(dialog.getByRole('tab', { name: 'Position (FEN)' }));
        fireEvent.change(dialog.getByRole('textbox', { name: 'FEN' }), {
            target: { value: '7k/6pp/8/8/8/8/6PP/4R1K1 w - - 0 1' },
        });
        expect(dialog.queryByRole('checkbox', { name: textPageLabel })).toBeNull();
        fireEvent.click(dialog.getByRole('tab', { name: 'Empty board' }));
        expect(dialog.queryByRole('checkbox', { name: textPageLabel })).toBeNull();
        choose(dialog.getByRole('combobox', { name: 'Mode' }), 'Lesson');
        fireEvent.click(dialog.getByRole('button', { name: 'Add 1 chapter' }));
        await done();
        expect(stored().sections.at(-1)?.items.at(-1)?.settings.mode).toBe('lesson');
    });

    it('adds the preface, a commented heading and a trailing empty section from a file', async () => {
        await openPage();
        const dialog = await upload('example.pgn', study);
        toggleAdvanced();
        expect(dialog.getByRole('checkbox', { name: splitLabel })).toBeChecked();
        expect(dialog.getByRole('checkbox', { name: textPageLabel })).toHaveAccessibleDescription(
            /1 chapter has no moves/,
        );
        expect(dialog.getByRole('textbox', { name: 'Section name' })).toHaveValue('My study');
        fireEvent.click(dialog.getByRole('button', { name: 'Add 3 chapters' }));
        await done();
        const added = stored().sections.slice(2);
        expect(added.map((s) => [s.name, s.items.map((i) => i.title)])).toEqual([
            ['My study', ['Opening game']],
            ['Endgames', ['Endgames', 'Example']],
            ['Exercises', []],
        ]);
        expect(added[1].items[0].pgn).toContain('{ Start here. }');
        expect(added[1].items[0].settings.mode).toBe('book');
    });

    it('keeps all games together when grouping is unchecked', async () => {
        await openPage();
        const dialog = await upload('fallback.PGN', study.replace('[StudyName "My study"]', ''));
        toggleAdvanced();
        fireEvent.click(dialog.getByRole('checkbox', { name: splitLabel }));
        expect(dialog.getByRole('checkbox', { name: textPageLabel })).toHaveAccessibleDescription(
            /2 chapters have no moves/,
        );
        choose(dialog.getByRole('combobox', { name: 'Add to' }), 'A new section');
        expect(dialog.getByRole('textbox', { name: 'Section name' })).toHaveValue('fallback');
        fireEvent.click(dialog.getByRole('button', { name: 'Add 4 chapters' }));
        await done();
        expect(
            stored()
                .sections.at(-1)
                ?.items.map((i) => i.title),
        ).toEqual(['Opening game', 'Endgames', 'Example', 'Exercises']);
    });

    it('offers no heading option for games with moves and imports a heading-only file', async () => {
        await openPage();
        const dialog = await upload('games.pgn', '1. e4 *');
        toggleAdvanced();
        expect(dialog.queryByRole('checkbox', { name: splitLabel })).toBeNull();
        expect(dialog.queryByRole('checkbox', { name: textPageLabel })).toBeNull();
        fireEvent.change(dialog.getByTestId('add-file'), {
            target: { files: [new File(['[ChapterName "Only heading"]\n\n*'], 'other.pgn')] },
        });
        expect(await dialog.findByRole('checkbox', { name: splitLabel })).toBeChecked();
        expect(dialog.queryByRole('checkbox', { name: textPageLabel })).toBeNull();
        fireEvent.click(dialog.getByRole('button', { name: 'Add 1 section' }));
        await done();
        expect(stored().sections.at(-1)).toMatchObject({ name: 'Only heading', items: [] });
    });

    it('previews a grouped upload before confirming the parts and saves the sections in order', async () => {
        await openPage();
        const content = [1, 2, 3, 4]
            .map(
                (i) =>
                    `[ChapterName "Heading ${i}"]\n[ChapterMode "gamebook"]\n\n{ Intro. } *\n\n[ChapterName "Game ${i}"]\n\n1. e4 { ${'x'.repeat(i * 90_000)} } *`,
            )
            .join('\n\n');
        const writes = mocks.server.writes;
        const dialog = await upload('large.pgn', content);
        toggleAdvanced();
        const preview = await dialog.findByTestId('add-import-preview');
        expect(preview).toHaveTextContent(
            'The import will split them into the following courses in order.',
        );
        expect(preview).toHaveTextContent('Polgar mates (2)');
        expect(preview).toHaveTextContent('Polgar mates (3)');
        expect(mocks.server.writes).toBe(writes);
        expect(screen.queryByText('Heading 1')).toBeNull();

        fireEvent.click(dialog.getByRole('button', { name: 'Import across 3 courses' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        const { data } = await api().listMemberCoursePage();
        const sections = (data.courses ?? []).map(({ id, name }) => ({
            name,
            headings: readCourse(serverCourse({ type: REF.type, id }))
                .sections.filter((section) => section.name.startsWith('Heading'))
                .map(({ name, items }) => {
                    expect(items.map((item) => item.settings.mode)).toEqual(['book', 'inherit']);
                    return [name, ...items.map((item) => item.title)];
                }),
        }));
        expect(sections.sort((a, b) => a.name.localeCompare(b.name))).toEqual([
            {
                name: 'Polgar mates',
                headings: [
                    ['Heading 1', 'Heading 1', 'Game 1'],
                    ['Heading 2', 'Heading 2', 'Game 2'],
                ],
            },
            { name: 'Polgar mates (2)', headings: [['Heading 3', 'Heading 3', 'Game 3']] },
            { name: 'Polgar mates (3)', headings: [['Heading 4', 'Heading 4', 'Game 4']] },
        ]);
    });

    function largeChapters(count: number) {
        return Array.from({ length: count }, (_, i) =>
            item(`large-${i}`, `Game ${i + 1}`, `1. e4 { ${'x'.repeat(220_000)} } *`),
        ).join('\n\n');
    }

    it('blocks an import that would take a member from 19 to 21 courses before saving', async () => {
        for (let i = 2; i <= 19; i++) {
            mocks.server.seed({ ...polgar(), id: `member.course-${i}`, chapters: [] });
        }
        await openPage();
        const writes = mocks.server.writes;
        const dialog = await upload('three.pgn', largeChapters(3));
        expect(await dialog.findByText(/19 courses.*2 new courses.*limit is 20/)).toBeVisible();
        expect(dialog.getByRole('button', { name: 'Add 3 chapters' })).toBeDisabled();
        toggleAdvanced();
        expect(dialog.getByText(/19 courses.*2 new courses.*limit is 20/)).toBeVisible();
        expect(dialog.getByRole('button', { name: 'Add 3 chapters' })).toBeDisabled();
        expect(mocks.server.writes).toBe(writes);
    });

    it('lists only the new destination when the original course has no room', async () => {
        const original = polgar();
        original.chapters?.[0].modules[0].pgns?.push(
            item('full', 'Filler', `1. e4 { ${'x'.repeat(300_000)} } *`),
        );
        mocks.server.seed(original);
        const before = serverCourse();
        mocks.server.seed({ ...polgar(), id: 'member.previous-part', name: 'Polgar mates (2)' });
        await openPage();
        const dialog = await upload('one.pgn', largeChapters(1));
        toggleAdvanced();
        const preview = await dialog.findByTestId('add-import-preview');
        expect(
            within(preview)
                .getAllByRole('listitem')
                .map((row) => row.textContent),
        ).toEqual(['Polgar mates (3) · 1 chapter']);
        fireEvent.click(dialog.getByRole('button', { name: 'Import into 1 new course' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(serverCourse()).toEqual(before);
    });

    it('lets the author retry a failed course list before confirming a split', async () => {
        await openPage();
        mocks.server.schedule({ kind: 'fail', status: 500 }, 'LIST');
        const writes = mocks.server.writes;
        const dialog = await upload('two.pgn', largeChapters(2));
        expect(await dialog.findByText(/could not load the course list/i)).toBeVisible();
        expect(dialog.getByRole('button', { name: 'Add 2 chapters' })).toBeDisabled();
        fireEvent.click(dialog.getByRole('button', { name: 'Retry' }));
        expect(
            await dialog.findByRole('button', { name: 'Import across 2 courses' }),
        ).toBeEnabled();
        expect(mocks.server.writes).toBe(writes);
    });

    it.each([
        { kind: 'fail', status: 400, label: 'Not created' },
        { kind: 'drop', label: 'Save unconfirmed' },
    ] as const)(
        'marks each course after a $kind and resumes from the failed part',
        async (fault) => {
            await openPage();
            const dialog = await upload('four.pgn', largeChapters(4));
            const confirm = await dialog.findByRole('button', { name: 'Import across 4 courses' });
            mocks.server.schedule({ kind: 'delay', ms: 0 }, 'PUT');
            mocks.server.schedule({ kind: 'delay', ms: 0 }, 'PUT');
            mocks.server.schedule(fault, 'PUT');
            fireEvent.click(confirm);
            const retry = await dialog.findByRole('button', { name: 'Retry' });
            const message = dialog.getByRole('alert');
            expect(message).toHaveTextContent(/import stopped at "Polgar mates \(3\)"/i);
            const failureDetails = message.textContent;
            toggleAdvanced();
            expect(dialog.getByRole('alert').textContent).toBe(failureDetails);
            const rows = within(dialog.getByRole('alert')).getAllByRole('listitem');
            expect(rows).toHaveLength(4);
            for (const [i, status] of ['Saved', 'Saved', fault.label, 'Not created'].entries()) {
                expect(rows[i]).toHaveTextContent(
                    i === 0 ? 'Polgar mates' : `Polgar mates (${i + 1})`,
                );
                expect(rows[i]).toHaveTextContent(status);
            }
            fireEvent.click(retry);
            await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
            const { data } = await api().listMemberCoursePage();
            expect(data.courses).toHaveLength(4);
            expect(
                data.courses
                    ?.map((ref) =>
                        readCourse(serverCourse(ref))
                            .sections.flatMap((s) => s.items.map((item) => item.title))
                            .filter((title) => title.startsWith('Game ')),
                    )
                    .flat()
                    .sort(),
            ).toEqual(['Game 1', 'Game 2', 'Game 3', 'Game 4']);
        },
    );

    it('explains when a section heading itself exceeds the course limit', async () => {
        await openPage();
        const content = `[ChapterName "${'h'.repeat(401_000)}"]\n\n*\n\n[ChapterName "Endgame example"]\n\n1. e4 e5 *`;
        const dialog = await upload('long-heading.pgn', content);
        const refusal = await dialog.findByRole('alert');
        expect(refusal).toHaveTextContent('Shorten the section name');
        expect(dialog.getByRole('button', { name: 'Add 1 chapter' })).toBeDisabled();
    });

    it('shows the automatic mode and lets the author restore it after choosing a fixed mode', async () => {
        await openPage();
        tab('Course Settings');
        const field = screen.getByRole('combobox', { name: 'Default mode' });
        expect(field).toHaveTextContent('Automatic');
        expect(screen.getByText(/Read for games.*Solve for positions/)).toBeTruthy();
        choose(field, 'Book');
        expect(field).toHaveTextContent('Book');
        choose(field, 'Automatic');
        await done();
        expect(stored().settings.defaultMode).toBeUndefined();
    });

    it('reopens the course with the saved student modes and PGN permission', async () => {
        mocks.query = 'tab=settings';
        const openSettings = async () => {
            renderWithIntl(<CourseManagePage courseRef={REF} />);
            return screen.findByRole('group', { name: 'Modes students can choose' });
        };
        const exportSwitch = () => screen.getByRole('switch', { name: 'Allow PGN export' });
        const modes = await openSettings();
        expect(modes).toHaveAccessibleDescription(
            'Students can switch from the chapter mode to Read or practice.',
        );
        expect(exportSwitch()).not.toBeChecked();
        fireEvent.click(within(modes).getByRole('checkbox', { name: 'Read' }));
        fireEvent.click(exportSwitch());
        await done();
        expect(serverCourse()).toMatchObject({ offeredModes: ['solve'], allowExport: true });

        cleanup();
        const saved = await openSettings();
        const options = within(saved);
        expect(screen.getByRole('button', { name: 'Off', pressed: true })).toBeVisible();
        expect(options.getByRole('checkbox', { name: 'Read' })).not.toBeChecked();
        expect(options.getByRole('checkbox', { name: 'Solve' })).toBeChecked();
        expect(saved).toHaveAccessibleDescription(
            'Students can switch to Solve from a Read or Book chapter.',
        );
        expect(exportSwitch()).toBeChecked();
        expect(exportSwitch()).toHaveAccessibleDescription(
            'Students can export and copy chapter PGNs in the Reader.',
        );

        const toggle = options.getByRole('switch', { name: 'Students can switch modes' });
        fireEvent.click(toggle);
        expect(saved).toHaveAccessibleDescription('Every chapter stays in its own mode.');
        expect(options.queryAllByRole('checkbox')).toHaveLength(0);
        fireEvent.click(toggle);
        expect(options.getByRole('checkbox', { name: 'Read' })).toBeChecked();
        expect(options.getByRole('checkbox', { name: 'Solve' })).toBeChecked();
        mocks.push.mockClear();
        await done();
        expect(serverCourse()).not.toHaveProperty('offeredModes');
    });

    it('shows the course modes on the selected chapter and saves a change to that chapter only', async () => {
        await openPage();
        tab('Course Settings');
        const course = () =>
            within(screen.getByRole('group', { name: 'Modes students can choose' }));
        const chapter = () =>
            within(
                screen.getByRole('group', { name: 'Modes students can choose in this chapter' }),
            );
        const book = () => chapter().getByRole('checkbox', { name: 'Book' });

        expect(course().getAllByRole('checkbox')).toHaveLength(3);
        expect(course().getByRole('checkbox', { name: 'Book' })).not.toBeChecked();
        fireEvent.click(course().getByRole('checkbox', { name: 'Book' }));
        tab('Content');
        fireEvent.click(screen.getByText('Problem 1'));
        expect(book()).toBeChecked();
        fireEvent.click(book());
        expect(book()).not.toBeChecked();
        fireEvent.click(screen.getByRole('button', { name: 'Close' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

        fireEvent.click(screen.getByText('Problem 2'));
        expect(book()).toBeChecked();
        expect(chapter().getByText('Course default')).toBeVisible();
        expect(chapter().getAllByRole('checkbox')).toHaveLength(5);
        expect(
            within(screen.getByTestId('selected-item')).getByRole('combobox', { name: 'Mode' }),
        ).toHaveTextContent('Course default (Read)');

        fireEvent.click(screen.getByRole('button', { name: 'Close' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        tab('Course Settings');
        expect(course().getByRole('checkbox', { name: 'Book' })).toBeChecked();
        await done();
        expect(serverCourse().offeredModes).toEqual(['read', 'solve', 'book']);
        expect(storedItem('Problem 1').settings.offeredModes).toEqual(['solve']);
        expect(storedItem('Problem 2').settings.offeredModes).toBeUndefined();
    });

    it('skips an oversized pasted chapter and imports its neighbours into the selected section', async () => {
        await openPage();
        fireEvent.click(screen.getByRole('button', { name: 'Add chapters' }));
        const dialog = within(screen.getByRole('dialog'));
        const games = [
            '[ChapterName "Before"]\n\n1. d4 *',
            `[ChapterName "Long comment"]\n\n1. e4 { ${'x'.repeat(450_000)} } *`,
            '[ChapterName "After"]\n\n1. c4 *',
        ];
        fireEvent.change(dialog.getByRole('textbox', { name: 'PGN' }), {
            target: { value: games.join('\n\n') },
        });
        const preview = await dialog.findByTestId('add-import-preview');
        expect(preview).toHaveTextContent(/The import will skip.*Long comment.*451 KB/);
        expect(preview).toHaveTextContent(/shorten its comments or split the chapter/i);
        fireEvent.click(dialog.getByRole('button', { name: 'Add 2 chapters' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        await done();
        expect(
            stored()
                .sections.at(-1)
                ?.items.map((item) => item.title),
        ).toEqual(['Problem 4', 'Before', 'After']);
    });

    it('shows a save that fails and keeps the change', async () => {
        await openPage();
        mocks.server.schedule({ kind: 'fail', status: 500 }, 'PUT');

        choose(within(rowOf('Problem 2')).getByRole('combobox', { name: 'Mode' }), 'Memorize');
        fireEvent.click(screen.getByRole('button', { name: 'Done' }));

        await waitFor(() =>
            expect(screen.getByTestId('course-save-state').textContent).toBe(
                'Not saved, trying again',
            ),
        );
        expect(screen.getByTestId('course-notice').textContent).toMatch(
            /Cannot save while the server is unreachable/i,
        );
        expect(mocks.push).not.toHaveBeenCalled();
    });

    describe('a conflict', () => {
        /** Another editor deletes Problem 2 and renames Problem 1 while the page is open. */
        function theirEdit() {
            const course = mocks.server.stored(REF.type, REF.id);
            if (!course) throw new Error('not stored');
            const pgns = course.chapters?.[0].modules[0].pgns ?? [];
            pgns.splice(0, 2, item('p1', 'Theirs'));
            const answer = mocks.server.put(admin, course);
            if (answer.status !== 200) throw new Error(JSON.stringify(answer.body));
        }

        async function conflicted() {
            await openPage();
            theirEdit();
            choose(within(rowOf('Problem 2')).getByRole('combobox', { name: 'Mode' }), 'Solve');
            fireEvent.click(screen.getByRole('button', { name: 'Done' }));
            const notice = await screen.findByTestId('course-notice');
            await waitFor(() => expect(notice.textContent).toMatch(/someone else changed/i));
            return notice;
        }

        it('names the competing About field and lets its author choose the saved version', async () => {
            await openPage();
            const remote = serverCourse();
            remote.about = [{ key: 'introduction', text: 'Their introduction' }];
            expect(mocks.server.put(member, remote).status).toBe(200);
            tab('Contents Page');
            const intro = screen.getByRole('textbox', { name: 'Introduction' });
            fireEvent.change(intro, { target: { value: 'My introduction' } });
            fireEvent.blur(intro);
            fireEvent.click(screen.getByRole('button', { name: 'Done' }));
            const notice = await screen.findByTestId('course-notice');
            expect(notice).toHaveTextContent(
                'For About this course, keeping your version would replace their edits to Introduction.',
            );
            fireEvent.click(within(notice).getByRole('button', { name: 'Take their version' }));
            await waitFor(() => expect(intro).toHaveValue('Their introduction'));
            expect(serverCourse().about).toContainEqual({
                key: 'introduction',
                text: 'Their introduction',
            });
        });

        it('keeps my changes on top of theirs and says what could not be applied', async () => {
            const notice = await conflicted();

            fireEvent.click(within(notice).getByRole('button', { name: 'Keep my changes' }));

            await waitFor(() =>
                expect(screen.getByTestId('course-save-state').textContent).toBe('Saved'),
            );
            expect(screen.getByTestId('course-notice').textContent).toMatch(/review the chapters/i);
            expect(screen.getByText('Theirs')).toBeTruthy();
            expect(screen.queryByText('Problem 2')).toBeNull();
        });

        it('takes their version and drops my unsaved changes', async () => {
            const notice = await conflicted();

            fireEvent.click(within(notice).getByRole('button', { name: 'Take their version' }));

            await waitFor(() =>
                expect(screen.getByTestId('course-save-state').textContent).toBe('Saved'),
            );
            expect(screen.queryByTestId('course-notice')).toBeNull();
            expect(screen.getByText('Theirs')).toBeTruthy();
            expect(stored().sections[0].items.map((view) => view.title)).toEqual([
                'Theirs',
                'Problem 3',
            ]);
        });
    });

    it('shows the empty state of a new course', async () => {
        const created = newCourse({ api: api(), user: member }, { family: 'personal', name: '' });
        if (!created.ok) throw new Error(created.error);
        handOver(created.editor);

        renderWithIntl(<CourseManagePage courseRef={created.editor.ref} />);

        expect(await screen.findByText(/Each game becomes a chapter\./)).toBeTruthy();
        expect(titleField().placeholder).toBe('Untitled course');
        // The Reader needs a saved course.
        expect(screen.getByRole('button', { name: 'Preview' })).toBeDisabled();
    });

    it('commits the course name on Enter and restores it on Escape', async () => {
        await openPage();
        const title = titleField();

        fireEvent.change(title, { target: { value: 'Not this' } });
        fireEvent.keyDown(title, { key: 'Escape' });
        expect(title.value).toBe('Polgar mates');
        expect(screen.getByTestId('course-save-state').textContent).toBe('Saved');

        title.focus();
        fireEvent.change(title, { target: { value: 'Polgar endgames' } });
        fireEvent.keyDown(title, { key: 'Enter' });
        expect(screen.getByTestId('course-save-state').textContent).toBe('Unsaved changes');
        await done();
        expect(stored().settings.name).toBe('Polgar endgames');
    });

    it('renames the selected chapter', async () => {
        await openPage();
        openChapter('Problem 3');
        const name = within(screen.getByTestId('selected-item')).getByRole('textbox', {
            name: 'Name',
        });
        fireEvent.change(name, { target: { value: 'Back-rank mate' } });
        fireEvent.blur(name);
        await done();
        expect(stored().sections[0].items.map((view) => view.title)).toEqual([
            'Problem 1',
            'Problem 2',
            'Back-rank mate',
        ]);
    });

    it('counts a title being typed as unsaved until it is committed', async () => {
        await openPage();
        const title = titleField();
        title.focus();
        fireEvent.change(title, { target: { value: 'Edited title' } });

        expect(screen.getByTestId('course-save-state').textContent).toBe('Unsaved changes');
        const unload = new Event('beforeunload', { cancelable: true });
        window.dispatchEvent(unload);
        expect(unload.defaultPrevented).toBe(true);
        expect(guards()).toBe(true);
    });

    it('keeps a title typed for a chapter another editor removed off every other chapter', async () => {
        await openPage();
        const course = titleField();
        fireEvent.change(course, { target: { value: 'Other pending change' } });
        fireEvent.blur(course);
        openChapter('Problem 2');
        const name = within(screen.getByTestId('selected-item')).getByRole<HTMLInputElement>(
            'textbox',
            { name: 'Name' },
        );
        expect(name.value).toBe('Problem 2');
        const theirs = serverCourse();
        theirs.chapters?.[0].modules[0].pgns?.splice(1, 1);
        expect(mocks.server.put(admin, theirs).status).toBe(200);
        // An unrelated save picks up another editor's changes while the title field has a draft.

        name.focus();
        fireEvent.change(name, { target: { value: 'Meant for Problem 2' } });
        await waitFor(() => expect(screen.queryByText('Problem 2')).toBeNull(), { timeout: 6000 });

        expect(screen.getByTestId('course-notice').textContent).toMatch(/no longer exists/);
        expect(screen.queryByTestId('selected-item')).toBeNull();
        await done();
        expect(stored().sections[0].items.map((view) => view.title)).toEqual([
            'Problem 1',
            'Problem 3',
        ]);
    }, 12_000);

    it('tells the author why a chapter title was refused and keeps it for correcting', async () => {
        await openPage();
        openChapter('Problem 1');
        const name = within(screen.getByTestId('selected-item')).getByRole<HTMLInputElement>(
            'textbox',
            { name: 'Name' },
        );
        fireEvent.change(name, { target: { value: 'x'.repeat(450_000) } });
        fireEvent.blur(name);

        expect(screen.getByTestId('course-notice').textContent).toMatch(/400 KB/);
        expect(name.value).toHaveLength(450_000);
        fireEvent.keyDown(name, { key: 'Escape' });
        expect(name.value).toBe('Problem 1');
    });

    it('saves before Preview and stays on the page while the course cannot be saved', async () => {
        await openPage();
        choose(within(rowOf('Problem 2')).getByRole('combobox', { name: 'Mode' }), 'Solve');
        const field = titleField();
        fireEvent.change(field, { target: { value: '' } });
        fireEvent.blur(field);

        tab('Content');
        fireEvent.click(screen.getByRole('link', { name: 'Preview' }));
        await waitFor(() =>
            expect(screen.getByTestId('course-notice').textContent).toMatch(
                /Enter a name of 1 to 100 characters/,
            ),
        );
        expect(mocks.push).not.toHaveBeenCalled();
        tab('Content');
        expect(
            within(rowOf('Problem 2')).getByRole('combobox', { name: 'Mode' }),
        ).toHaveTextContent('Solve');

        tab('Reader Overview');
        fireEvent.change(field, { target: { value: 'Polgar mates' } });
        fireEvent.blur(field);
        tab('Content');
        fireEvent.click(screen.getByRole('link', { name: 'Preview' }));
        await waitFor(() =>
            expect(mocks.push).toHaveBeenCalledWith(
                '/study/course/MEMBER/member.polgar-0001?view=read&preview=' +
                    encodeURIComponent(
                        '/study/course/MEMBER/member.polgar-0001/manage?tab=content',
                    ),
            ),
        );
        expect(storedItem('Problem 2').settings.mode).toBe('solve');
    });

    it('saves before Edit moves and comments opens the chapter in the reader', async () => {
        await openPage();
        choose(within(rowOf('Problem 2')).getByRole('combobox', { name: 'Mode' }), 'Memorize');
        openChapter('Problem 2');

        fireEvent.click(screen.getByRole('link', { name: 'Edit moves and comments' }));
        await waitFor(() => expect(mocks.push).toHaveBeenCalled());
        const chapter = storedItem('Problem 2');
        expect(mocks.push).toHaveBeenCalledWith(
            `/study/course/MEMBER/member.polgar-0001?item=${encodeURIComponent(chapter.key)}&edit=1`,
        );
        expect(chapter.settings.mode).toBe('memorize');
    });

    it('asks before another page replaces changes that cannot be saved', async () => {
        await openPage();
        const field = titleField();
        fireEvent.change(field, { target: { value: '' } });
        fireEvent.blur(field);
        expect(guards()).toBe(true);

        let leaving = otherPage();
        let dialog = await screen.findByRole('dialog');
        expect(dialog.textContent).toMatch(/not saved/);
        fireEvent.click(within(dialog).getByRole('button', { name: 'Stay' }));
        await expect(leaving).resolves.toBe(false);
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

        leaving = otherPage();
        dialog = await screen.findByRole('dialog');
        fireEvent.click(within(dialog).getByRole('button', { name: 'Leave without saving' }));
        await expect(leaving).resolves.toBe(true);
    });

    it('lets another page open without asking once the changes are saved', async () => {
        await openPage();
        choose(within(rowOf('Problem 2')).getByRole('combobox', { name: 'Mode' }), 'Solve');

        await expect(otherPage()).resolves.toBe(true);
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(storedItem('Problem 2').settings.mode).toBe('solve');
    });

    it('reads a course New course created from the server once it is saved and left', async () => {
        const created = newCourse({ api: api(), user: member }, { family: 'personal', name: '' });
        if (!created.ok) throw new Error(created.error);
        const { ref } = created.editor;
        handOver(created.editor);
        renderWithIntl(<CourseManagePage courseRef={ref} />);
        const input = await openedTitle();
        fireEvent.change(input, { target: { value: 'First' } });
        fireEvent.blur(input);
        await done();
        cleanup();

        const saved = serverCourse(ref);
        expect(mocks.server.put(admin, { ...saved, name: 'Changed elsewhere' }).status).toBe(200);
        renderWithIntl(<CourseManagePage courseRef={ref} />);
        const field = await openedTitle();
        expect(field.value).toBe('Changed elsewhere');
    });

    it('retires a directly opened course after another tab deletes it', async () => {
        const ref = { ...REF, id: 'member.opened-directly' };
        mocks.server.seed({ ...polgar(), ...ref });
        await openPage(ref);
        expect(screen.getByRole('link', { name: 'Preview' })).toBeVisible();
        await act(async () => {
            expect(await deleteCourse({ api: api(), user: member }, ref)).toEqual({ ok: true });
        });
        expect(screen.getByRole('button', { name: 'Preview' })).toBeDisabled();
        expect(screen.getByTestId('course-save-state')).toBeEmptyDOMElement();
    });

    it.each([503, 403, 404, 'blocked'] as const)(
        'checks availability after a direct open when the next read answers %s',
        async (answer) => {
            const ref = { ...REF, id: `member.direct-${answer}` };
            mocks.server.seed({ ...polgar(), ...ref });
            const opened = mocks.server.get(member, ref.type, ref.id);
            const get = vi
                .spyOn(mocks.server, 'get')
                .mockReturnValueOnce(opened)
                .mockReturnValueOnce(
                    answer === 'blocked'
                        ? { status: 200, body: { course: serverCourse(ref), isBlocked: true } }
                        : { status: answer, body: {} },
                );
            try {
                await openPage(ref);
                await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
                if (answer === 503) {
                    expect(screen.getByRole('link', { name: 'Preview' })).toBeVisible();
                    expect(screen.getByTestId('course-save-state')).toHaveTextContent('Saved');
                } else {
                    expect(screen.getByRole('button', { name: 'Preview' })).toBeDisabled();
                    expect(screen.getByTestId('course-save-state')).toBeEmptyDOMElement();
                }
            } finally {
                get.mockRestore();
            }
        },
    );

    it('keeps the draft but retires the reader links and delete action when the store drops its course', async () => {
        await courseStore.refresh(api(), REF);
        const page = renderWithIntl(<CourseManagePage courseRef={REF} />);
        await screen.findByText('Problem 1');
        fireEvent.change(chapterField(), { target: { value: 'My unfinished name' } });
        await act(async () => {
            expect(await deleteCourse({ api: api(), user: member }, REF)).toEqual({ ok: true });
        });
        expect(screen.getByRole('button', { name: 'Edit moves and comments' })).toBeDisabled();
        closeChapter();
        expect(screen.getByRole('button', { name: 'Preview' })).toBeDisabled();
        expect(screen.queryByRole('button', { name: 'Delete course' })).toBeNull();
        expect(chapterField()).toHaveValue('My unfinished name');
        expect(screen.getByTestId('course-save-state')).toHaveTextContent('Unsaved changes');
        expect(guards()).toBe(true);
        mocks.user = lapsed;
        page.rerender(<CourseManagePage courseRef={REF} />);
        expect(screen.getByRole('alert')).toHaveTextContent('This course does not exist');
        expect(screen.queryByText(/no saved version/)).toBeNull();
    });

    it.each([403, 'blocked'] as const)(
        'keeps reader actions through transient refresh errors and restores them after another save (%s)',
        async (denial) => {
            await courseStore.refresh(api(), REF);
            const remote = await openCourse({ api: api(), user: member }, REF);
            if (!remote.ok) throw Error(remote.error);
            await openPage();
            mocks.server.schedule({ kind: 'fail', status: 503 }, 'GET');
            await act(async () => {
                await expect(courseStore.refresh(api(), REF)).rejects.toBeDefined();
            });
            expect(screen.getByRole('link', { name: 'Preview' })).toBeVisible();
            const get = vi.spyOn(mocks.server, 'get');
            try {
                if (denial === 403) {
                    get.mockReturnValue({ status: 403, body: {} });
                } else {
                    get.mockReturnValue({
                        status: 200,
                        body: { course: serverCourse(), isBlocked: true },
                    });
                }
                await act(async () => {
                    const refresh = courseStore.refresh(api(), REF);
                    if (denial === 403) await expect(refresh).rejects.toBeDefined();
                    else await refresh;
                });
                expect(screen.getByRole('button', { name: 'Preview' })).toBeDisabled();
                expect(screen.getByTestId('course-save-state')).toBeEmptyDOMElement();
                expect(screen.queryByRole('button', { name: 'Delete course' })).toBeNull();
                await act(async () => {
                    remote.editor.apply({
                        type: 'setCourseSettings',
                        settings: { name: 'Saved again' },
                    });
                    expect((await remote.editor.flush()).status).toBe('saved');
                });
                expect(screen.getByRole('link', { name: 'Preview' })).toBeVisible();
                openChapter('Problem 1');
                expect(screen.getByRole('link', { name: 'Edit moves and comments' })).toBeVisible();
            } finally {
                get.mockRestore();
            }
        },
    );

    it('offers discard and removes dead reader and delete actions after a remote deletion', async () => {
        await openPage();
        expect(mocks.server.delete(member, REF.type, REF.id).status).toBe(200);
        fireEvent.change(titleField(), { target: { value: 'My pending title' } });
        fireEvent.blur(titleField());
        fireEvent.click(screen.getByRole('button', { name: 'Done' }));
        await screen.findByText('This course no longer exists');
        expect(screen.getByRole('button', { name: 'Preview' })).toBeDisabled();
        expect(screen.queryByRole('button', { name: 'Delete course' })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Discard changes and leave' }));
        expect(mocks.push).toHaveBeenCalledWith('/study');
        expect(mocks.server.stored(REF.type, REF.id)).toBeUndefined();
    });

    it('offers to discard a new course the server refuses at the course limit', async () => {
        for (let i = 2; i <= 20; i++) {
            const answer = mocks.server.put(member, {
                ...polgar(),
                id: `member.course-${i}`,
                chapters: [],
            });
            expect(answer.status).toBe(200);
        }
        const created = newCourse({ api: api(), user: member }, { family: 'personal', name: '' });
        if (!created.ok) throw new Error(created.error);
        const { ref } = created.editor;
        handOver(created.editor);
        renderWithIntl(<CourseManagePage courseRef={ref} />);
        const input = await openedTitle();
        fireEvent.change(input, { target: { value: 'One too many' } });
        fireEvent.blur(input);
        fireEvent.click(screen.getByRole('button', { name: 'Done' }));

        const notice = await screen.findByTestId('course-notice');
        await waitFor(() => expect(notice.textContent).toMatch(/at most 20 courses/));
        expect(mocks.push).not.toHaveBeenCalled();
        fireEvent.click(within(notice).getByRole('button', { name: 'Discard changes and leave' }));
        expect(mocks.push).toHaveBeenCalledWith('/study');
        cleanup();

        renderWithIntl(<CourseManagePage courseRef={ref} />);
        expect((await screen.findByTestId('course-open-failed')).textContent).toMatch(
            /does not exist/,
        );
    });

    it('deletes the course after confirmation', async () => {
        await openPage();
        tab('Course Settings');
        fireEvent.click(screen.getByRole('button', { name: 'Delete course' }));
        const dialog = screen.getByRole('dialog');
        expect(dialog.textContent).toMatch(/Delete Polgar mates\?/);
        fireEvent.click(within(dialog).getByRole('button', { name: 'Delete course' }));

        await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/study'));
        expect(mocks.server.stored(REF.type, REF.id)).toBeUndefined();
    });

    it('keeps the delete dialog open with the reason when deleting fails, and tries again', async () => {
        await openPage();
        mocks.server.schedule({ kind: 'fail', status: 500 }, 'DELETE');
        tab('Course Settings');
        fireEvent.click(screen.getByRole('button', { name: 'Delete course' }));
        const dialog = screen.getByRole('dialog');
        fireEvent.click(within(dialog).getByRole('button', { name: 'Delete course' }));

        await waitFor(() => expect(dialog.textContent).toMatch(/confirm the deletion/i));
        expect(mocks.server.stored(REF.type, REF.id)).toBeTruthy();
        expect(mocks.push).not.toHaveBeenCalled();

        fireEvent.click(within(dialog).getByRole('button', { name: 'Delete course' }));
        await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/study'));
        expect(mocks.server.stored(REF.type, REF.id)).toBeUndefined();
    });

    it('stops offering edits when the owner can no longer edit, and still offers Delete', async () => {
        const page = renderWithIntl(<CourseManagePage courseRef={REF} />);
        await screen.findByText('Problem 1');
        mocks.user = { ...member, subscriptionStatus: SubscriptionStatus.Canceled };
        page.rerender(<CourseManagePage courseRef={REF} />);

        expect(await screen.findByText(/can no longer edit this course/)).toBeTruthy();
        expect(screen.queryByRole('textbox', { name: 'Course title' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Add chapters' })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Delete course' }));
        fireEvent.click(
            within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete course' }),
        );
        await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/study'));
        expect(mocks.server.stored(REF.type, REF.id)).toBeUndefined();
    });

    it('offers a drag handle on each chapter', async () => {
        await openPage();
        for (const title of ['Problem 1', 'Problem 2', 'Problem 3', 'Problem 4']) {
            expect(rowOf(title).querySelector('[draggable=true]')).toBeTruthy();
        }
    });

    it('drops the checked chapters together before the row the dragged one landed on', async () => {
        const course = serverCourse();
        course.chapters?.[0].modules[0].pgns?.push(item('px', 'Fourth'), item('py', 'Fifth'));
        expect(mocks.server.put(member, course).status).toBe(200);
        await openPage();
        for (const title of ['Problem 1', 'Problem 2']) {
            fireEvent.click(within(rowOf(title)).getByRole('checkbox'));
        }
        dragChapter('Problem 1', 'Fourth');
        await done();
        expect(stored().sections[0].items.map((view) => view.id)).toEqual([
            'p3',
            'p1',
            'p2',
            'px',
            'py',
        ]);
    });

    function chapterField() {
        if (!screen.queryByTestId('selected-item')) openChapter('Problem 1');
        return within(screen.getByTestId('selected-item')).getByRole<HTMLInputElement>('textbox', {
            name: 'Name',
        });
    }
    const lapsed = { ...member, subscriptionStatus: SubscriptionStatus.Canceled };

    function guards(to = '/games', type: 'push' | 'beforeunload' = 'push') {
        const enabled = mocks.guard?.enabled;
        return typeof enabled === 'function' ? enabled({ to, type }) : enabled;
    }

    it('opens only the selected chapter in edit mode', async () => {
        await openPage();
        openChapter('Problem 2');
        expect(screen.getByRole('link', { name: 'Edit moves and comments' })).toHaveAttribute(
            'href',
            `/study/course/MEMBER/member.polgar-0001?item=${encodeURIComponent(storedItem('Problem 2').key)}&edit=1`,
        );
        closeChapter();
        expect(screen.getByRole('link', { name: 'Preview' })).toHaveAttribute(
            'href',
            '/study/course/MEMBER/member.polgar-0001?view=read&preview=' +
                encodeURIComponent('/study/course/MEMBER/member.polgar-0001/manage?tab=content'),
        );
    });

    it('allows clean navigation and leaves Ctrl-click and external new tabs to the browser', async () => {
        await openPage();
        expect(guards()).toBe(false);
        fireEvent.change(titleField(), { target: { value: 'Pending title' } });
        expect(guards()).toBe(true);
        expect(guards('https://shop.chessdojo.club')).toBe(false);
        expect(guards('/profile?view=progress')).toBe(false);
        tab('Content');
        expect(
            fireEvent.click(screen.getByRole('link', { name: 'Preview' }), { ctrlKey: true }),
        ).toBe(true);
        expect(mocks.push).not.toHaveBeenCalled();
    });

    it('keeps the remote rename after the author types and erases a typo', async () => {
        await openPage();
        const remote = serverCourse();
        const games = remote.chapters?.[0].modules[0].pgns;
        if (!games) throw Error('No games in fixture');
        games[0] = item('p1', 'Remote title');
        expect(mocks.server.put(admin, remote).status).toBe(200);
        fireEvent.change(titleField(), { target: { value: 'My course rename' } });
        fireEvent.blur(titleField());
        chapterField().focus();
        fireEvent.change(chapterField(), { target: { value: 'Mistype' } });
        fireEvent.change(chapterField(), { target: { value: 'Problem 1' } });
        await screen.findByText('Remote title', {}, { timeout: 6000 });
        expect(chapterField()).toHaveValue('Remote title');
        fireEvent.blur(chapterField());
        await done();
        expect(stored().sections[0].items[0].title).toBe('Remote title');
    }, 10000);

    it('retains refused text while editing a different chapter', async () => {
        await openPage();
        const huge = 'z'.repeat(450_000);
        fireEvent.change(chapterField(), { target: { value: huge } });
        fireEvent.blur(chapterField());
        openChapter('Problem 2');
        expect(chapterField()).toHaveValue('Problem 2');
        expect(screen.getByTestId('course-save-state')).toHaveTextContent('Unsaved changes');
        openChapter('Problem 1');
        expect(chapterField().value.length).toBe(huge.length);
        fireEvent.keyDown(chapterField(), { key: 'Escape' });
        expect(guards()).toBe(false);
    });

    it('cancels Add section without saving a section', async () => {
        await openPage();
        const writes = mocks.server.writes;
        fireEvent.click(screen.getByRole('button', { name: 'Add section' }));
        fireEvent.change(screen.getByRole('textbox', { name: 'Section name' }), {
            target: { value: 'Endgames' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        await done();
        expect(stored().sections.map((section) => section.name)).toEqual([
            'Mate in one',
            'Mate in two',
        ]);
        expect(mocks.server.writes).toBe(writes);
    });

    it.each(['Endgames', 'Section 3'])('adds one section named %s on Save', async (name) => {
        await openPage();
        fireEvent.click(screen.getByRole('button', { name: 'Add section' }));
        const dialog = within(screen.getByRole('dialog'));
        const input = dialog.getByRole('textbox', { name: 'Section name' });
        expect(input).toHaveValue('Section 3');
        fireEvent.change(input, { target: { value: name } });
        fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
        await done();
        expect(stored().sections.map((section) => section.name)).toEqual([
            'Mate in one',
            'Mate in two',
            name,
        ]);
    });

    it.each(['Add section', 'Default mode'])(
        'explains why %s exceeds the size limit',
        async (action) => {
            mocks.server.seed({ ...polgar(), description: 'x'.repeat(410000) });
            await openPage();
            if (action === 'Default mode') tab('Course Settings');
            if (action === 'Add section') {
                fireEvent.click(screen.getByRole('button', { name: action }));
                const dialog = within(screen.getByRole('dialog'));
                const name = dialog.getByRole('textbox', { name: 'Section name' });
                fireEvent.change(name, { target: { value: 'E' } });
                fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
                expect(dialog.getByRole('alert')).toHaveTextContent(
                    /shorten chapters or move them to another course/i,
                );
                expect(name).toHaveValue('E');
            } else {
                choose(screen.getByRole('combobox', { name: action }), 'Memorize');
                const refusal = screen.getByTestId('course-notice').textContent;
                tab('Content');
                expect(screen.getByTestId('course-notice').textContent).toBe(refusal);
            }
            expect(screen.queryByTestId('course-notice')).toHaveTextContent(/400 KB/);
            expect(stored().sections).toHaveLength(2);
            expect(stored().settings.defaultMode).toBeUndefined();
        },
    );

    it('keeps a refused section rename in its dialog and accepts a correction', async () => {
        await openPage();
        fireEvent.click(screen.getByRole('button', { name: 'Actions for Mate in one' }));
        fireEvent.click(screen.getByRole('menuitem', { name: 'Rename' }));
        const dialog = within(screen.getByRole('dialog'));
        const input = dialog.getByRole<HTMLInputElement>('textbox', { name: 'Section name' });
        fireEvent.change(input, { target: { value: 'r'.repeat(450000) } });
        fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
        expect(screen.queryByRole('dialog')).toBeVisible();
        expect(input.value.length).toBe(450000);
        expect(dialog.getByRole('alert')).toHaveTextContent(/400 KB/);
        expect(dialog.getByRole('alert')).toHaveTextContent(/shorten the section name/i);
        fireEvent.change(input, { target: { value: 'Mates' } });
        fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
        await done();
        expect(stored().sections[0].name).toBe('Mates');
    });

    it('protects a changed section name until its dialog is cancelled', async () => {
        await openPage();
        fireEvent.click(screen.getByRole('button', { name: 'Actions for Mate in one' }));
        fireEvent.click(screen.getByRole('menuitem', { name: 'Rename' }));
        fireEvent.change(screen.getByRole('textbox', { name: 'Section name' }), {
            target: { value: 'New section title' },
        });
        expect(guards()).toBe(true);
        expect(screen.getByTestId('course-save-state')).toHaveTextContent('Unsaved changes');
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        expect(guards()).toBe(false);
    });

    it.each(['Discard', 'Back'])(
        'does not create a blocked course when choosing %s with a corrected title still focused',
        async (action) => {
            const created = newCourse(
                { api: api(), user: member },
                { family: 'personal', name: '' },
            );
            if (!created.ok) throw Error('Could not start course');
            const editor = created.editor;
            handOver(editor);
            editor.apply({ type: 'addSection', name: 'My section' });
            renderWithIntl(<CourseManagePage courseRef={editor.ref} />);
            const title = await openedTitle();
            fireEvent.click(screen.getByRole('button', { name: 'Done' }));
            await screen.findByTestId('course-notice');
            title.focus();
            fireEvent.change(title, { target: { value: 'Discarded course' } });
            if (action === 'Discard') {
                await userEvent.click(
                    screen.getByRole('button', { name: 'Discard changes and leave' }),
                );
                expect(mocks.push).toHaveBeenCalledWith('/study');
            } else {
                const leaving = otherPage();
                const dialog = await screen.findByRole('dialog', { name: 'Leave without saving?' });
                await userEvent.click(
                    within(dialog).getByRole('button', { name: 'Leave without saving' }),
                );
                await expect(leaving).resolves.toBe(true);
            }
            cleanup();
            await act(async () => {
                await Promise.resolve();
            });
            expect(mocks.server.stored(editor.ref.type, editor.ref.id)).toBeUndefined();
        },
    );

    it('keeps focused text and asks after a flush with no outstanding course writes', async () => {
        await openPage();
        titleField().focus();
        fireEvent.change(titleField(), { target: { value: 'A pending name' } });
        const leaving = otherPage();
        const dialog = await screen.findByRole('dialog', { name: 'Leave without saving?' });
        expect(stored().settings.name).toBe('Polgar mates');
        await userEvent.click(within(dialog).getByRole('button', { name: 'Stay' }));
        await expect(leaving).resolves.toBe(false);
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        expect(titleField()).toHaveValue('A pending name');
        expect(guards()).toBe(true);
    });

    it('keeps the page open while a failed write can still retry', async () => {
        await openPage();
        fireEvent.change(titleField(), { target: { value: 'Waiting for network' } });
        fireEvent.blur(titleField());
        mocks.server.schedule({ kind: 'fail', status: 500 }, 'PUT');
        const leaving = otherPage();
        await screen.findByTestId('course-notice');
        expect(screen.queryByRole('dialog', { name: 'Leave without saving?' })).toBeNull();
        await expect(leaving).resolves.toBe(false);
        expect(stored().settings.name).toBe('Polgar mates');
    });

    it('preserves a focused draft and the leave decision across a subscription lapse', async () => {
        const page = renderWithIntl(<CourseManagePage courseRef={REF} />);
        await screen.findByText('Problem 1');
        fireEvent.change(chapterField(), { target: { value: 'My unfinished name' } });
        const leaving = otherPage();
        await screen.findByRole('dialog', { name: 'Leave without saving?' });
        mocks.user = lapsed;
        page.rerender(<CourseManagePage courseRef={REF} />);
        expect(screen.getByText(/Changes you made after the last save/)).toBeTruthy();
        expect(guards()).toBe(true);
        const dialog = screen.getByRole('dialog', { name: 'Leave without saving?' });
        fireEvent.click(within(dialog).getByRole('button', { name: 'Stay' }));
        await expect(leaving).resolves.toBe(false);
        mocks.user = member;
        page.rerender(<CourseManagePage courseRef={REF} />);
        expect(chapterField()).toHaveValue('My unfinished name');
    });

    it('clears private course details immediately on account change and reopens with the new account', async () => {
        const page = renderWithIntl(<CourseManagePage courseRef={REF} />);
        await screen.findByText('Problem 1');
        mocks.user = { ...member, username: 'other' };
        page.rerender(<CourseManagePage courseRef={REF} />);
        expect(screen.queryByText('Problem 1')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Delete course' })).toBeNull();
        expect(await screen.findByTestId('course-open-failed')).toHaveTextContent(/does not exist/);
    });

    it.each([true, false])(
        'deletion stays final after unmount with pending edits, revision present %s',
        async (revision) => {
            if (!revision) mocks.server.seed(polgar());
            await openPage();
            fireEvent.change(titleField(), { target: { value: 'Pending rename' } });
            fireEvent.blur(titleField());
            tab('Course Settings');
            fireEvent.click(screen.getByRole('button', { name: 'Delete course' }));
            fireEvent.click(
                within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete course' }),
            );
            await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/study'));
            cleanup();
            await act(async () => {
                await Promise.resolve();
            });
            expect(mocks.server.stored(REF.type, REF.id)).toBeUndefined();
            expect(mocks.server.requests.at(-1)?.method).toBe('DELETE');
        },
    );

    it('defers deletion when the last write can retry and explains how to finish', async () => {
        await openPage();
        fireEvent.change(titleField(), { target: { value: 'Pending rename' } });
        fireEvent.blur(titleField());
        mocks.server.schedule({ kind: 'fail', status: 500 }, 'PUT');
        tab('Course Settings');
        fireEvent.click(screen.getByRole('button', { name: 'Delete course' }));
        const dialog = within(screen.getByRole('dialog'));
        fireEvent.click(dialog.getByRole('button', { name: 'Delete course' }));
        expect(await dialog.findByRole('alert')).toHaveTextContent(
            /Wait for the current save to finish/i,
        );
        expect(mocks.server.requests.filter((r) => r.method === 'DELETE')).toHaveLength(0);
        fireEvent.click(dialog.getByRole('button', { name: 'Delete course' }));
        await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/study'));
        expect(mocks.server.stored(REF.type, REF.id)).toBeUndefined();
    });

    it('reads the latest stored title after a handed-over session retries an ordinary unmount save', async () => {
        const created = newCourse({ api: api(), user: member }, { family: 'personal', name: '' });
        if (!created.ok) throw Error('Could not start course');
        const editor = created.editor;
        handOver(editor);
        const open = () => renderWithIntl(<CourseManagePage courseRef={editor.ref} />);
        open();
        await openedTitle();
        fireEvent.change(titleField(), { target: { value: 'Saved on retry' } });
        fireEvent.blur(titleField());
        mocks.server.schedule({ kind: 'fail', status: 500 }, 'PUT');
        cleanup();
        await waitFor(() => expect(serverCourse(editor.ref).name).toBe('Saved on retry'), {
            timeout: 5000,
        });
        expect(
            mocks.server.put(admin, { ...serverCourse(editor.ref), name: 'Newer remote rename' })
                .status,
        ).toBe(200);
        open();
        expect(await openedTitle()).toHaveValue('Newer remote rename');
    }, 10000);

    it('appends checked chapters when dropped on the section itself', async () => {
        await openPage();
        for (const name of ['Problem 1', 'Problem 3'])
            fireEvent.click(within(rowOf(name)).getByRole('checkbox'));
        dragChapter('Problem 3', 'Mate in two');
        await done();
        expect(stored().sections[1].items.map((i) => i.title)).toEqual([
            'Problem 4',
            'Problem 1',
            'Problem 3',
        ]);
    });
});
