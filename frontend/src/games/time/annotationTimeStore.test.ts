import { beforeEach, describe, expect, it } from 'vitest';
import {
    addAnnotationTime,
    claimUnsavedTime,
    listAnnotationTimes,
    returnAnnotationMinutes,
    setUnsavedTime,
    takeAnnotationMinutes,
    takeCarriedTime,
} from './annotationTimeStore';

const now = new Date(2026, 11, 29, 12).getTime();
const DAY = 24 * 60 * 60_000;
const time = { username: 'me', gameId: 'g', notes: '' };

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    setUnsavedTime(undefined);
});

describe('annotation time', () => {
    it('adds up short visits and keeps leftover seconds', () => {
        addAnnotationTime({ ...time, ms: 40_000 }, now);
        expect(listAnnotationTimes('me', 1, now)).toEqual([]);
        addAnnotationTime({ ...time, ms: 50_000 }, now);
        const [[key, pending]] = listAnnotationTimes('me', 1, now);
        expect(pending.ms).toBe(90_000);
        expect(takeAnnotationMinutes(key)).toBe(1);
        expect(takeAnnotationMinutes(key)).toBe(0);
        returnAnnotationMinutes(key, pending, 1);
        expect(listAnnotationTimes('me', 1, now)[0][1].ms).toBe(90_000);
    });

    it('keeps users and days apart, and drops seconds from earlier days', () => {
        addAnnotationTime({ ...time, ms: 30_000 }, now - DAY);
        addAnnotationTime({ ...time, ms: 60_000 }, now);
        addAnnotationTime({ ...time, username: 'you', ms: 60_000 }, now);
        expect(listAnnotationTimes('me', 0, now)).toHaveLength(1);
        expect(listAnnotationTimes('you', 0, now)).toHaveLength(1);
        expect(localStorage.getItem('annotationTime')).not.toContain('2026-12-28');
    });
});

describe('time from before a game was saved', () => {
    it('counts right away if the game was annotated and saved to My Games', () => {
        setUnsavedTime({ ms: 120_000, edited: true });
        claimUnsavedTime(time, true);
        expect(listAnnotationTimes('me', 2)).toHaveLength(1);
        expect(takeCarriedTime('g')).toEqual({ ms: 0, edited: true });
    });

    it.each([
        [true, false],
        [false, true],
    ])('waits for the game page otherwise', (inMyGames, edited) => {
        setUnsavedTime({ ms: 120_000, edited });
        claimUnsavedTime(time, inMyGames);
        expect(listAnnotationTimes('me', 0)).toEqual([]);
        expect(takeCarriedTime('g')).toEqual({ ms: 120_000, edited });
        expect(takeCarriedTime('g').ms).toBe(0);
    });
});
