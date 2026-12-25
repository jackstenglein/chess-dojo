import { GameContext } from '@/context/useGame';
import { Game } from '@/database/game';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PgnTextBanners } from './PgnText';

vi.mock('@/components/games/edit/UnpublishedGameBanner', () => ({
    UnpublishedGameBanner: () => <div>not published</div>,
}));
vi.mock('@/components/games/edit/UnsavedGameBanner', () => ({ UnsavedGameBanner: () => null }));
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
    afterEach(cleanup);

    it('shows the unpublished notice for a game in My Games', () => {
        renderBanners({ unlisted: true, directories: ['me/other', 'me/mygames'] });
        expect(screen.getByText('not published')).toBeInTheDocument();
    });

    it.each([
        ['in another folder', { unlisted: true, directories: ['me/other'] }],
        ['in no folder', { unlisted: true }],
        ['in someone else’s My Games', { unlisted: true, directories: ['them/mygames'] }],
        ['published', { unlisted: false, directories: ['me/mygames'] }],
    ])('hides the notice for a game which is %s', (_, game) => {
        renderBanners(game);
        expect(screen.queryByText('not published')).not.toBeInTheDocument();
    });

    it('hides the notice from people who do not own the game', () => {
        renderBanners({ unlisted: true, directories: ['me/mygames'] }, false);
        expect(screen.queryByText('not published')).not.toBeInTheDocument();
    });
});
