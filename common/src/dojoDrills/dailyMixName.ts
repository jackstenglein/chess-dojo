import { z } from 'zod';

/** The most characters a visitor's name can have, so that it fits on the leaderboard. */
export const VISITOR_NAME_LENGTH = 15;

/** Blocked wherever they are in a word. */
const ANYWHERE = [
    'fuck',
    'fvck',
    'motherfuc',
    'dipshit',
    'horseshit',
    'batshit',
    'apeshit',
    'shithead',
    'cunt',
    'bitch',
    'biatch',
    'nigger',
    'nigga',
    'niglet',
    'faggot',
    'asshole',
    'arsehole',
    'dumbass',
    'jackass',
    'fatass',
    'whore',
    'pussy',
    'dildo',
    'blowjob',
    'handjob',
    'cocksuck',
    'dickhead',
    'bullshit',
    'wanker',
    'retard',
    'jizz',
    'penis',
    'vagina',
    'hitler',
    'holocaust',
    'pedophil',
    'paedophil',
];

/** Blocked only as a word of their own, as they are part of names such as Harshit and Matsushita. */
const WORDS = [
    'shit',
    'shitty',
    'shitter',
    'shitface',
    'shite',
    'fuk',
    'fuker',
    'fuking',
    'fukin',
    'porn',
    'porno',
    'pornstar',
    'ass',
    'arse',
    'dick',
    'cock',
    'cum',
    'tit',
    'titty',
    'tittie',
    'boob',
    'slut',
    'twat',
    'prick',
    'bastard',
    'fag',
    'homo',
    'dyke',
    'tranny',
    'trannie',
    'shemale',
    'spic',
    'spick',
    'kike',
    'chink',
    'gook',
    'wetback',
    'coon',
    'paki',
    'raghead',
    'towelhead',
    'beaner',
    'negro',
    'nazi',
    'kkk',
    'rape',
    'raper',
    'rapist',
    'pedo',
    'anal',
    'anus',
    'sex',
    'semen',
    'wank',
    'fck',
    'fuc',
    'fucc',
    'fuq',
    'phuck',
    'sht',
    'btch',
    'cnt',
    'nig',
];

const LOOKALIKES: Record<string, string> = {
    '0': 'o',
    '1': 'i',
    '3': 'e',
    '4': 'a',
    '5': 's',
    '7': 't',
    '8': 'b',
    '@': 'a',
    $: 's',
    '!': 'i',
    '|': 'i',
};

/** Matches a word with any of its letters repeated, and with a star for any but the first. */
const pattern = (word: string) =>
    [...word].map((letter, i) => (i ? `[${letter}*]+` : `${letter}+`)).join('');

const BLOCKED_ANYWHERE = new RegExp(ANYWHERE.map(pattern).join('|'), 'u');
const BLOCKED_WORDS = new RegExp(`^(?:${WORDS.map(pattern).join('|')})(?:e?s)?$`, 'u');

/** Whether a name has a slur or swear word in it, also if it is disguised as in "f.u.c.k" or "sh1t". */
export function isRudeName(name: string): boolean {
    const plain = name
        .normalize('NFKD')
        .replace(/[\p{M}\p{C}]/gu, '')
        .toLowerCase()
        .replace(/scunthorpe/g, '');
    const readings = [
        // Numbers and signs as the letters they look like, but not in a plain number.
        plain.replace(/\S*\p{L}\S*/gu, (word) =>
            word.replace(/[^\p{L}\s]/gu, (c) => LOOKALIKES[c] ?? c),
        ),
        // Numbers and signs as decoration.
        plain.replace(/[^\p{L}\s*_.-]/gu, ''),
    ];
    return readings.some((reading) => {
        // Letters on their own spell a word together.
        const spelled = reading.replace(/(?<!\S)\S(?:\s+\S(?!\S))+/gu, (s) => s.replace(/\s/g, ''));
        const joined = spelled.split(/\s+/).map((w) => w.replace(/[^\p{L}*]/gu, ''));
        const parts = spelled.split(/[^\p{L}*]+/u);
        return [...joined, ...parts].some(
            (word) =>
                /\p{L}/u.test(word) && (BLOCKED_ANYWHERE.test(word) || BLOCKED_WORDS.test(word)),
        );
    });
}

/** Verifies the name that a visitor gives for the leaderboard. */
export const visitorNameSchema = z
    .string()
    .transform((name) => name.normalize('NFKC').replace(/\p{C}/gu, '').replace(/\s+/g, ' ').trim())
    .pipe(
        z
            .string()
            .max(VISITOR_NAME_LENGTH)
            // Something to call them by, not only signs.
            .regex(/[\p{L}\p{N}]/u)
            .refine((name) => !isRudeName(name)),
    );
