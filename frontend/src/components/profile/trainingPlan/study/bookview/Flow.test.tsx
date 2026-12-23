import { renderWithIntl } from '@/i18n/intl.test';
import { Chess, Move } from '@jackstenglein/chess';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Flow } from './Flow';
import { DiagramContext } from './shared';

vi.mock('@/board/Board', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/board/Board')>()),
    default: () => <div data-testid='chessboard' />,
}));

afterEach(cleanup);

const annotated =
    '{Opening thought.} 1.e4! {Take space.} e5 (1...c5 {Counterplay.} 2.Nf3 (2.Nc3 {Develop.}) d6) 2.Nf3 {[#]} Nc6 1-0';

function read(pgn = annotated) {
    const game = new Chess({ pgn });
    function Reader() {
        const [current, select] = useState<Move | null>(null);
        return (
            <DiagramContext.Provider value={{ show: vi.fn() }}>
                <Flow game={game} current={current} select={select} />
            </DiagramContext.Provider>
        );
    }
    renderWithIntl(<Reader />);
    return within(screen.getByRole('article'));
}

describe('the chapter text', () => {
    it('sets every variation into the text and shows where the game resumes', () => {
        const text = read();
        expect(
            text.getAllByRole('button').map((button) => button.getAttribute('aria-label')),
        ).toEqual([
            '1. e4!',
            '1... e5',
            '1... c5',
            '2. Nf3',
            '2. Nc3',
            '2... d6',
            '2. Nf3',
            '2... Nc6',
        ]);
        expect(text.getByText('Develop.')).toBeVisible();
        expect(text.getByText('Game line')).toBeVisible();
        const content = screen.getByRole('article').textContent?.replace(/\s+/g, ' ');
        expect(content).toMatch(
            /Opening thought\..*e4!.*Take space\..*e5.*Counterplay\..*Develop\..*d6.*Game line.*Nf3.*Nc6.*1-0/,
        );
        expect(content).not.toContain('[#]');
    });

    it('marks only the selected move and leaves its text, element and neighboring prose in place', () => {
        const text = read();
        const nested = text.getByRole('button', { name: '2. Nc3' });
        const first = text.getByRole('button', { name: '1. e4!' });
        const original = screen.getByRole('article').textContent;
        fireEvent.click(nested);
        expect(nested).toHaveAttribute('aria-current', 'step');
        expect(text.getByText('Develop.')).toBeVisible();
        fireEvent.click(first);
        expect(nested).not.toHaveAttribute('aria-current');
        expect(first).toHaveAttribute('aria-current', 'step');
        expect(screen.getByRole('article').textContent).toBe(original);
        expect(text.getByRole('button', { name: '2. Nc3' })).toBe(nested);
        expect(text.queryByTestId('chessboard')).toBeNull();
    });

    it('keeps author Markdown and renders embedded diagrams without a board inside the text', () => {
        const text = read('1.e4 {Choose **activity**. ![](fen)} e5 *');
        expect(text.getByText('activity').tagName).toBe('STRONG');
        expect(text.getByRole('button', { name: 'Show position' })).toBeVisible();
        expect(text.queryByTestId('chessboard')).toBeNull();
        fireEvent.click(text.getByRole('button', { name: '1. e4' }));
        expect(text.queryByTestId('chessboard')).toBeNull();
    });

    it('displays author line breaks inside a single Markdown paragraph', () => {
        const text = read('1.e4 {First line.\nSecond line.} e5 *');
        const paragraph = text.getByText('First line. Second line.');
        expect(paragraph.textContent).toContain('First line.\nSecond line.');
        expect(getComputedStyle(paragraph).whiteSpace).toBe('pre-line');
    });

    it('shows the whole bare game, including its last move and result', () => {
        const text = read('1.f3 e5 2.g4 Qh4# 0-1');
        expect(text.getAllByRole('button')).toHaveLength(4);
        expect(text.getByRole('button', { name: '1. f3' })).toBeVisible();
        expect(text.getByRole('button', { name: '2... Qh4#' })).toBeVisible();
        expect(text.getByText('0-1')).toBeVisible();
    });

    it('starts with the actual move number and side to move from a FEN', () => {
        const text = read(
            '[SetUp "1"]\n[FEN "8/8/8/8/8/3k4/8/3K4 b - - 0 37"]\n\n37...Ke3 38.Kc2 *',
        );
        expect(text.getByRole('button', { name: '37... Ke3' })).toHaveTextContent('37... Ke3');
        expect(text.getByRole('button', { name: '38. Kc2' })).toHaveTextContent('38. Kc2');
    });
});
