import { ChessContext } from '@/board/pgn/PgnBoard';
import { renderWithIntl } from '@/i18n/intl.test';
import { Chess } from '@jackstenglein/chess';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { ReactNode, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EngineControlContext } from './engine/EngineControl';
import MoveButton from './MoveButton';
import { UnderboardPgnText } from './PgnText';

type ScrollHandler = (child: HTMLElement | null) => void;
const mocks = vi.hoisted(() => ({ variation: vi.fn<(handleScroll: ScrollHandler) => void>() }));

vi.mock('./Variation', () => ({
    default: ({ handleScroll }: { handleScroll: ScrollHandler }) => {
        mocks.variation(handleScroll);
        return <div data-testid='variation' />;
    },
}));
vi.mock('../boardTools/underboard/share/MergeLineDialog', () => ({ MergeLineDialog: () => null }));
vi.mock('./GameComment', () => ({ default: () => null }));
vi.mock('./StartingPositionComments', () => ({ default: () => null }));
vi.mock('./Result', () => ({ default: () => null }));
vi.mock('@/stockfish/hooks/useEval', () => ({ useEval: () => undefined }));
vi.mock('@/stockfish/hooks/useChessDb', () => ({
    useChessDB: () => ({ pv: undefined, pvLoading: false }),
}));
vi.mock('./engine/EvaluationSection', () => ({ EvaluationSection: () => null }));
vi.mock('./engine/Settings', () => ({ default: () => null }));

function EngineOwner({ children }: { children: ReactNode }) {
    const [enabled, setEnabled] = useState(false);
    return (
        <EngineControlContext.Provider value={{ enabled, setEnabled }}>
            <button data-testid='row-toggle' onClick={() => setEnabled(!enabled)} />
            {children}
        </EngineControlContext.Provider>
    );
}

/** The Reader renders the panel on every timer tick. */
function TickingParent() {
    const [, setTick] = useState(0);
    return (
        <>
            <button data-testid='tick' onClick={() => setTick((v) => v + 1)} />
            <UnderboardPgnText />
        </>
    );
}

describe('UnderboardPgnText', () => {
    afterEach(() => {
        cleanup();
        mocks.variation.mockReset();
    });

    it('shows and hides the engine controls without re-rendering the move list', () => {
        const panel = <UnderboardPgnText />;
        renderWithIntl(
            <ChessContext.Provider value={{ chess: new Chess() }}>
                <EngineOwner>{panel}</EngineOwner>
            </ChessContext.Provider>,
        );
        expect(screen.getByTestId('variation')).toBeInTheDocument();
        expect(screen.queryByRole('switch')).toBeNull();
        const renders = mocks.variation.mock.calls.length;
        expect(renders).toBeGreaterThan(0);

        fireEvent.click(screen.getByTestId('row-toggle'));
        expect(screen.getByRole('switch')).toBeChecked();
        expect(mocks.variation).toHaveBeenCalledTimes(renders);

        fireEvent.click(screen.getByRole('switch'));
        expect(screen.queryByRole('switch')).toBeNull();
        expect(mocks.variation).toHaveBeenCalledTimes(renders);
    });

    it('overrides the viewer font size only when given a text size', () => {
        const panel = (textSize?: number) => (
            <ChessContext.Provider value={{ chess: new Chess() }}>
                <UnderboardPgnText textSize={textSize} />
            </ChessContext.Provider>
        );
        const inlineVar = (name: string) =>
            screen.getByTestId('variation').parentElement?.style.getPropertyValue(name);

        renderWithIntl(panel(28));
        expect(inlineVar('--pgn-text-font-scale')).toBe('2');
        expect(inlineVar('--pgn-inline-comment-font-size')).toBe('1.75rem');
        cleanup();

        renderWithIntl(panel());
        expect(inlineVar('--pgn-text-font-scale')).toBe('');
        expect(inlineVar('--pgn-inline-comment-font-size')).toBe('');
    });

    it.each([true, false])(
        'applies the export setting to the move menu (disabled: %s)',
        (disableExport) => {
            const chess = new Chess({ pgn: '1. e4 *' });
            const [move] = chess.history();
            renderWithIntl(
                <ChessContext.Provider value={{ chess, config: { disableExport } }}>
                    <MoveButton inline move={move} handleScroll={vi.fn()} />
                </ChessContext.Provider>,
            );
            fireEvent.contextMenu(screen.getByTestId('pgn-text-move-button'));
            const merge = screen.queryByRole('menuitem', { name: /merge line into game/i });
            expect(Boolean(merge)).toBe(!disableExport);
        },
    );

    it('reuses the scroll handler when the parent re-renders', () => {
        renderWithIntl(
            <ChessContext.Provider value={{ chess: new Chess() }}>
                <TickingParent />
            </ChessContext.Provider>,
        );
        const before = mocks.variation.mock.calls.length;
        fireEvent.click(screen.getByTestId('tick'));
        fireEvent.click(screen.getByTestId('tick'));
        expect(mocks.variation.mock.calls.length).toBe(before + 2);

        const handlers = new Set(mocks.variation.mock.calls.map(([handleScroll]) => handleScroll));
        expect(handlers.size).toBe(1);
        expect(typeof [...handlers][0]).toBe('function');
    });
});
