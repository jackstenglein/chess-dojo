import { describe, expect, it } from 'vitest';
import { postmortemShareUrl, wrappedShareUrl } from './shareUrl';

describe('postmortemShareUrl', () => {
    it('builds the page link with the postmortem card campaign', () => {
        expect(postmortemShareUrl('https://www.chessdojo.club/', 'ada', '2025')).toBe(
            'https://www.chessdojo.club/profile/ada/postmortem/2025?utm_source=share&utm_medium=postmortem_card',
        );
    });

    it('encodes the username', () => {
        expect(postmortemShareUrl('https://www.chessdojo.club', 'a b', '2025')).toBe(
            'https://www.chessdojo.club/profile/a%20b/postmortem/2025?utm_source=share&utm_medium=postmortem_card',
        );
    });
});

describe('wrappedShareUrl', () => {
    it('points at the story', () => {
        expect(wrappedShareUrl('https://www.chessdojo.club/', 'ada', '2026')).toBe(
            'https://www.chessdojo.club/profile/ada/wrapped/2026?utm_source=share&utm_medium=wrapped',
        );
    });
});
