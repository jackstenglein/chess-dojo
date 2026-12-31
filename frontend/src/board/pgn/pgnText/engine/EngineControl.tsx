import { createContext } from 'react';

/**
 * With a provider, EngineSection renders only while the engine is on.
 * Without one, EngineSection manages its own switch.
 */
export interface EngineControl {
    enabled: boolean;
    setEnabled: (enabled: boolean) => void;
}

export const EngineControlContext = createContext<EngineControl | undefined>(undefined);
