import { describe, expect, it } from 'vitest';
import { lossOf } from './useMoveLoss';

describe('lossOf', () => {
    it('keeps what the engine says about a bad move', () => {
        expect(lossOf(30, -120, true)).toEqual({ before: 30, after: -120 });
        expect(lossOf(-30, 120, false)).toEqual({ before: -30, after: 120 });
    });
    it('never shows a wrong move as nearly as good', () => {
        expect(lossOf(30, 40, true)).toEqual({ before: 30, after: -20 });
        expect(lossOf(30, 20, false)).toEqual({ before: 30, after: 80 });
    });
});
