import { GameContext } from '@/context/useGame';
import { Game, GameResult } from '@/database/game';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PgnTextBanners } from './PgnText';

const api = vi.hoisted(() => ({ listBreadcrumbs: vi.fn() }));
vi.mock('@/api/Api', () => ({ useApi: () => api }));
vi.mock('@/components/games/edit/UnpublishedGameBanner', () => ({
    UnpublishedGameBanner: () => <div>not published</div>,
}));
vi.mock('@/components/games/edit/UnsavedGameBanner', () => ({
    UnsavedGameBanner: () => <div>unsaved</div>,
}));
vi.mock('../boardTools/underboard/comments/SaveAllVariationsButton', () => ({
    default: () => null,
    SaveAllVariationsButton: () => null,
}));

function renderBanners(game: Partial<Game>, isOwner = true) {
    render(
        <GameContext.Provider value={{ game: { owner: 'me', ...game } as Game, isOwner }}>
            <PgnTextBanners />
        </GameContext.Provider>,
    );
}

describe('PgnTextBanners', () => {
    beforeEach(() => {
        // `inside` is a folder in a folder in My Games. Any other folder is only in Home.
        api.listBreadcrumbs.mockReset().mockImplementation(({ id }: { id: string }) =>
            Promise.resolve({
                data: {
                    [`me/${id}`]: {},
                    ...(id === 'inside' ? { 'me/parent': {}, 'me/mygames': {} } : {}),
                    'me/home': {},
                },
            }),
        );
    });
    afterEach(cleanup);

    it('shows the unpublished notice for a game in My Games', () => {
        renderBanners({ unlisted: true, directories: ['me/other', 'me/mygames'] });
        expect(screen.getByText('not published')).toBeInTheDocument();
        expect(api.listBreadcrumbs).not.toHaveBeenCalled();
    });

    it('skips the folder lookup for a Reader working copy', () => {
        renderBanners({
            unlisted: true,
            directories: ['me/inside'],
            headers: {
                White: '',
                Black: '',
                Site: '',
                Date: '',
                Result: GameResult.Incomplete,
                StudyItem: 'chapter',
            },
        });
        expect(api.listBreadcrumbs).not.toHaveBeenCalled();
        expect(screen.queryByText('not published')).not.toBeInTheDocument();
    });

    it.each([true, false])('honors silentUnsaved=%s', (silentUnsaved) => {
        render(
            <GameContext.Provider value={{ unsaved: true, silentUnsaved }}>
                <PgnTextBanners />
            </GameContext.Provider>,
        );
        expect(Boolean(screen.queryByText('unsaved'))).toBe(!silentUnsaved);
    });

    it('shows the notice for a game in a folder inside My Games', async () => {
        renderBanners({ unlisted: true, directories: ['me/other', 'me/inside'] });
        expect(await screen.findByText('not published')).toBeInTheDocument();
    });

    it('hides the notice if the folders cannot be checked', async () => {
        api.listBreadcrumbs.mockRejectedValue(new Error('offline'));
        renderBanners({ unlisted: true, directories: ['me/inside'] });
        await act(() => Promise.resolve());
        expect(screen.queryByText('not published')).not.toBeInTheDocument();
    });

    it.each([
        ['in another folder', { unlisted: true, directories: ['me/other'] }],
        ['in no folder', { unlisted: true }],
        ['in someone else’s My Games', { unlisted: true, directories: ['them/mygames'] }],
        ['published', { unlisted: false, directories: ['me/mygames'] }],
    ])('hides the notice for a game which is %s', async (_, game) => {
        renderBanners(game);
        await act(() => Promise.resolve());
        expect(screen.queryByText('not published')).not.toBeInTheDocument();
    });

    it('hides the notice from people who do not own the game', () => {
        renderBanners({ unlisted: true, directories: ['me/mygames', 'me/inside'] }, false);
        expect(api.listBreadcrumbs).not.toHaveBeenCalled();
        expect(screen.queryByText('not published')).not.toBeInTheDocument();
    });
});
