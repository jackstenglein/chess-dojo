import { renderWithIntl } from '@/i18n/intl.test';
import { Chess } from '@jackstenglein/chess';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { ComponentProps, createRef } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import KeyboardHandler from './KeyboardHandler';
import { ChessContext } from './PgnBoard';

vi.mock('../Board', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    useReconcile: () => vi.fn(),
}));

type ContextValue = ComponentProps<typeof ChessContext.Provider>['value'];

let chess: Chess;

beforeEach(() => {
    localStorage.clear();
    chess = new Chess({ pgn: '1. e4 (1. d4 d5) (1. c4) 1... e5 *' });
    chess.seek(null);
    renderWithIntl(
        <ChessContext.Provider value={{ chess, board: {} } as unknown as ContextValue}>
            <KeyboardHandler underboardRef={createRef()} />
        </ChessContext.Provider>,
    );
});

afterEach(cleanup);

function pressRight(init: KeyboardEventInit = {}) {
    act(() => {
        fireEvent.keyDown(window, { key: 'ArrowRight', code: 'ArrowRight', ...init });
    });
}

it('asks which variation to follow when stepping into a branch', () => {
    pressRight();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(chess.currentMove()).toBeNull();
});

it('still asks when the keyup of a modifier was lost', () => {
    fireEvent.keyDown(window, { key: 'Shift', code: 'ShiftLeft', shiftKey: true });
    pressRight();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(chess.currentMove()).toBeNull();
});

it('goes to the first variation while Shift is held', () => {
    pressRight({ shiftKey: true });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(chess.currentMove()?.san).toBe('d4');
});
