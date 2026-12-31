import { ChessContext } from '@/board/pgn/PgnBoard';
import { renderWithIntl } from '@/i18n/intl.test';
import { Chess } from '@jackstenglein/chess';
import { act, cleanup, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import GameComment from './GameComment';
import Variation from './Variation';

afterEach(cleanup);

it('scrolls to a changed move when the game annotation field has focus', () => {
    const chess = new Chess({ pgn: '1. e4 e5 *' });
    const [move] = chess.history();
    chess.seek(move);
    const scroll = vi.fn();
    renderWithIntl(
        <ChessContext.Provider value={{ chess }}>
            <textarea aria-label='Annotation' />
            <Variation handleScroll={scroll} />
        </ChessContext.Provider>,
    );
    screen.getByRole('textbox', { name: 'Annotation' }).focus();
    scroll.mockClear();
    act(() => chess.setCommand('dojoComment', 'saved-id', move));
    expect(scroll).toHaveBeenCalledOnce();
});

it('retains the game comment divider when an annotator enters whitespace', () => {
    const chess = new Chess();
    renderWithIntl(
        <ChessContext.Provider value={{ chess }}>
            <GameComment />
        </ChessContext.Provider>,
    );
    expect(screen.queryByRole('separator')).toBeNull();
    act(() => chess.setComment(' ', undefined, null));
    expect(screen.getByRole('separator')).toBeInTheDocument();
});
