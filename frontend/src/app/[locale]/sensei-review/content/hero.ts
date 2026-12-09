// Hero: COPY.md section 1. The H1 stays "A GM or IM" until Kostya confirms who leads reviews;
// the alternate is "A Grandmaster reviews your games." (change `before` only).

import { JOIN_CTA, WATCH_CTA } from './shared';

export const HERO = {
    eyebrow: 'Sensei Review',
    /** The H1 in three parts, so the orange phrase is one value. */
    h1: { before: 'A GM or IM reviews', key: 'your games', after: '.' },
    sentence:
        'Join a team of four to eight players at your rating, and on your turn a GM or IM goes through your games and how you train.',
    primary: JOIN_CTA,
    secondary: WATCH_CTA,
    proof: 'Six teams by rating. Every review call is recorded.',
    /** The three lines around the display, in the order they appear. */
    lines: [
        'Jesse explains the position',
        'He shows where it went wrong',
        'Anyone on the team can ask',
    ],
};

/** Small UI strings inside the call on the display. */
export const DISPLAY = {
    alt: 'GM Jesse Kraai going through a member’s game on a review team video call',
    recording: 'Recording',
    /** No head count: none is verified for the sample call. */
    chip: 'Review team',
    tab: 'Review call',
    sensei: 'GM Jesse Kraai',
    captionSpeaker: 'Jesse Kraai',
    /** The site's own nav items, as on the game page being shared. */
    appBar: ['Training plan', 'Games', 'Calendar', 'Tournaments', 'Live classes'],
    appBarActive: 'Games',
    clockTitle: 'Remaining clock time by move',
    clockWhite: 'White',
    clockBlack: 'Black',
    clockControl: '45 min + 30 s',
};
