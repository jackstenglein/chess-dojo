// Pricing: COPY.md section 10. Workshops on the left, Sensei Review on the right and featured.
// Prices were checked against /prices and /class on 2026-12-08; the facts test checks them
// against the price matrix on every run.

import type { Kind } from '../palette';
import { JOIN_CTA, SENSEI_REVIEW, WORKSHOPS } from './shared';

/**
 * One line of what a plan includes. `kind` colours its tick where the line is about the
 * reviews, the workshops or the Core training plan; a line about none of them has no colour.
 */
export interface Inclusion {
    text: string;
    kind?: Kind;
}

const line = (text: string, kind?: Kind): Inclusion => ({ text, kind });

export const PRICING = {
    headline: 'Pick your plan',
    sentence:
        'Sensei Review includes everything in Workshops. Both include the training plan for your rating.',
    toggle: { month: 'Monthly', year: 'Yearly' },
    workshops: {
        offer: WORKSHOPS,
        name: 'Workshops',
        tagline: 'Live classes with GMs and IMs. Your games are not reviewed.',
        price: { month: '$75 a month', year: '$67 a month' },
        billing: { month: 'Billed monthly', year: 'Billed $804 once a year.' },
        /** Follows the yearly billing note, as a chip. */
        saving: 'You save $96.',
        cta: 'Join Workshops',
        inclusions: [
            line('About six live classes a week with GMs and IMs', 'workshop'),
            line('Homework positions, gone through in class', 'workshop'),
            line('The recorded class library', 'workshop'),
            line('A private Discord channel for every workshop', 'workshop'),
            line('The training plan for your rating', 'core'),
        ],
        /** Shown in place of the button to a member whose plan already includes Workshops. */
        included: 'Included in your plan.',
    },
    senseiReview: {
        offer: SENSEI_REVIEW,
        name: 'Sensei Review',
        tagline: 'A team at your rating, and a GM or IM who goes through your games on your turn.',
        price: { month: '$200 a month', year: '$180 a month' },
        billing: { month: 'Billed monthly', year: 'Billed $2,160 once a year.' },
        /** Follows the yearly billing note, as a chip. */
        saving: 'You save $240.',
        cta: JOIN_CTA,
        inclusions: [
            line('Everything in Workshops, live classes and library included', 'workshop'),
            line(
                'A review team of four to eight players, with a private Discord channel',
                'sensei',
            ),
            line('A weekly peer review with your team', 'peer'),
            line('A sensei review of your games and Dojo profile on your turn', 'sensei'),
            line('Sparring with your teammates'),
            line('Every team’s review calls, recorded', 'sensei'),
        ],
        /** Shown in place of the button to a Sensei Review member. */
        current: 'This is your plan.',
    },
    cancel: 'Cancel anytime from your profile. Access stays until the end of the period you paid for.',
    smallPrint: 'Prices in USD. Tax may be added at checkout. Plans renew until you cancel.',
};
