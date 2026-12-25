import { describe, expect, it } from 'vitest';
import { shouldAutoAdvance, stepStory } from './storyPlayback';

describe('story playback', () => {
    it('advances until the summary, and pauses for reduced motion, pause, and holding', () => {
        expect(shouldAutoAdvance(0, 4, false, false, false)).toBe(true);
        expect(shouldAutoAdvance(2, 4, false, false, false)).toBe(true);
        expect(shouldAutoAdvance(3, 4, false, false, false)).toBe(false);
        expect(shouldAutoAdvance(0, 4, true, false, false)).toBe(false);
        expect(shouldAutoAdvance(0, 4, false, true, false)).toBe(false);
        expect(shouldAutoAdvance(0, 4, false, false, true)).toBe(false);
        expect(shouldAutoAdvance(0, 1, false, false, false)).toBe(false);
    });

    it('steps next, back, and replay inside the story', () => {
        expect(stepStory(0, 4, 'next')).toBe(1);
        expect(stepStory(3, 4, 'next')).toBe(3);
        expect(stepStory(2, 4, 'back')).toBe(1);
        expect(stepStory(0, 4, 'back')).toBe(0);
        expect(stepStory(3, 4, 'replay')).toBe(0);
    });
});
