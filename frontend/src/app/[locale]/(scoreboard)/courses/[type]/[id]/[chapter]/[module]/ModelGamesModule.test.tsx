import { polgarPart1 } from '@/components/profile/trainingPlan/study/overviewFixtures';
import { CourseType } from '@/database/course';
import { renderWithIntl } from '@/i18n/intl.test';
import { Chessground } from '@lichess-org/chessground';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import ExercisesModule from './ExercisesModule';
import ModelGamesModule from './ModelGamesModule';
import PgnViewerModule from './PgnViewerModule';

vi.mock('@lichess-org/chessground', { spy: true });
vi.mock('@/hooks/useIsInMyGames', () => ({ useIsInMyGames: () => false }));
vi.mock('next-navigation-guard', () => ({
    useNavigationGuard: () => ({ active: false, accept: vi.fn(), reject: vi.fn() }),
}));
vi.mock('@/board/pgn/explorer/Explorer', () => ({ default: () => null }));
vi.mock('@/board/pgn/explorer/player/PlayerOpeningTree', () => ({
    PlayerOpeningTreeProvider: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock('@/board/pgn/boardTools/underboard/share/MergeLineDialog', () => ({
    MergeLineDialog: () => null,
}));
vi.mock('@/auth/Auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    useAuth: () => ({ user: { username: 'student' } }),
}));

const course = { ...polgarPart1, type: CourseType.Opening };
const fixture = polgarPart1.chapters?.[0].modules[0];
if (!fixture) throw new Error('Missing game fixture');
const game = { ...fixture, pgns: ['[Event "Example"]\n\n1. e4 *'] };

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

it.each([
    ['model games', ModelGamesModule],
    ['PGN viewer', PgnViewerModule],
] as const)(
    'keeps the original share options for %s without course export settings',
    async (_, GameModule) => {
        renderWithIntl(<GameModule course={course} module={game} />);
        fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
        expect(screen.getByRole('menuitem', { name: 'Copy FEN' })).toBeVisible();
        expect(screen.queryByRole('menuitem', { name: 'Copy PGN' })).toBeNull();
        fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
        await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());

        fireEvent.contextMenu((await screen.findAllByTestId('pgn-text-move-button'))[0]);
        const merge = screen.getByRole('menuitem', { name: /merge line into game/i });
        expect(merge).toBeVisible();
        fireEvent.keyDown(merge, { key: 'Escape' });
        await waitFor(() => expect(merge).not.toBeInTheDocument());

        fireEvent.click(await screen.findByTestId('underboard-button-more'));
        fireEvent.click(screen.getByRole('menuitem', { name: /share/i }));
        for (const name of [
            /copy current line/i,
            /merge current line/i,
            /download pdf/i,
            /^gif$/i,
        ]) {
            expect(screen.getByRole('button', { name })).toBeVisible();
        }
        for (const name of [/copy pgn/i, /download pgn/i, /clone game/i]) {
            expect(screen.queryByRole('button', { name })).toBeNull();
        }
    },
);

it.each([
    ['model games', ModelGamesModule],
    ['exercises', ExercisesModule],
] as const)(
    'preserves raw PGN recovery for %s without course export settings',
    async (_, GameModule) => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        vi.mocked(Chessground).mockImplementationOnce(() => {
            throw new Error('Cannot draw this position');
        });
        renderWithIntl(<GameModule course={course} module={game} />);
        expect(await screen.findByText(/raw pgn:/i)).toHaveTextContent('1. e4');
        expect(screen.getByRole('button', { name: 'Copy PGN' })).toBeVisible();
    },
);
