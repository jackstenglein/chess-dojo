import { AxiosError, AxiosHeaders, type AxiosResponse } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const getPosition = vi.fn();

vi.mock('@/api/Api', () => ({
    useApi: () => ({ getPosition }),
}));

vi.mock('@/database/openings', async () => {
    const actual =
        await vi.importActual<typeof import('@/database/openings')>('@/database/openings');
    return {
        ...actual,
        lichessBracketsForCohort: () => [1600],
    };
});

import { renderHook } from '@testing-library/react';
import {
    COVERAGE_EXPLORER_CONCURRENCY,
    ExplorerUnavailableError,
    useCoverageExplorerFetch,
} from './useCoverageExplorerFetch';

const FEN = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 0 1';

function lichessResponse(moves: { san: string; white: number; black: number; draws: number }[]) {
    return {
        data: {
            normalizedFen: FEN,
            dojo: null,
            masters: null,
            lichess: { white: 1, black: 1, draws: 1, moves },
            tablebase: null,
            follower: null,
        },
    } as AxiosResponse;
}

describe('useCoverageExplorerFetch', () => {
    beforeEach(() => {
        getPosition.mockReset();
    });

    it('maps Lichess moves and caches by fen+ratings', async () => {
        getPosition.mockResolvedValue(
            lichessResponse([
                { san: 'Nc6', white: 10, black: 5, draws: 5 },
                { san: 'Nf6', white: 4, black: 3, draws: 3 },
            ]),
        );

        const { result } = renderHook(() => useCoverageExplorerFetch('1500-1600'));
        const first = await result.current(FEN);
        const second = await result.current(FEN);

        expect(first.map((m) => m.san)).toEqual(['Nc6', 'Nf6']);
        expect(second).toEqual(first);
        expect(getPosition).toHaveBeenCalledTimes(1);
        expect(getPosition).toHaveBeenCalledWith(FEN, { ratings: [1600] });
    });

    it('backs off and retries once on 429', async () => {
        const rateLimited = new AxiosError('rate limit', '429', undefined, undefined, {
            status: 429,
            statusText: 'Too Many Requests',
            headers: new AxiosHeaders({ 'retry-after': '0' }),
            data: {},
            config: { headers: new AxiosHeaders() },
        });
        getPosition
            .mockRejectedValueOnce(rateLimited)
            .mockResolvedValueOnce(
                lichessResponse([{ san: 'Nc6', white: 10, black: 5, draws: 5 }]),
            );

        const { result } = renderHook(() => useCoverageExplorerFetch('1500-1600'));
        const moves = await result.current(FEN);

        expect(moves.map((m) => m.san)).toEqual(['Nc6']);
        expect(getPosition).toHaveBeenCalledTimes(2);
    });

    it('limits concurrent explorer requests and reuses the per-FEN cache', async () => {
        let inFlight = 0;
        let maxInFlight = 0;
        getPosition.mockImplementation(async () => {
            inFlight += 1;
            maxInFlight = Math.max(maxInFlight, inFlight);
            await new Promise((resolve) => setTimeout(resolve, 20));
            inFlight -= 1;
            return lichessResponse([{ san: 'Nc6', white: 10, black: 5, draws: 5 }]);
        });

        const fens = [
            'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
            'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
            'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
            'rnbqkbnr/pppp1ppp/8/4p3/3P4/8/PPP1PPPP/RNBQKBNR b KQkq - 0 2',
            'rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 2',
            'rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq - 0 2',
        ];

        const { result } = renderHook(() => useCoverageExplorerFetch('1500-1600'));
        await Promise.all(fens.map((fen) => result.current(fen)));
        expect(maxInFlight).toBeGreaterThan(1);
        expect(maxInFlight).toBeLessThanOrEqual(COVERAGE_EXPLORER_CONCURRENCY);
        expect(getPosition).toHaveBeenCalledTimes(fens.length);

        await Promise.all(fens.map((fen) => result.current(fen)));
        expect(getPosition).toHaveBeenCalledTimes(fens.length);
    });

    describe('when Lichess is unavailable (lichess: null)', () => {
        const unavailable = () =>
            ({ data: { normalizedFen: FEN, lichess: null } }) as unknown as AxiosResponse;

        beforeEach(() => vi.useFakeTimers());
        afterEach(() => vi.useRealTimers());

        it('retries instead of caching an empty position', async () => {
            getPosition
                .mockResolvedValueOnce(unavailable())
                .mockResolvedValueOnce(
                    lichessResponse([{ san: 'Nxf6+', white: 70, black: 20, draws: 10 }]),
                );

            const { result } = renderHook(() => useCoverageExplorerFetch('1500-1600'));
            const pending = result.current(FEN);
            await vi.advanceTimersByTimeAsync(1000);

            expect((await pending).map((m) => m.san)).toEqual(['Nxf6+']);
            expect(getPosition).toHaveBeenCalledTimes(2);
        });

        it('fails, and does not cache, when it stays unavailable', async () => {
            getPosition.mockResolvedValue(unavailable());

            const { result } = renderHook(() => useCoverageExplorerFetch('1500-1600'));
            const pending = result.current(FEN);
            const outcome = expect(pending).rejects.toBeInstanceOf(ExplorerUnavailableError);
            await vi.advanceTimersByTimeAsync(5000);
            await outcome;
            expect(getPosition).toHaveBeenCalledTimes(3);

            getPosition.mockResolvedValue(
                lichessResponse([{ san: 'Nxf6+', white: 70, black: 20, draws: 10 }]),
            );
            expect((await result.current(FEN)).map((m) => m.san)).toEqual(['Nxf6+']);
        });
    });
});
