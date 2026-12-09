// Comparison with private coaching: COPY.md section 5. Sensei Review wins every row except
// the last, and the table says so in text. No hourly rate shows unless Kostya approves it.

export type ComparisonSide = 'privateCoaching' | 'senseiReview';

export interface ComparisonRow {
    label: string;
    privateCoaching: string;
    senseiReview: string;
    winner: ComparisonSide;
}

export const COMPARISON = {
    headline: 'Sensei Review or private coaching',
    intro: 'Private coaching is one coach for a paid hour. Sensei Review is a team at your rating, two review calls a week and every team’s recordings. The table compares them, including the one row private coaching wins.',
    columns: {
        privateCoaching: 'Private coaching',
        senseiReview: 'Sensei Review',
    } satisfies Record<ComparisonSide, string>,
    /** For screen readers. */
    caption: 'Private coaching and Sensei Review compared on six rows',
    /** Read out after the winning answer of each row, so the check is never the only sign. */
    winnerNote: 'Wins this row',
    rows: [
        {
            label: 'How you pay',
            privateCoaching: 'By the hour',
            senseiReview: 'One monthly price, with live classes included',
            winner: 'senseiReview',
        },
        {
            label: 'Players at your level',
            privateCoaching: 'Just you and the coach',
            senseiReview: 'A team of four to eight players at your rating, and sparring with them',
            winner: 'senseiReview',
        },
        {
            label: 'What gets reviewed',
            privateCoaching: 'The games you bring to the lesson',
            senseiReview:
                'Your games and your Dojo profile: training hours, tasks done and skipped',
            winner: 'senseiReview',
        },
        {
            label: 'Learning from other reviews',
            privateCoaching: 'Your own lessons',
            senseiReview: 'Every team’s review calls, recorded, at every rating',
            winner: 'senseiReview',
        },
        {
            label: 'Training between reviews',
            privateCoaching: 'Depends on the coach',
            senseiReview: 'A training plan for your rating and about six live classes a week',
            winner: 'senseiReview',
        },
        {
            label: 'The hour is all yours',
            privateCoaching: 'Yes. Every minute is about your chess.',
            senseiReview: 'Shared with your team. Your turn comes up in the review queue.',
            winner: 'privateCoaching',
        },
    ] satisfies ComparisonRow[],
    /**
     * Optional price anchor, already live on /class. Off until Kostya approves it (open
     * question 5): the two outside sources disagree with each other.
     */
    showRateFootnote: false,
    rateFootnote: 'A private hour with a US GM costs about $150-200.',
};
