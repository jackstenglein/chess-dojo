import { Course, CourseModuleType, CourseStatus, CourseType } from '@/database/course';
import { SubscriptionStatus, User } from '@/database/user';
import { renderWithIntl } from '@/i18n/intl.test';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { useNavigationGuard } from 'next-navigation-guard';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readCourse } from '../courseEditor';
import { createFakeCourseServer, FakeCourseServer } from '../courseEditor/testing/fakeCourseServer';
import { allowSubscriberCourses } from '../courseEditor/testing/memberCourses';
import { CourseManagePage } from './CourseManagePage';
import { FixtureEntry, myGamesFixture } from './testMyGames';

beforeEach(allowSubscriberCourses);

type GuardOptions = Parameters<typeof useNavigationGuard>[0];

const mocks = vi.hoisted(() => ({
    server: undefined as unknown as FakeCourseServer,
    user: undefined as unknown as User,
    tree: undefined as unknown as ReturnType<typeof myGamesFixture>,
    gameRequests: [] as string[],
    holdGames: undefined as Promise<void> | undefined,
    gameVisibility: new Map<string, { owner: string; unlisted: boolean }>(),
    guard: undefined as GuardOptions | undefined,
    push: vi.fn(),
}));

let currentApi: ReturnType<typeof api>;

function api() {
    return {
        ...mocks.server.api(() => mocks.user),
        getDirectory: (owner: string, id: string) => {
            const directory = mocks.tree.directories.get(id);
            return directory && owner === mocks.user.username
                ? Promise.resolve({ data: { directory, accessRole: 'owner' } })
                : Promise.reject(
                      Object.assign(new Error('not found'), { response: { status: 404 } }),
                  );
        },
        listBreadcrumbs: () => Promise.resolve({ data: {} }),
        listGamesByOwner: (owner: string, startKey?: string) => {
            const page = startKey ? 1 : 0;
            const games = UPLOAD_PAGES[page].map(([id, white, black]) => ({
                cohort: '1500-1600',
                id,
                owner,
                createdAt: '2026-11-01T00:00:00Z',
                date: '2026.11.01',
                headers: { White: white, Black: black, Result: '*' },
            }));
            return Promise.resolve({
                data: { games, lastEvaluatedKey: page ? undefined : 'next' },
            });
        },
        getGame: async (_cohort: string, id: string) => {
            mocks.gameRequests.push(id);
            await mocks.holdGames;
            const pgn = mocks.tree.pgns.get(id);
            if (pgn === undefined) throw new Error('404');
            return { data: { pgn, owner: mocks.user.username, ...mocks.gameVisibility.get(id) } };
        },
    };
}

