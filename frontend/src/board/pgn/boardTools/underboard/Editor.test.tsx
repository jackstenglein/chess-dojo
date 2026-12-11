import { renderWithIntl } from '@/i18n/intl.test';
import { Chess, CommentType } from '@jackstenglein/chess';
import { LocalizationProvider } from '@mui/x-date-pickers-pro';
import { AdapterLuxon } from '@mui/x-date-pickers-pro/AdapterLuxon';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ChessContext } from '../../PgnBoard';
import { setEditorComment } from './commentEditing';
import Editor from './Editor';

function renderEditor(chess: Chess) {
    return renderWithIntl(
        <LocalizationProvider dateAdapter={AdapterLuxon}>
            <ChessContext.Provider value={{ chess, config: { allowMoveDeletion: true } }}>
                <Editor />
            </ChessContext.Provider>
        </LocalizationProvider>,
    );
}

function nagButton(label: string) {
    const button = screen.getByText(label, { selector: 'p' }).closest('button');
    if (!button) throw new Error(`No ${label} button`);
    return button;
}

function commentBox() {
    return screen.getByRole('textbox', { name: 'Comments' });
}

describe('Editor tab', () => {
    afterEach(() => cleanup());

    it('writes comments to the current move', () => {
        const chess = new Chess({ pgn: '1. e4 e5 2. Nf3' });
        renderEditor(chess);

        fireEvent.change(commentBox(), { target: { value: 'Develops a piece' } });

        expect(chess.currentMove()?.commentAfter).toBe('Develops a piece');
    });

    it('shows comments typed elsewhere, such as the comment button under the board', () => {
        const chess = new Chess({ pgn: '1. e4 e5 2. Nf3' });
        renderEditor(chess);

        act(() => setEditorComment(chess, 'From the board bar', CommentType.After));

        expect(commentBox()).toHaveValue('From the board bar');
    });

    it('edits the text before a mainline move in the same place as the board bar', () => {
        const chess = new Chess({ pgn: '1. e4 e5 2. Nf3' });
        renderEditor(chess);

        fireEvent.click(screen.getByLabelText('Comment Before'));
        fireEvent.change(commentBox(), { target: { value: 'Before Nf3' } });

        const move = chess.currentMove();
        expect(move?.previous?.commentAfter).toBe('Before Nf3');
        expect(move?.commentMove ?? '').toBe('');
    });

    it('sets annotation symbols on the current move', () => {
        const chess = new Chess({ pgn: '1. e4 e5 2. Nf3' });
        renderEditor(chess);

        fireEvent.click(nagButton('!'));
        expect(chess.currentMove()?.nags).toEqual(['$1']);

        fireEvent.click(nagButton('!'));
        expect(chess.currentMove()?.nags ?? []).toEqual([]);
    });

    it('shows symbols set elsewhere as selected', () => {
        const chess = new Chess({ pgn: '1. e4 e5 2. Nf3' });
        renderEditor(chess);

        act(() => chess.setNags(['$2']));

        expect(nagButton('?')).toHaveAttribute('aria-pressed', 'true');
    });
});
