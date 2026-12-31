import type { BoardApi } from '@/board/Board';
import { DefaultUnderboardTab } from '@/board/pgn/boardTools/underboard/underboardTabs';
import PgnBoard from '@/board/pgn/PgnBoard';
import { polgarPart1 } from '@/components/profile/trainingPlan/study/overviewFixtures';
import { CourseModuleType } from '@/database/course';
import { Chess } from '@jackstenglein/chess';
import { act, render } from '@testing-library/react';
import { assert, expect, it, vi } from 'vitest';
import PgnViewerModule from './PgnViewerModule';

vi.mock('@/board/pgn/PgnBoard', () => ({ default: vi.fn(() => null) }));

const position = '[SetUp "1"]\n[FEN "8/6p1/7k/8/1K6/8/1P6/8 w - - 0 1"]\n\n';

function viewer(pgn: string) {
    return (
        <PgnViewerModule
            course={{ ...polgarPart1, allowExport: false }}
            module={{
                id: 'test',
                type: CourseModuleType.PgnViewer,
                name: '',
                description: '',
                postscript: '',
                coach: '',
                boardOrientation: 'white',
                pgns: [pgn],
            }}
        />
    );
}

function boardProps() {
    const props = vi.mocked(PgnBoard).mock.lastCall?.[0];
    assert(props, 'Expected the course board to render');
    return props;
}

function initializeBoard() {
    const { pgn, onInitialize } = boardProps();
    const chess = new Chess({ pgn });
    chess.seek(null);
    act(() => onInitialize?.({} as BoardApi, chess));
}

it('opens the database for a PGN explanation but hides it on the study position', () => {
    const { rerender } = render(viewer(position + '1. Kc5 *'));
    initializeBoard();
    expect(boardProps().underboardTabs).toContain(DefaultUnderboardTab.Explorer);
    expect(boardProps().initialUnderboardTab).toBe(DefaultUnderboardTab.Explorer);
    expect(boardProps().disableExport).toBe(true);

    rerender(viewer(position + '*'));
    expect(boardProps().underboardTabs).not.toContain(DefaultUnderboardTab.Explorer);
    initializeBoard();
    expect(boardProps().underboardTabs).not.toContain(DefaultUnderboardTab.Explorer);
    expect(boardProps().initialUnderboardTab).toBe(DefaultUnderboardTab.Settings);
    expect(boardProps().disableExport).toBe(true);
});
