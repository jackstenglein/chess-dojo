import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ENGINE_THREADS, EngineName, PositionEval } from './engine';
import { EngineWorker } from './EngineWorker';
import { UciEngine } from './UciEngine';

const FEN = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

/** A worker that answers setup commands at once, and leaves the search to the test. */
function fakeWorker() {
    const worker: EngineWorker = {
        uci(command: string) {
            if (command === 'uci') queueMicrotask(() => worker.listen('uciok'));
            if (command === 'isready') queueMicrotask(() => worker.listen('readyok'));
        },
        listen: () => undefined,
        onError: () => undefined,
    };
    return worker;
}

class TestEngine extends UciEngine {
    constructor(worker: EngineWorker) {
        super(EngineName.Stockfish11, worker, false);
    }
}

const info = (depth: number) =>
    `info depth ${depth} seldepth ${depth} multipv 1 score cp ${depth} wdl 300 400 300 nodes 1000 nps 1000 pv e7e5 g1f3`;

describe('UciEngine.evaluatePositionWithUpdate', () => {
    beforeEach(() => {
        // The client sets these from navigator.hardwareConcurrency.
        ENGINE_THREADS.Default = 2;
        ENGINE_THREADS.Max = 4;
        vi.useFakeTimers();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it('sends at most one partial eval per interval, then the final eval', async () => {
        const worker = fakeWorker();
        const engine = new TestEngine(worker);
        await engine.init();

        const partials: PositionEval[] = [];
        const promise = engine.evaluatePositionWithUpdate({
            fen: FEN,
            depth: 30,
            multiPv: 1,
            threads: 2,
            hash: 16,
            setPartialEval: (e) => partials.push(e),
        });
        // Let the stop and setup before the search finish.
        await vi.advanceTimersByTimeAsync(0);

        // The first line is sent at once.
        worker.listen(info(1));
        expect(partials).toHaveLength(1);
        expect(partials[0].lines[0].depth).toBe(1);

        // Many lines in a short time: none sent until the interval is up.
        for (let d = 2; d <= 50; d++) worker.listen(info(d));
        expect(partials).toHaveLength(1);

        // Then one, with the newest line.
        await vi.advanceTimersByTimeAsync(100);
        expect(partials).toHaveLength(2);
        expect(partials[1].lines[0].depth).toBe(50);

        worker.listen(info(51));
        worker.listen('bestmove e7e5 ponder g1f3');
        const result = await promise;

        // The final eval is always sent, and no late partial follows it.
        expect(partials.at(-1)).toEqual(result);
        expect(result.lines[0].depth).toBe(51);
        expect(result.bestMove).toBe('e7e5');
        const count = partials.length;
        await vi.advanceTimersByTimeAsync(500);
        expect(partials).toHaveLength(count);
    });
});
