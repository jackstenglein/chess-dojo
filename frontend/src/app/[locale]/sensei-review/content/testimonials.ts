// Testimonials: COPY.md section 9. Quotes are verbatim from FACTS.md (the Discord thread
// "Live class testimonials"); the only change is one spelling fix ("camaraderie").
//
// KOSTYA MUST APPROVE EVERY QUOTE BEFORE PRODUCTION (open question 6). The flags are set so
// the section shows on beta; set `approved: false` to pull a quote.

export interface Testimonial {
    /** Display name as shown in the Discord thread. */
    name: string;
    /** Who the member is and when they posted. */
    context: string;
    quote: string;
    approved: boolean;
}

/** With fewer approved testimonials than this, the section is not shown at all. */
export const MIN_TESTIMONIALS = 2;

export const TESTIMONIALS = {
    headline: 'What members say',
    kicker: 'From the ChessDojo Discord',
    items: [
        {
            name: 'Aaron Wilson (chesspadawan)',
            context: 'Member on the $200 plan, Jan 31, 2026',
            quote: 'The peer review combined with live review of the games by a sensei has shown me new ways to approach positions as well as new ideas. Having a group of fellow chess enthusiasts to collaborate on weekly for homework, puzzles, sparring, or training is very valuable.',
            approved: true,
        },
        {
            name: 'jerrylmacdonald',
            context: 'Dojo member, Feb 4, 2026',
            quote: 'The small group approach is a great balance. It allows everyone to get enough coach attention while creating camaraderie and accountability among your peers.',
            approved: true,
        },
    ] satisfies Testimonial[],
};

export const approvedTestimonials = () => TESTIMONIALS.items.filter((item) => item.approved);

/** The page reads this to lay out its grounds, so a hidden section never leaves two alike. */
export const showTestimonials = () => approvedTestimonials().length >= MIN_TESTIMONIALS;
