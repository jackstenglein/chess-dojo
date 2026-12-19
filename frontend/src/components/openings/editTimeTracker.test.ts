import { describe, expect, it } from 'vitest';
import { EditTimeTracker } from './editTimeTracker';

const SEC = 1000;
const MIN = 60 * SEC;
const CUTOFF = 3 * MIN;

describe('EditTimeTracker', () => {
    it('credits the gaps between inputs', () => {
        const t = new EditTimeTracker(0, CUTOFF);
        for (let s = 10; s <= 120; s += 10) {
            t.activity(s * SEC);
        }
        expect(t.pendingMinutes).toBe(2);
    });

    it('drops gaps longer than the idle cutoff', () => {
        const t = new EditTimeTracker(0, CUTOFF);
        t.activity(30 * SEC);
        t.activity(30 * SEC + CUTOFF + SEC);
        expect(t.pendingMinutes).toBe(0);
        t.activity(30 * SEC + CUTOFF + SEC + 90 * SEC);
        // 30s before the idle period plus 90s after it; the idle gap itself is dropped.
        expect(t.pendingMinutes).toBe(2);
    });

    it('credits a gap exactly at the cutoff', () => {
        const t = new EditTimeTracker(0, CUTOFF);
        t.activity(CUTOFF);
        expect(t.pendingMinutes).toBe(3);
    });

    it('does not credit the time after the last input', () => {
        const t = new EditTimeTracker(0, CUTOFF);
        t.activity(30 * SEC);
        expect(t.pendingMinutes).toBe(0);
    });

    it('credits nothing for a single input long after mounting', () => {
        const t = new EditTimeTracker(0, CUTOFF);
        t.activity(60 * MIN);
        expect(t.pendingMinutes).toBe(0);
    });

    it('does not credit time while paused', () => {
        const t = new EditTimeTracker(0, CUTOFF);
        t.activity(60 * SEC);
        t.pause();
        t.activity(60 * SEC + 2 * MIN);
        expect(t.pendingMinutes).toBe(1);
        t.activity(60 * SEC + 2 * MIN + 30 * SEC);
        expect(t.pendingMinutes).toBe(1);
        t.activity(60 * SEC + 2 * MIN + 90 * SEC);
        expect(t.pendingMinutes).toBe(2);
    });

    it('keeps leftover seconds when taking minutes', () => {
        const t = new EditTimeTracker(0, CUTOFF);
        t.activity(90 * SEC);
        expect(t.takeMinutes()).toBe(1);
        expect(t.pendingMinutes).toBe(0);
        t.activity(90 * SEC + 40 * SEC);
        expect(t.takeMinutes()).toBe(1);
    });

    it('gives minutes back after a failed save', () => {
        const t = new EditTimeTracker(0, CUTOFF);
        t.activity(2 * MIN);
        const minutes = t.takeMinutes();
        t.giveBack(minutes);
        expect(t.pendingMinutes).toBe(2);
    });
});
