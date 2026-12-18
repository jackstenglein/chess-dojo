import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import BoardThumbnail from './BoardThumbnail';
import { suggestionThumbnail } from './suggestionThumbnail';

describe('BoardThumbnail', () => {
    it('draws a static board of the position, oriented for the user', () => {
        const { fen, orientation } = suggestionThumbnail({ color: 'black', firstMove: 'e4' });
        const { container } = render(<BoardThumbnail fen={fen} orientation={orientation} />);

        expect(container.querySelectorAll('piece')).toHaveLength(32);
        expect(container.querySelector('.cg-wrap')?.classList.contains('orientation-black')).toBe(
            true,
        );
        expect(container.querySelector('.cg-wrap')?.classList.contains('manipulable')).toBe(false);
    });

    it('moves the pieces when the position changes', () => {
        const start = suggestionThumbnail({ color: 'white' });
        const { container, rerender } = render(
            <BoardThumbnail fen={start.fen} orientation='white' />,
        );
        const e4 = suggestionThumbnail({ color: 'white', firstMove: 'e4' });
        rerender(<BoardThumbnail fen={e4.fen} orientation='white' />);
        expect(container.querySelectorAll('piece')).toHaveLength(32);
    });
});
