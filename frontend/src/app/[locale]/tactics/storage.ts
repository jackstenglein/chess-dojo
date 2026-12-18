import { useSyncExternalStore } from 'react';
import { AssessmentResponse, TestKind, TESTS } from './assessment/model';

/**
 * Where each test's result is kept. v2 is the 12-puzzle Middlegames test, which came
 * first, so its key stays as it was. A v1 result (one test, three areas) is left unread.
 */
const RESULT_KEYS: Record<TestKind, string> = {
    openings: 'tacticsAssessment.v2.openings',
    middlegames: 'tacticsAssessment.v2',
    endgames: 'tacticsAssessment.v2.endgames',
};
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

/** Every test's saved result; a test not taken is missing. */
export type SavedAssessments = Partial<Record<TestKind, SavedAssessment>>;

function parse(raw: string | null): SavedAssessment | undefined {
    try {
        const parsed = raw ? (JSON.parse(raw) as SavedAssessment) : undefined;
        return Array.isArray(parsed?.responses) && parsed.responses.length > 0 ? parsed : undefined;
    } catch {
        return undefined;
    }
}

const NONE: SavedAssessments = {};
let cached: { raw: string; value: SavedAssessments } = { raw: '', value: NONE };

/** The saved results, parsed once per change so the snapshot stays the same object. */
function readAssessments(): SavedAssessments {
    const raws = TESTS.map((test) => readRaw(RESULT_KEYS[test]));
    const raw = JSON.stringify(raws);
    if (raw !== cached.raw) {
        const value: SavedAssessments = {};
        TESTS.forEach((test, index) => {
            const saved = parse(raws[index]);
            if (saved) {
                value[test] = saved;
            }
        });
        cached = { raw, value };
    }
    return cached.value;
}

export function saveAssessment(test: TestKind, saved: SavedAssessment) {
    write(RESULT_KEYS[test], JSON.stringify(saved));
}

export function clearAssessment(test: TestKind) {
    write(RESULT_KEYS[test], null);
}

export function saveGuideUnlocked() {
    write(GUIDE_KEY, 'true');
}

/** The tests finished in this browser. Empty during server rendering. */
export function useSavedAssessments(): SavedAssessments {
    return useSyncExternalStore(subscribe, readAssessments, () => NONE);
}

/** Whether this browser has unlocked the guide. */
export function useGuideUnlocked(): boolean {
    return useSyncExternalStore(
        subscribe,
        () => readRaw(GUIDE_KEY) === 'true',
        () => false,
    );
}