vi.mock('./CourseProfile', () => ({ CourseProfile: () => null }));
vi.mock('next-navigation-guard', () => ({
    useNavigationGuard: (options: GuardOptions) => {
        mocks.guard = options;
    },
}));
vi.mock('@/api/courseApi', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    listMemberCoursePage: (owner?: string, startKey?: string) =>
        currentApi.listMemberCoursePage(owner, startKey),
}));
vi.mock('@/api/Api', () => ({ useApi: () => currentApi }));
vi.mock('@/auth/Auth', () => ({
    AuthStatus: { Loading: 'Loading', Authenticated: 'Authenticated' },
    useAuth: () => ({ user: mocks.user, status: 'Authenticated' }),
}));
vi.mock('@/hooks/useRouter', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('@/hooks/useNextSearchParams', () => ({
    useNextSearchParams: () => ({
        searchParams: new URLSearchParams(),
        updateSearchParams: vi.fn(),
    }),
}));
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

const REF = { type: 'MEMBER', id: 'member.games-0001' };

function module(id: string, key: string, title: string) {
    return {
        id,
        name: '',
        type: CourseModuleType.PgnViewer,
        description: '',
        postscript: '',
        pgns: [`[StudyKey "${key}"]\n[StudyTitle "${title}"]\n\n1. d4 *`],
        coach: '',
        boardOrientation: 'white' as const,
    };
}

function twoSections(): Course {
    return {
        type: CourseType.Member,
        id: REF.id,
        owner: 'member',
        ownerDisplayName: 'Member',
        stripeId: '',
        name: 'My games course',
        description: '',
        color: 'None',
        cohorts: [],
        cohortRange: '',
        includedWithSubscription: false,
        availableForFreeUsers: false,
        status: CourseStatus.Draft,
        itemsKeyed: true,
        chapters: [
            { name: 'Model games', modules: [module('s1', 'k1', 'Existing')] },
            { name: 'Endgames', modules: [module('s2', 'k2', 'Rook ending')] },
        ],
    };
}

const TREE: FixtureEntry[] = [
    {
        folder: 'f-open',
        name: 'Openings',
        entries: [
            {
                folder: 'f-sic',
                name: 'Sicilian',
                entries: [{ game: 'g5', players: ['Fischer', 'Spassky'] }],
            },
            { game: 'g4', players: ['Tal', 'Botvinnik'] },
        ],
    },
    { game: 'g1', players: ['Anand', 'Carlsen'] },
    { game: 'g2', players: ['Polgar', 'Kasparov'] },
    { game: 'g3', players: ['Broken', 'Game'], pgn: '[White "Broken"]\n\n1. e4 e5 2. Ke3 *' },
    {
        game: 'g6',
        players: ['Long', 'Comment'],
        pgn: `[White "Long"]\n[Black "Comment"]\n\n1. e4 { ${'x'.repeat(250_000)} } e5 *`,
    },
    {
        game: 'g7',
        players: ['Longer', 'Comment'],
        pgn: `[White "Longer"]\n[Black "Comment"]\n\n1. e4 { ${'y'.repeat(260_000)} } e5 *`,
    },
];

/** The owner's games span two pages in All My Uploads. */
const UPLOAD_PAGES: [string, string, string][][] = [
    [['u1', 'Morozevich', 'Shirov']],
    [['u2', 'Nezhmetdinov', 'Chistiakov']],
];

function stored() {
    const course = mocks.server.stored(REF.type, REF.id);
    if (!course) throw new Error('not stored');
    return readCourse(course).sections.map((s) => [s.name, s.items.map((i) => i.title)]);
}

async function openTab() {
    renderWithIntl(<CourseManagePage courseRef={REF} />);
    await screen.findByText('Existing');
    fireEvent.click(screen.getByText('Add chapters', { selector: 'button' }));
    const dialog = within(screen.getByRole('dialog'));
    fireEvent.click(dialog.getByRole('tab', { name: 'From my games' }));
    await dialog.findByRole('checkbox', { name: 'Anand vs Carlsen' });
    return dialog;
}

async function done() {
    fireEvent.click(screen.getByText('Done', { selector: 'button' }));
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/study'));
}

const splitLabel = 'Start a new section for each folder';

describe('Add chapters from My Games', () => {
    beforeEach(() => {
        localStorage.clear();
        mocks.server = createFakeCourseServer();
        mocks.user = member;
        currentApi = api();
        mocks.tree = myGamesFixture('member', TREE);
        for (const [id, white, black] of UPLOAD_PAGES.flat()) {
            mocks.tree.pgns.set(id, `[White "${white}"]\n[Black "${black}"]\n\n1. d4 d5 *`);
        }
        mocks.gameVisibility.clear();
        mocks.gameRequests = [];
        mocks.holdGames = undefined;
        mocks.push.mockReset();
        const seeded = mocks.server.put(member, twoSections());
        if (seeded.status !== 200) throw new Error(JSON.stringify(seeded.body));
    });

    afterEach(() => {
        cleanup();
    });

    it('takes the selected mode when copying an empty page from My Games', async () => {
        mocks.tree.pgns.set('g1', '[StudyTitle "Notes"]\n\n{Intro.} *');
        const dialog = await openTab();
        fireEvent.click(dialog.getByRole('checkbox', { name: 'Anand vs Carlsen' }));
        const add = await dialog.findByRole('button', { name: 'Add 1 chapter' });
        expect(
            dialog.queryByRole('checkbox', { name: 'Chapters without moves are text pages' }),
        ).toBeNull();
        fireEvent.click(dialog.getByRole('switch', { name: 'Advanced' }));
        fireEvent.mouseDown(dialog.getByRole('combobox', { name: 'Mode' }));
        fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Read' }));
        fireEvent.click(add);
        await done();
        const course = mocks.server.stored(REF.type, REF.id);
        expect(course && readCourse(course).sections.at(-1)?.items.at(-1)?.settings.mode).toBe(
            'read',
        );
    });

    it('includes the current paste in the leave and reload warnings until cancelled', async () => {
        const dialog = await openTab();
        fireEvent.click(dialog.getByRole('tab', { name: 'Paste PGN' }));
        const paste = dialog.getByRole('textbox', { name: 'PGN' });
        fireEvent.change(paste, { target: { value: '1. e4 e5 *' } });
        const reload = new Event('beforeunload', { cancelable: true });
        window.dispatchEvent(reload);
        expect(reload.defaultPrevented).toBe(true);
        const enabled = mocks.guard?.enabled;
        expect(
            typeof enabled === 'function' ? enabled({ type: 'popstate', to: '/study' }) : enabled,
        ).toBe(true);
        expect(screen.getByTestId('course-save-state')).toHaveTextContent('Unsaved changes');
        fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
        expect(screen.getByTestId('course-save-state')).toHaveTextContent('Saved');
    });

    it('stops reading a deselected large folder and saves only the new selection', async () => {
        const games: FixtureEntry[] = Array.from({ length: 80 }, (_, n) => ({
            game: 'folder-' + String(n),
            players: ['Player ' + String(n), 'Opponent'],
        }));
        mocks.tree = myGamesFixture('member', [
            ...TREE,
            { folder: 'many', name: 'Many games', entries: games },
        ]);
        const held = Promise.withResolvers<undefined>();
        mocks.holdGames = held.promise;
        const dialog = await openTab();
        const folder = dialog.getByRole('checkbox', { name: 'Many games' });
        fireEvent.click(folder);
        await waitFor(() => expect(mocks.gameRequests).toHaveLength(4));
        fireEvent.click(folder);
        fireEvent.click(dialog.getByRole('checkbox', { name: 'Anand vs Carlsen' }));
        expect(dialog.getByRole('button', { name: 'Add' })).toBeDisabled();
        held.resolve(undefined);
        fireEvent.click(await dialog.findByRole('button', { name: 'Add 1 chapter' }));
        await done();
        expect(stored().at(-1)).toEqual(['Endgames', ['Rook ending', 'Anand vs Carlsen']]);
        expect(mocks.gameRequests.filter((id) => id.startsWith('folder-'))).toHaveLength(4);
    });

    it('keeps the oversized upload preview visible when a background My Games read finishes', async () => {
        const dialog = await openTab();
        const held = Promise.withResolvers<undefined>();
        mocks.holdGames = held.promise;
        fireEvent.click(dialog.getByRole('checkbox', { name: 'Anand vs Carlsen' }));
        await waitFor(() => expect(mocks.gameRequests).toEqual(['g1']));
        fireEvent.click(dialog.getByRole('tab', { name: 'Upload file' }));
        const pgn = '1. e4 { ' + 'x'.repeat(420_000) + ' } e5 *';
        const file = new File([pgn], 'large.pgn');
        fireEvent.change(dialog.getByTestId('add-file'), { target: { files: [file] } });
        expect(await dialog.findByTestId('add-import-preview')).toBeVisible();
        await act(async () => {
            held.resolve(undefined);
            await held.promise;
        });
        expect(dialog.getByTestId('add-import-preview')).toBeVisible();
        expect(dialog.getByRole('button', { name: 'Add' })).toBeDisabled();
    });

    it('keeps the replacement selection when a deselected game finishes last', async () => {
        const dialog = await openTab();
        const held = Promise.withResolvers<undefined>();
        mocks.holdGames = held.promise;
        const oldPick = dialog.getByRole('checkbox', { name: 'Anand vs Carlsen' });
        fireEvent.click(oldPick);
        await waitFor(() => expect(mocks.gameRequests).toEqual(['g1']));
        fireEvent.click(oldPick);
        mocks.holdGames = undefined;
        fireEvent.click(dialog.getByRole('checkbox', { name: 'Polgar vs Kasparov' }));
        await dialog.findByRole('button', { name: 'Add 1 chapter' });
        await act(async () => {
            held.resolve(undefined);
            await held.promise;
        });
        fireEvent.click(dialog.getByRole('button', { name: 'Add 1 chapter' }));
        await done();
        expect(stored().at(-1)).toEqual(['Endgames', ['Rook ending', 'Polgar vs Kasparov']]);
    });

    it('copies unlisted games only when the author owns them', async () => {
        mocks.gameVisibility.set('g1', { owner: 'member', unlisted: true });
        mocks.gameVisibility.set('g2', { owner: 'another', unlisted: true });
        const dialog = await openTab();
        fireEvent.click(dialog.getByRole('checkbox', { name: 'Anand vs Carlsen' }));
        fireEvent.click(dialog.getByRole('checkbox', { name: 'Polgar vs Kasparov' }));
        expect(
            await dialog.findByText(
                /Polgar vs Kasparov was left out because its owner keeps it unlisted/,
            ),
        ).toBeVisible();
        fireEvent.click(dialog.getByRole('button', { name: 'Add 1 chapter' }));
        await done();
        expect(stored().at(-1)).toEqual(['Endgames', ['Rook ending', 'Anand vs Carlsen']]);
    });

    it('uses the course audience for a copy of a listed game from another player', async () => {
        mocks.gameVisibility.set('g1', { owner: 'another', unlisted: false });
        const dialog = await openTab();
        fireEvent.click(dialog.getByRole('checkbox', { name: 'Anand vs Carlsen' }));
        fireEvent.click(await dialog.findByRole('button', { name: 'Add 1 chapter' }));
        await done();
        const reader = { ...member, username: 'subscriber' };
        expect(mocks.server.get(reader, REF.type, REF.id).status).toBe(404);
        cleanup();
        renderWithIntl(<CourseManagePage courseRef={REF} />);
        fireEvent.click(await screen.findByRole('tab', { name: 'Course Settings' }));
        fireEvent.mouseDown(
            await screen.findByRole('combobox', { name: 'Who can open this course' }),
        );
        fireEvent.click(
            within(screen.getByRole('listbox')).getByRole('option', { name: 'Other members' }),
        );
        mocks.push.mockClear();
        await done();
        const read = await mocks.server.api(() => reader).getCourse(REF.type, REF.id);
        expect(
            readCourse(read.data.course)
                .sections.at(-1)
                ?.items.map((i) => i.title),
        ).toEqual(['Rook ending', 'Anand vs Carlsen']);
    });

    it('says the games are copied and browses into a folder and back', async () => {
        const dialog = await openTab();
        expect(
            dialog.getByText(/Course readers can see the games you copy here/),
        ).toHaveTextContent('Later changes in My Games do not change the course.');

        fireEvent.click(dialog.getByRole('button', { name: /Openings/ }));
        expect(await dialog.findByRole('checkbox', { name: 'Tal vs Botvinnik' })).toBeTruthy();
        expect(dialog.getByRole('button', { name: /Sicilian/ })).toBeTruthy();
        expect(dialog.queryByRole('checkbox', { name: 'Anand vs Carlsen' })).toBeNull();

        fireEvent.click(dialog.getByText('Home'));
        expect(await dialog.findByRole('checkbox', { name: 'Anand vs Carlsen' })).toBeTruthy();
    });

    it('adds two checked games to the section Add to names, the last one by default', async () => {
        const dialog = await openTab();
        fireEvent.click(dialog.getByRole('checkbox', { name: 'Polgar vs Kasparov' }));
        fireEvent.click(dialog.getByRole('checkbox', { name: 'Anand vs Carlsen' }));
        expect(dialog.queryByRole('checkbox', { name: splitLabel })).toBeNull();
        expect(await dialog.findByText('2 games read.')).toBeTruthy();

        fireEvent.click(dialog.getByRole('button', { name: 'Add 2 chapters' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
        await done();
        expect(stored()).toEqual([
            ['Model games', ['Existing']],
            ['Endgames', ['Rook ending', 'Anand vs Carlsen', 'Polgar vs Kasparov']],
        ]);
    });

    it('makes a section of a checked folder and of its subfolder', async () => {
        const dialog = await openTab();
        fireEvent.click(dialog.getByRole('checkbox', { name: 'Openings' }));
        expect(dialog.getByRole('checkbox', { name: splitLabel })).toBeChecked();
        expect(await dialog.findByText('2 games read.')).toBeTruthy();
        expect(dialog.queryByRole('combobox', { name: 'Add to' })).toBeNull();

        fireEvent.click(dialog.getByRole('button', { name: /Openings/ }));
        expect(await dialog.findByRole('checkbox', { name: 'Tal vs Botvinnik' })).toBeChecked();
        expect(dialog.getByRole('checkbox', { name: 'Tal vs Botvinnik' })).toBeDisabled();

        fireEvent.click(dialog.getByRole('button', { name: 'Add 2 chapters' }));
        await done();
        expect(stored()).toEqual([
            ['Model games', ['Existing']],
            ['Endgames', ['Rook ending']],
            ['Openings', ['Tal vs Botvinnik']],
            ['Sicilian', ['Fischer vs Spassky']],
        ]);
    });

    it('keeps folder games in the chosen section when sections are off', async () => {
        const dialog = await openTab();
        fireEvent.click(dialog.getByRole('checkbox', { name: 'Openings' }));
        fireEvent.click(dialog.getByRole('checkbox', { name: splitLabel }));
        fireEvent.click(await dialog.findByRole('button', { name: 'Add 2 chapters' }));
        await done();
        expect(stored()).toEqual([
            ['Model games', ['Existing']],
            ['Endgames', ['Rook ending', 'Tal vs Botvinnik', 'Fischer vs Spassky']],
        ]);
    });

    it('names five left-out games from a folder and counts the rest in both views', async () => {
        mocks.tree = myGamesFixture('member', [
            ...TREE,
            {
                folder: 'broken-games',
                name: 'Broken games',
                entries: Array.from({ length: 8 }, (_, i) => ({
                    game: `broken-${i}`,
                    players: [`Player ${i + 1}`, 'Guest'],
                    pgn: '1. e4 e5 2. Ke3 *',
                })),
            },
        ]);
        const dialog = await openTab();
        fireEvent.click(dialog.getByRole('checkbox', { name: 'Broken games' }));
        for (const advanced of [false, true]) {
            if (advanced) fireEvent.click(dialog.getByRole('switch', { name: 'Advanced' }));
            const line = await dialog.findByText(/Player 1 vs Guest left out/);
            expect(line).toBeVisible();
            for (let player = 1; player <= 5; player++) {
                expect(line).toHaveTextContent(`Player ${player} vs Guest left out`);
            }
            expect(line).not.toHaveTextContent(/Player [6-8] vs Guest/);
            expect(line).toHaveTextContent('3 more games left out.');
        }
    });

    it('shows its progress and lists a game that cannot be read', async () => {
        const held = Promise.withResolvers<undefined>();
        mocks.holdGames = held.promise;
        const dialog = await openTab();
        fireEvent.click(dialog.getByRole('checkbox', { name: 'Anand vs Carlsen' }));
        fireEvent.click(dialog.getByRole('checkbox', { name: 'Broken vs Game' }));
        expect(await dialog.findByText('Reading 0 of 2 games…')).toBeTruthy();
        expect(dialog.getByRole('button', { name: 'Add' })).toBeDisabled();
        held.resolve(undefined);

        const line = await dialog.findByText(/1 game read\./);
        expect(line.textContent).toBe(
            '1 game read. Broken vs Game left out: it has an illegal move after 2 half-moves.',
        );
        fireEvent.click(dialog.getByRole('button', { name: 'Add 1 chapter' }));
        await done();
        expect(stored()).toEqual([
            ['Model games', ['Existing']],
            ['Endgames', ['Rook ending', 'Anand vs Carlsen']],
        ]);
    });

    it('previews a selection across courses and makes no changes when cancelled', async () => {
        const dialog = await openTab();
        fireEvent.click(dialog.getByRole('checkbox', { name: 'Long vs Comment' }));
        fireEvent.click(dialog.getByRole('checkbox', { name: 'Longer vs Comment' }));
        expect(await dialog.findByText('This import will be split into 2 courses.')).toBeVisible();
        fireEvent.click(dialog.getByRole('switch', { name: 'Advanced' }));
        const preview = await dialog.findByTestId('add-import-preview');
        expect(preview).toHaveTextContent('My games course (2)');
        expect(dialog.getByRole('button', { name: 'Import across 2 courses' })).toBeEnabled();
        fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
        await done();
        const { data } = await currentApi.listMemberCoursePage();
        expect(data.courses).toHaveLength(1);
        expect(stored()).toEqual([
            ['Model games', ['Existing']],
            ['Endgames', ['Rook ending']],
        ]);
    });

    it('lists every page of All My Uploads and adds a game from it', async () => {
        const dialog = await openTab();
        const uploads = dialog.getByRole('button', { name: /All My Uploads/ });
        expect(dialog.queryByRole('checkbox', { name: 'All My Uploads' })).toBeNull();

        fireEvent.click(uploads);
        expect(
            await dialog.findByRole('checkbox', { name: 'Nezhmetdinov vs Chistiakov' }),
        ).toBeTruthy();
        fireEvent.click(dialog.getByRole('checkbox', { name: 'Morozevich vs Shirov' }));
        fireEvent.click(dialog.getByText('Home'));
        fireEvent.click(await dialog.findByRole('checkbox', { name: 'Anand vs Carlsen' }));

        fireEvent.click(await dialog.findByRole('button', { name: 'Add 2 chapters' }));
        await done();
        expect(stored()).toEqual([
            ['Model games', ['Existing']],
            ['Endgames', ['Rook ending', 'Morozevich vs Shirov', 'Anand vs Carlsen']],
        ]);
    });

    it('keeps the selection when the author looks at another tab', async () => {
        const dialog = await openTab();
        fireEvent.click(dialog.getByRole('checkbox', { name: 'Anand vs Carlsen' }));
        fireEvent.click(dialog.getByRole('tab', { name: 'Paste PGN' }));
        fireEvent.click(dialog.getByRole('tab', { name: 'From my games' }));
        expect(dialog.getByRole('checkbox', { name: 'Anand vs Carlsen' })).toBeChecked();
        expect(await dialog.findByRole('button', { name: 'Add 1 chapter' })).toBeTruthy();
        expect(mocks.gameRequests).toEqual(['g1']);
    });
});
