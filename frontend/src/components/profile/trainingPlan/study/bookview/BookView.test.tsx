import { renderWithIntl } from '@/i18n/intl.test';
import { Chessground } from '@lichess-org/chessground';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BookView } from './BookView';

const PGN = '1.e4 e5 (1...c5 2.Nf3 (2.Nc3 Nc6)) 2.Bc4 *';

vi.mock('@lichess-org/chessground', { spy: true });

afterEach(cleanup);

function liveBoard() {
    const mounted = vi.mocked(Chessground).mock.results.at(-1);
    return mounted?.type === 'return' ? mounted.value : undefined;
}

function read(pgn = PGN) {
    return renderWithIntl(<BookView itemKey='first' orientation='white' pgn={pgn} />);
}

describe('Book', () => {
    it('gives the text one column until the board opens and reclaims it on close', () => {
        read();
        const grid = screen.getByRole('article').closest('[data-book-scroll]')?.parentElement;
        if (!grid) throw new Error('Missing book grid');
        expect(getComputedStyle(grid).gridTemplateColumns).toBe('minmax(0, 1fr)');
        fireEvent.click(screen.getByRole('button', { name: '1. e4' }));
        expect(getComputedStyle(grid).gridTemplateColumns).toBe('minmax(0, 1fr) min(32%, 360px)');
        fireEvent.click(screen.getByRole('button', { name: 'Hide board' }));
        expect(getComputedStyle(grid).gridTemplateColumns).toBe('minmax(0, 1fr)');
    });

    it('opens an embedded diagram on a text page without offering the starting position', () => {
        read('{A diagram ![](fen).} *');
        expect(screen.queryByRole('button', { name: 'Starting position' })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Show position' }));
        expect(screen.getByRole('img')).toBeVisible();
    });

    it('opens one board on request, changes its position and closes back to the move', () => {
        read();
        expect(screen.queryByRole('img')).toBeNull();
        const first = screen.getByRole('button', { name: '1. e4' });
        fireEvent.click(first);
        const board = screen.getByRole('img', { name: 'After 1. e4' });
        expect(liveBoard()?.getFen()).toBe('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR');
        expect(screen.getByRole('button', { name: 'previous move' })).toBeEnabled();
        const next = screen.getByRole('button', { name: '1... e5' });
        fireEvent.click(next);
        expect(screen.getByRole('img')).toBe(board);
        expect(liveBoard()?.getFen()).toBe('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR');
        fireEvent.click(screen.getByRole('button', { name: 'Hide board' }));
        expect(screen.queryByRole('img')).toBeNull();
        expect(next).toHaveFocus();
    });

    it('toggles the displayed move, including after stepping to it, and each diagram occurrence', () => {
        read('1.e4 {Compare ![](fen) and ![](fen).} e5 *');
        const first = screen.getByRole('button', { name: '1. e4' });
        const second = screen.getByRole('button', { name: '1... e5' });
        const [left, right] = screen.getAllByRole('button', { name: 'Show position' });
        fireEvent.click(first);
        fireEvent.click(screen.getByRole('button', { name: 'next move' }));
        fireEvent.click(second);
        expect(screen.queryByRole('img')).toBeNull();
        fireEvent.click(left);
        fireEvent.click(right);
        expect(right).toHaveAttribute('aria-current', 'step');
        fireEvent.click(right);
        expect(screen.queryByRole('img')).toBeNull();
        fireEvent.click(first);
        fireEvent.click(first);
        expect(screen.queryByRole('img')).toBeNull();
    });

    it('updates the last-move squares when two lines reach the same position', () => {
        read('1.e4 e5 2.Nf3 (2.Bc4 Nf6 3.Nf3 Nc6) 2...Nc6 3.Bc4 Nf6 *');
        fireEvent.click(screen.getByRole('button', { name: '3... Nf6' }));
        const position = liveBoard()?.getFen();
        expect(liveBoard()?.state.lastMove).toEqual(['g8', 'f6']);
        fireEvent.click(screen.getByRole('button', { name: '3... Nc6' }));
        expect(liveBoard()?.getFen()).toBe(position);
        expect(liveBoard()?.state.lastMove).toEqual(['b8', 'c6']);
    });

    it('opens the exact diagram in its one board and returns to that occurrence in the text', () => {
        const fen = '8/8/8/8/8/3k4/8/3K4 b - - 0 37';
        read(`1.e4 {Compare ![${fen}](fen) with ![${fen}](fen) and ![](fen).} e5 *`);
        const text = screen.getByRole('article');
        const pane = text.closest<HTMLElement>('[data-book-scroll]');
        if (!pane) throw new Error('Missing text pane');
        const move = screen.getByRole('button', { name: '1. e4' });
        const priorMove = screen.getByRole('button', { name: '1... e5' });
        fireEvent.click(priorMove);
        expect(liveBoard()?.state.turnColor).toBe('white');
        const board = screen.getByRole('img');
        const diagrams = screen.getAllByRole('button', { name: 'Show position' });
        expect(diagrams).toHaveLength(3);
        pane.scrollTop = 100;
        vi.spyOn(diagrams[1], 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 500, 40, 24));
        fireEvent.click(diagrams[1]);
        expect(screen.getByRole('img')).toBe(board);
        expect(liveBoard()?.getFen()).toBe(fen.split(' ')[0]);
        expect(liveBoard()?.state.turnColor).toBe('black');
        expect(liveBoard()?.state.lastMove ?? []).toEqual([]);
        expect(diagrams[0]).not.toHaveAttribute('aria-current');
        expect(priorMove).not.toHaveAttribute('aria-current');
        expect(diagrams[1]).toHaveAttribute('aria-current', 'step');
        expect(pane.scrollTop).toBe(100);
        fireEvent.click(screen.getByRole('button', { name: 'Show position in text' }));
        expect(pane.scrollTop).toBeGreaterThan(100);
        fireEvent.click(screen.getByRole('button', { name: 'Hide board' }));
        expect(diagrams[1]).toHaveFocus();
        fireEvent.click(diagrams[2]);
        expect(liveBoard()?.getFen()).toBe('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR');
        fireEvent.click(move);
        expect(move).toHaveAttribute('aria-current', 'step');
        expect(diagrams[2]).not.toHaveAttribute('aria-current');
        expect(liveBoard()?.state.lastMove).toEqual(['e2', 'e4']);
    });

    it('uses the enclosing position for a malformed diagram and skips ordinary images', () => {
        read('1.e4 {![Photo](https://example.com/photo.png) Compare ![Invalid alt](fen).} e5 *');
        expect(screen.getAllByRole('button', { name: 'Show position' })).toHaveLength(1);
        fireEvent.click(screen.getByRole('button', { name: 'Show position' }));
        expect(liveBoard()?.getFen()).toBe('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR');
        fireEvent.click(screen.getByRole('button', { name: '1... e5' }));
        expect(screen.getByRole('img')).toHaveAccessibleName('After 1... e5');
    });

    it('steps from a first-move variation to the chapter FEN and back to the same line', () => {
        const fen = '8/8/8/8/8/3k4/8/3K4 b - - 0 37';
        read(`[SetUp "1"]\n[FEN "${fen}"]\n\n37...Ke3 (37...Kc3) 38.Kc2 *`);
        const variation = screen.getByRole('button', { name: '37... Kc3' });
        fireEvent.click(variation);
        fireEvent.keyDown(variation, { key: 'ArrowLeft' });
        expect(screen.getByRole('img')).toHaveAccessibleName('Starting position');
        expect(liveBoard()?.getFen()).toBe(fen.split(' ')[0]);
        expect(liveBoard()?.state.lastMove ?? []).toEqual([]);
        expect(screen.getByRole('button', { name: 'previous move' })).toBeDisabled();
        fireEvent.keyDown(variation, { key: 'ArrowRight' });
        expect(screen.getByRole('img')).toHaveAccessibleName('After 37... Kc3');
        fireEvent.click(screen.getByRole('button', { name: 'previous move' }));
        expect(screen.getByRole('img')).toHaveAccessibleName('Starting position');
    });

    it('retraces the inspected variation after stepping backwards across a fork', () => {
        read();
        const move = screen.getByRole('button', { name: '2. Nc3' });
        fireEvent.click(move);
        fireEvent.keyDown(move, { key: 'ArrowLeft' });
        expect(screen.getByRole('img')).toHaveAccessibleName('After 1... c5');
        fireEvent.keyDown(move, { key: 'ArrowRight' });
        expect(screen.getByRole('img')).toHaveAccessibleName('After 2. Nc3');
        fireEvent.click(screen.getByRole('button', { name: 'next move' }));
        expect(screen.getByRole('img')).toHaveAccessibleName('After 2... Nc6');
        expect(screen.getByRole('button', { name: 'next move' })).toBeDisabled();
        // Disabling the last board button can return keyboard focus to the page.
        fireEvent.keyDown(document.body, { key: 'ArrowLeft' });
        expect(screen.getByRole('img')).toHaveAccessibleName('After 2. Nc3');
        fireEvent.keyDown(move, { key: 'Escape' });
        expect(move).toHaveFocus();
    });

    it('only scrolls to the highlighted move when the reader asks to locate it', () => {
        read();
        const pane = screen.getByRole('article').closest<HTMLElement>('[data-book-scroll]');
        if (!pane) throw new Error('Missing text pane');
        const move = screen.getByRole('button', { name: '2. Nc3' });
        pane.scrollTop = 30;
        vi.spyOn(move, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 500, 40, 24));
        fireEvent.click(move);
        expect(pane.scrollTop).toBe(30);
        fireEvent.click(screen.getByRole('button', { name: 'Show move in text' }));
        expect(pane.scrollTop).toBeGreaterThan(30);
    });

    it('opens a different chapter as text even when it has the same score', () => {
        const view = read();
        fireEvent.click(screen.getByRole('button', { name: '1. e4' }));
        view.rerender(<BookView itemKey='second' orientation='white' pgn={PGN} />);
        expect(screen.queryByRole('img')).toBeNull();
        expect(screen.getByRole('button', { name: '1. e4' })).not.toHaveAttribute('aria-current');
    });

    it('can inspect a diagram-only chapter from its starting position', () => {
        read('[SetUp "1"]\n[FEN "8/8/8/8/8/3k4/8/3K4 b - - 0 37"]\n\n{Evaluate the position.} *');
        expect(screen.getByText('Evaluate the position.')).toBeVisible();
        fireEvent.click(screen.getByRole('button', { name: 'Starting position' }));
        expect(screen.getByRole('img')).toHaveAccessibleName('Starting position');
        expect(liveBoard()?.getFen()).toBe('8/8/8/8/8/3k4/8/3K4');
    });
});
