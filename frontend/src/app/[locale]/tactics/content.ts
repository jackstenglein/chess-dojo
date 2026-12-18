import { TACTICS_COUPON } from '@jackstenglein/chess-dojo-common/src/lead/tactics';
import { Area, PUZZLES_PER_AREA, TOTAL_PUZZLES } from './assessment/model';

export const TACTICS_PAGE_PATH = '/tactics';

export const COUPON = {
    code: TACTICS_COUPON.code,
    percentOff: TACTICS_COUPON.percentOff,
    terms: 'One-time discount on any ChessDojo membership.',
};

export const CHECKOUT_HINT = 'On the Stripe checkout page it goes under “Add promotion code”.';

export const AREA_LABELS: Record<Area, string> = {
    opening: 'Opening tactics',
    middlegame: 'Middlegame',
    endgame: 'Endgame',
};

export const AREA_DESCRIPTIONS: Record<Area, string> = {
    opening: 'Shots from real games before move 15: traps, early forks, punishing a loose piece.',
    middlegame: 'The heart of the game: forks, pins, sacrifices and attacks on the king.',
    endgame: 'Few pieces left: promotion races, mating nets and endgame tricks.',
};

export const HERO = {
    eyebrow: 'Dojo Tactics Forger',
    headline: 'What is your real tactics rating?',
    sub: `${TOTAL_PUZZLES} puzzles, about ten minutes. Get a provisional rating for opening tactics, the middlegame and the endgame, and see where you stand among Dojoers.`,
    reward: `Finish the test and get ${COUPON.percentOff}% off a ChessDojo membership, plus the Dojo’s Guide to Tactics.`,
    microcopy: 'No account needed. Works on your phone.',
    start: 'Start the test',
};

export const HOW_IT_WORKS = {
    heading: 'How the test works',
    description: `${PUZZLES_PER_AREA} puzzles in each of three areas, taken in turn. The test adapts as you go: solve one, especially quickly, and the next is harder; miss one and it eases off. Speed counts, but a miss costs more than a slow solve, so don’t guess.`,
    source: 'Every puzzle comes from the Tactics Forger, built from real games in the Lichess puzzle database, and is rated on the same scale as your Forger ratings.',
};

export function provisionalLabel(sd: number): string {
    return `± ${Math.round(sd / 10) * 10}`;
}
