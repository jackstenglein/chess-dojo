import { ChessContext } from '@/board/pgn/PgnBoard';
import { renderWithIntl } from '@/i18n/intl.test';
import { Chess } from '@jackstenglein/chess';
import { cleanup, screen } from '@testing-library/react';
import type { JSX } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import BoardButtons from './BoardButtons';

vi.mock('@/board/Board', () => ({ useReconcile: () => () => undefined }));

function rowButtons(boardButtons?: JSX.Element) {
    const view = renderWithIntl(
        <ChessContext.Provider value={{ chess: new Chess(), slots: { boardButtons } }}>
            <BoardButtons />
        </ChessContext.Provider>,
    );
    const names = screen
        .getAllByRole('button')
        .map((button) => button.getAttribute('aria-label') ?? button.textContent);
    view.unmount();
    return names;
}

describe('BoardButtons', () => {
    afterEach(() => {
        cleanup();
    });

    it('appends the slot after the copy and navigation buttons', () => {
        const plain = rowButtons();
        const withSlot = rowButtons(<button>Slot</button>);
        expect(plain).toEqual(['Copy', 'first move', 'previous move', 'next move', 'last move']);
        expect(withSlot).toEqual([...plain, 'Slot']);
    });
});
