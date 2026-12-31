import { polgarPart1 } from '@/components/profile/trainingPlan/study/overviewFixtures';
import { CourseType } from '@/database/course';
import { renderWithIntl } from '@/i18n/intl.test';
import { Chessground } from '@lichess-org/chessground';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ExercisesModule from './ExercisesModule';

vi.mock('@lichess-org/chessground', { spy: true });
vi.mock('@/hooks/useIsInMyGames', () => ({ useIsInMyGames: () => false }));
vi.mock('@/board/pgn/boardTools/underboard/share/MergeLineDialog', () => ({
    MergeLineDialog: () => null,
}));

describe('completed course exercise', () => {
    afterEach(cleanup);

    it.each([
        { settings: {}, canCopy: true },
        { settings: { allowExport: true }, canCopy: true },
        { settings: { allowExport: false }, canCopy: false },
        { settings: { offeredModes: [] }, canCopy: false },
    ])('offers completed exercise actions for $settings', async ({ settings, canCopy }) => {
        const exercise = polgarPart1.chapters?.[0]?.modules[0];
        if (!exercise) throw new Error('Missing exercise fixture');
        renderWithIntl(
            <ExercisesModule
                preview
                course={{ ...polgarPart1, type: CourseType.Opening, ...settings }}
                module={{ ...exercise, pgns: ['[Event "Exercise"]\n\n1. e4 *'] }}
            />,
        );
        const result = vi.mocked(Chessground).mock.results.at(-1);
        if (result?.type !== 'return') throw new Error('Chessground did not mount');
        act(() => result.value.state.movable.events.after?.('e2', 'e4', { premove: false }));
        fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
        expect(Boolean(screen.queryByRole('menuitem', { name: 'Copy PGN' }))).toBe(canCopy);
        fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
        fireEvent.contextMenu(await screen.findByTestId('pgn-text-move-button'));
        const merge = screen.queryByRole('menuitem', { name: /merge line into game/i });
        expect(Boolean(merge)).toBe(canCopy);
    });
});
