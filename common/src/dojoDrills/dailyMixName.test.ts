import { describe, expect, it } from 'vitest';
import { isRudeName, visitorNameSchema } from './dailyMixName';

describe('isRudeName', () => {
    it.each([
        'fuck',
        'FuckYou',
        'shit',
        'Mr Shit',
        'cunt',
        'ass',
        'Big Ass',
        'big_ass',
        'asses',
        'dicks',
        'bitch',
        'nigger',
        'faggot',
        'Hitler',
        'f.u.c.k',
        'f u c k',
        'fu-ck',
        'fuuuuck',
        'f*ck',
        'sh1t',
        'a$$',
        '@ss',
        'a55hole',
        'fuck123',
        'ass 1',
        'ass99',
        'fück',
        'ｆｕｃｋ',
        'fu\u200bck',
    ])('blocks %s', (name) => expect(isRudeName(name)).toBe(true));

    it.each([
        'Magnus',
        'Cassandra',
        'Harshit',
        'Rishit',
        'Ishita',
        'Matsushita',
        'Dikshit',
        'Fukuda',
        'Siriporn',
        'Wang',
        'Dickson',
        'Hancock',
        'Cockburn',
        'Titus',
        'Nigel',
        'Niger',
        'Nygaard',
        'Van Dyken',
        'Scunthorpe',
        'Bas Hitchens',
        'Essex',
        'Bob 455',
        'Chess4Life',
        'J. R. Smith',
        'D. K.',
        'Müller',
        'Дмитрий',
        '小林',
        "O'Brien",
        'therapist',
        'Grandmaster B',
        'pawn_pusher64',
    ])('allows %s', (name) => expect(isRudeName(name)).toBe(false));
});

describe('visitorNameSchema', () => {
    it('tidies names up', () => {
        expect(visitorNameSchema.parse('  Bobby \n\u202e  F. ')).toBe('Bobby F.');
    });

    it.each(['', '   ', '!!!', 'x'.repeat(16), 'shit'])('does not take "%s"', (name) => {
        expect(visitorNameSchema.safeParse(name).success).toBe(false);
    });
});
