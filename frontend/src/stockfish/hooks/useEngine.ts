import { logger } from '@/logging/logger';
import { useEffect, useState } from 'react';
import { ENGINE_THREADS, EngineName } from '../engine/engine';
import { Stockfish11 } from '../engine/Stockfish11';
import { Stockfish16 } from '../engine/Stockfish16';
import { Stockfish17 } from '../engine/Stockfish17';
import { Stockfish18 } from '../engine/Stockfish18';
import { Stockfish18Lite } from '../engine/Stockfish18Lite';
import { Stockfish19 } from '../engine/Stockfish19';
import { Stockfish19Lite } from '../engine/Stockfish19Lite';
import { UciEngine } from '../engine/UciEngine';

export const useEngine = (enabled: boolean, engineName: EngineName | undefined) => {
    const [engine, setEngine] = useState<UciEngine>();

    useEffect(() => {
        if (!enabled || !engineName) return;

        // An engine takes its thread count when it is created, and does not start with 0. The
        // count can only be read in the browser, so it is set here, before the first engine.
        const threads = Math.max(ENGINE_THREADS.Min, navigator.hardwareConcurrency || 0);
        ENGINE_THREADS.Default ||= threads;
        ENGINE_THREADS.Max = threads;

        const engine = pickEngine(engineName);
        logger.debug?.('Initializing engine');
        void engine.init().then(() => {
            logger.debug?.('Engine initialized');
            setEngine(engine);
        });

        return () => {
            engine.shutdown();
            setEngine(undefined);
        };
    }, [enabled, engineName]);

    return engine;
};

const pickEngine = (engine: EngineName): UciEngine => {
    switch (engine) {
        case EngineName.Stockfish19:
            return new Stockfish19();
        case EngineName.Stockfish19Lite:
            return new Stockfish19Lite();
        case EngineName.Stockfish18:
            return new Stockfish18();
        case EngineName.Stockfish18Lite:
            return new Stockfish18Lite();
        case EngineName.Stockfish17:
            return new Stockfish17();
        case EngineName.Stockfish16:
            return new Stockfish16();
        case EngineName.Stockfish11:
            return new Stockfish11();
    }
};
