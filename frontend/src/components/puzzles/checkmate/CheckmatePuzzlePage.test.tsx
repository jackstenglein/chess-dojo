import { renderWithIntl } from '@/i18n/intl.test';
import { Puzzle } from '@jackstenglein/chess-dojo-common/src/puzzles/api';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import type { ReactNode, Ref } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CheckmatePuzzlePage } from './CheckmatePuzzlePage';

const mocks = vi.hoisted(() => ({
    api: {
        nextPuzzle: vi.fn(),
        updateUserProgress: vi.fn(),
        updateUserTimeline: vi.fn(),
    },
    user: {
        username: 'owner',
        dojoCohort: '1400-1500',
        ratingSystem: 'CHESSCOM',
        ratings: {},
        puzzles: {},
    },
    solitaire: { complete: false },
    onComplete: undefined as (() => void) | undefined,
}));

vi.mock('@/api/Api', () => ({ useApi: () => mocks.api }));
vi.mock('@/auth/Auth', () => ({
    AuthStatus: { Loading: 'Loading' },
    useAuth: () => ({ user: mocks.user, status: 'Authenticated', updateUser: vi.fn() }),
}));
vi.mock('@/hooks/useRouter', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/board/pgn/PgnBoard', async () => {
    const { useEffect, useImperativeHandle } = await import('react');

    function FakePgnBoard({
        ref,
        pgn,
        onInitialize,
        slots,
    }: {
        ref: Ref<unknown>;
        pgn: string;
        onInitialize: (board: unknown) => void;
        slots: { afterPgnText: ReactNode };
    }) {
        useImperativeHandle(ref, () => ({
            solitaire: {
                start: (_: unknown, options: { onComplete: () => void }) => {
                    mocks.onComplete = options.onComplete;
                },
            },
            getPgn: () => pgn,
        }));
        // Like the real board, initialize once per mount, and show only a spinner without a PGN.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        useEffect(() => {
            if (pgn) {
                onInitialize({});
            }
        }, []);
        if (!pgn) {
            return <div data-testid='board-loading' />;
        }
        return (
            <div data-testid='board' data-pgn={pgn}>
                {slots.afterPgnText}
            </div>
        );
    }

    return {
        default: FakePgnBoard,
        useChess: () => ({ solitaire: mocks.solitaire, keydownMap: { current: {} } }),
    };
});

function puzzle(id: string, fen: string, moves: string[]): Puzzle {
    return {
        id,
        fen,
        moves,
        rating: 1000,
        ratingDeviation: 100,
        volatility: 0.06,
        themes: ['mateIn1'],
        plays: 0,
        successfulPlays: 0,
    } as Puzzle;
}

const first = puzzle('first', '8/7k/5KQ1/8/8/8/8/8 b - - 0 1', ['h7h8', 'g6g7']);
const second = puzzle('second', '4k3/8/8/8/8/8/8/R3K3 b - - 0 1', ['e8d8', 'a1a8']);

function response(p: Puzzle) {
    return { data: { puzzle: p, user: mocks.user } };
}

function boardPgn() {
    return screen.getByTestId('board').getAttribute('data-pgn') ?? '';
}

async function solveFirstPuzzle() {
    renderWithIntl(<CheckmatePuzzlePage />);
    await waitFor(() => expect(boardPgn()).toContain('8/7k/5KQ1'));
    mocks.solitaire.complete = true;
    act(() => mocks.onComplete?.());
}

describe('CheckmatePuzzlePage', () => {
    beforeEach(() => {
        vi.resetAllMocks();
        localStorage.clear();
        mocks.solitaire.complete = false;
        mocks.onComplete = undefined;
        mocks.api.updateUserProgress.mockResolvedValue({
            data: { timelineEntry: undefined, user: { progress: {} } },
        });
    });

    afterEach(() => {
        cleanup();
    });

    it('shows a failed next puzzle request and fetches again without the previous puzzle', async () => {
        mocks.api.nextPuzzle
            .mockResolvedValueOnce(response(first))
            .mockRejectedValueOnce(new Error('Network Error'))
            .mockResolvedValueOnce(response(second));

        await solveFirstPuzzle();
        expect(await screen.findByText('Network Error')).toBeInTheDocument();
        expect(mocks.api.nextPuzzle.mock.calls[1][0]).toMatchObject({
            previousPuzzle: { id: 'first', result: 'win' },
        });

        fireEvent.click(screen.getByText('Next Puzzle'));

        await waitFor(() => expect(boardPgn()).toContain('4k3/8/8'));
        expect(mocks.api.nextPuzzle).toHaveBeenCalledTimes(3);
        expect(mocks.api.nextPuzzle.mock.calls[2][0]).not.toHaveProperty('previousPuzzle');
    });

    it('offers Next Puzzle when the request fails after Next was clicked', async () => {
        let failRequest: (err: Error) => void = () => undefined;
        mocks.api.nextPuzzle
            .mockResolvedValueOnce(response(first))
            .mockReturnValueOnce(
                new Promise((_, reject) => {
                    failRequest = reject;
                }),
            )
            .mockResolvedValueOnce(response(second));

        await solveFirstPuzzle();
        fireEvent.click(screen.getByText('Next Puzzle'));
        expect(screen.queryByText('Next Puzzle')).not.toBeInTheDocument();

        act(() => failRequest(new Error('Network Error')));
        expect(await screen.findByText('Network Error')).toBeInTheDocument();

        fireEvent.click(screen.getByText('Next Puzzle'));

        await waitFor(() => expect(boardPgn()).toContain('4k3/8/8'));
        expect(mocks.api.nextPuzzle).toHaveBeenCalledTimes(3);
        expect(mocks.api.nextPuzzle.mock.calls[2][0]).not.toHaveProperty('previousPuzzle');
    });

    it('shows the fetched puzzle on Next without another request', async () => {
        mocks.api.nextPuzzle
            .mockResolvedValueOnce(response(first))
            .mockResolvedValueOnce(response(second));

        await solveFirstPuzzle();
        await waitFor(() => expect(mocks.api.updateUserProgress).toHaveBeenCalled());

        fireEvent.click(screen.getByText('Next Puzzle'));

        await waitFor(() => expect(boardPgn()).toContain('4k3/8/8'));
        expect(mocks.api.nextPuzzle).toHaveBeenCalledTimes(2);
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
});
