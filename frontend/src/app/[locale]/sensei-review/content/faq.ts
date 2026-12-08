// FAQ: COPY.md section 11, in its order. The ninth question uses the legacy plan name on
// purpose and stays off until Kostya approves it (open question 8).

export interface FaqItem {
    question: string;
    answer: string;
}

export const FAQ = {
    headline: 'Questions before you join',
    items: [
        {
            question: 'Can I cancel?',
            answer: 'Yes. Cancel anytime from your profile, and you keep Sensei Review until the end of the period you paid for.',
        },
        {
            question: 'How is my team chosen?',
            answer: 'Staff place you on the review team for your rating. You do not pick a team at checkout.',
        },
        {
            question: 'When does my team meet?',
            answer: 'Each team has two calls a week at set times: a peer review, then a sensei review a few days later. The calendar above shows both in your time zone.',
        },
        {
            question: 'What if I miss a call?',
            answer: 'Every review call is recorded. Watch it later, along with the calls of every other team.',
        },
        {
            question: 'When is my turn?',
            answer: 'That depends on your place in the review queue, so we cannot promise a week. Each week the first member who is not paused is up, then moves to the back. You can pause your spot, and in the other weeks you watch the review of a player at your level.',
        },
        {
            question: 'What does the sensei look at?',
            answer: 'Your games and your Dojo profile: training hours, tasks done and skipped, and the long games you played. The review covers how you train as well as how you played.',
        },
        {
            question: 'Do I need to be a strong player?',
            answer: 'No. The teams run from 0-800 to 2000+, and each one is made up of players near your rating.',
        },
        {
            question: 'How does it compare with private coaching?',
            answer: 'In private coaching the hour is all yours. In Sensei Review it is shared with your team, and you get a team at your rating, sparring partners, two review calls a week and the recordings of every team.',
        },
    ] satisfies FaqItem[],
    showLegacyNameItem: false,
    legacyNameItem: {
        question: 'Why does checkout say Game & Profile Review?',
        answer: 'That is the old name of this plan. Sensei Review is the same plan, renamed.',
    } satisfies FaqItem,
};
