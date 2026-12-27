import { describe, expect, it } from 'vitest';
import { postmortemPageMetadata } from './postmortemMetadata';

describe('postmortemPageMetadata', () => {
    it('uses the year and no member name', () => {
        expect(postmortemPageMetadata('2025')).toEqual({
            title: 'ChessDojo Postmortem 2025',
            description:
                "A ChessDojo member's postmortem for 2025: ratings, graduations, and the training they logged.",
        });
    });
});
