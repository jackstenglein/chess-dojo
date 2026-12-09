// Teams: COPY.md section 4. Bands and names live in shared.ts (REVIEW_TEAMS). The namesake
// lines are general chess history, not ChessDojo facts: Kostya reads them once (open question 9).
// The portraits are public-domain pictures. Their source, licence and processing are listed in
// public/static/sensei-review/teams/PROVENANCE.md. The page prints no credit on them.

import { TeamName } from './shared';

/** Where the portrait files are served from. Each portrait has -200 and -400 AVIF and WebP files. */
export const PORTRAIT_PATH = '/static/sensei-review/teams';

interface Namesake {
    name: string;
    line: string;
    /** File stem in PORTRAIT_PATH. */
    portrait: string;
}

export const TEAMS = {
    headline: 'Six review teams, by rating',
    intro: 'Staff place you on the team for your rating. Each team has four to eight players and a private Discord channel.',
    /** Anderssen and Steinitz share a band on purpose. */
    footnote: 'Anderssen and Steinitz are two teams at the same level, 800-1300.',
    /** Set to false to drop the namesake lines from the cards. */
    showNamesakeLines: true,
    namesakes: {
        Morphy: {
            name: 'Paul Morphy',
            line: 'American prodigy, widely seen as the unofficial world champion of the late 1850s.',
            portrait: 'morphy',
        },
        Anderssen: {
            name: 'Adolf Anderssen',
            line: 'Won London 1851, the first international chess tournament.',
            portrait: 'anderssen',
        },
        Steinitz: {
            name: 'Wilhelm Steinitz',
            line: 'The first official World Champion, from 1886 to 1894.',
            portrait: 'steinitz',
        },
        Lasker: {
            name: 'Emanuel Lasker',
            line: 'World Champion from 1894 to 1921.',
            portrait: 'lasker',
        },
        Capablanca: {
            name: 'José Raúl Capablanca',
            line: 'World Champion from 1921 to 1927.',
            portrait: 'capablanca',
        },
        Alekhine: {
            name: 'Alexander Alekhine',
            line: 'World Champion from 1927 to 1935, and again from 1937 to 1946.',
            portrait: 'alekhine',
        },
    } satisfies Record<TeamName, Namesake>,
};
