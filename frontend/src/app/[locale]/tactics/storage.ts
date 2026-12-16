import { useSyncExternalStore } from 'react';
import { AssessmentResponse } from './assessment/model';

/** v2: the 12-puzzle middlegame test. A v1 result (three areas) is left unread. */
const RESULT_KEY = 'tacticsAssessment.v2';
const GUIDE_KEY = 'tacticsAssessment.guideUnlocked';

export interface SavedAssessment {
    responses: AssessmentResponse[];
    finishedAt: string;
}

const listeners = new Set<() => void>();

function readRaw(key: string): string | null {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

function write(key: string, value: string | null) {
    try {
        if (value === null) {
            localStorage.removeItem(key);
        } else {
            localStorage.setItem(key, value);
        }
    } catch {
        // Private windows can refuse storage. The result stays on screen for this visit.
    }
    listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    window.addEventListener('storage', listener);
    return () => {
        listeners.delete(listener);
        window.removeEventListener('storage', listener);
    };
}

let cached: { raw: string | null; value: SavedAssessment | undefined } = {
    raw: null,
    value: undefined,
};

/** The saved result, parsed once per change so the snapshot stays the same object. */
function readAssessment(): SavedAssessment | undefined {
    const raw = readRaw(RESULT_KEY);
    if (raw !== cached.raw) {
        let value: SavedAssessment | undefined;
        try {
            const parsed = raw ? (JSON.parse(raw) as SavedAssessment) : undefined;
            value = Array.isArray(parsed?.responses) ? parsed : undefined;
        } catch {
            value = undefined;
        }
        cached = { raw, value };
    }
    return cached.value;
}

export function saveAssessment(saved: SavedAssessment) {
    write(RESULT_KEY, JSON.stringify(saved));
}

export function clearAssessment() {
    write(RESULT_KEY, null);
}

export function saveGuideUnlocked() {
    write(GUIDE_KEY, 'true');
}

/** The finished test in this browser. Undefined during server rendering. */
export function useSavedAssessment(): SavedAssessment | undefined {
    return useSyncExternalStore(subscribe, readAssessment, () => undefined);
}

/** Whether this browser has unlocked the guide. */
export function useGuideUnlocked(): boolean {
    return useSyncExternalStore(
        subscribe,
        () => readRaw(GUIDE_KEY) === 'true',
        () => false,
    );
}
