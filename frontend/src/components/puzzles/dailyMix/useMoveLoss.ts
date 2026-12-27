import { ENGINE_THREADS, EngineName, LineEval } from '@/stockfish/engine/engine';
import { useEngine } from '@/stockfish/hooks/useEngine';
import { Chess } from '@jackstenglein/chess';
import { useCallback, useEffect } from 'react';
import { afterMoves } from './MixBoard';

/** How deep both positions are searched. It takes the small engine well under a second. */
const DEPTH = 14;

/** An evaluation is cut to this many centipawns, and a mate counts as it. */
const MOST = 1000;

/**
 * The best move of every puzzle is known to be at least this much better, from a deeper search than
 * this one. So no wrong move is shown to lose less.
 */
const LEAST_LOSS = 50;

/** The evaluation before and after a wrong move, in centipawns for White. */
export interface MoveLoss {
    before: number;
    after: number;
}

const centipawns = ({ cp, mate }: Pick<LineEval, 'cp' | 'mate'>) =>
    mate ? Math.sign(mate) * MOST : Math.max(-MOST, Math.min(MOST, cp ?? 0));

/** Returns a function that asks Stockfish what a wrong move gives away, or null if it can't tell. */
export function useMoveLoss(): (fen: string, move: string) => Promise<MoveLoss | null> {
    useEffect(() => {
        // The engine does not start without these. They can only be read in the browser.
        ENGINE_THREADS.Default ||= navigator.hardwareConcurrency;
        ENGINE_THREADS.Max = navigator.hardwareConcurrency;
    }, []);
    // Started with the set, so that it is ready for the first wrong move.
    const engine = useEngine(true, EngineName.Stockfish19Lite);

    return useCallback(
        async (fen, move) => {
            if (!engine) return null;
            const evaluate = async (position: string) => {
                if (new Chess({ fen: position }).isDraw()) return 0;
                const { lines } = await engine.evaluatePositionWithUpdate({
                    fen: position,
                    depth: DEPTH,
                    multiPv: 1,
                    threads: ENGINE_THREADS.Min,
                });
                return centipawns(lines[0]);
            };
            try {
                return lossOf(
                    await evaluate(fen),
                    await evaluate(afterMoves(fen, [move])),
                    fen.split(' ')[1] === 'w',
                );
            } catch {
                return null;
            }
        },
        [engine],
    );
}

/** Makes sure that the evaluation goes down for the side that moved. */
export function lossOf(before: number, after: number, white: boolean): MoveLoss {
    return white
        ? { before, after: Math.min(after, before - LEAST_LOSS) }
        : { before, after: Math.max(after, before + LEAST_LOSS) };
}
