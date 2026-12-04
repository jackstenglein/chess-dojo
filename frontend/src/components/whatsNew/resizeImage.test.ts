import { describe, expect, it } from 'vitest';
import { fitWithin } from './resizeImage';

describe('fitWithin', () => {
    it('shrinks the longest side to the max and keeps the aspect ratio', () => {
        expect(fitWithin(1024, 512)).toEqual({ width: 256, height: 128 });
        expect(fitWithin(300, 1200)).toEqual({ width: 64, height: 256 });
    });

    it('never enlarges small images', () => {
        expect(fitWithin(100, 80)).toEqual({ width: 100, height: 80 });
    });
});
