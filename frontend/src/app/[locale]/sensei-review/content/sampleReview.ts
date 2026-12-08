// Sample review and its email gate: COPY.md section 7. Video, length and chapter times come
// from FACTS.md. The member in the review is never named or shown on the page: no username,
// rating, notes, face, opponent or event.

export const SAMPLE_REVIEW = {
    headline: 'Watch a full sensei review',
    sentence:
        'GM Jesse Kraai goes through one member’s game in a real sensei review, from the opening to the clock graph.',
    youtubeId: 'p98XXb2d8i4',
    /** The iframe title: names the review, never the member. */
    videoTitle: 'Sample sensei review with GM Jesse Kraai',
    length: '54:49',
    chaptersHeading: 'Chapters',
    chapters: [
        { at: '0:21', label: 'The Najdorf, move by move' },
        { at: '12:00', label: '...Nc6 or ...Nbd7' },
        { at: '15:52', label: 'The opponent’s 11.g4' },
        { at: '32:24', label: 'The trades on e3' },
        { at: '34:26', label: 'Where Black was doing great' },
        { at: '50:59', label: 'Where it went wrong' },
        { at: '51:31', label: 'The clock graph' },
    ],
    /** Email only. Marketing consent is not required, so there is no checkbox. */
    gate: {
        title: 'Watch the full review',
        helper: 'Enter your email and the review plays. Watching costs nothing, and you do not need an account.',
        label: 'Email address',
        placeholder: 'you@example.com',
        button: 'Watch the review',
        error: 'Enter a valid email address.',
        /** `privacyLink` is the linked part of `privacy`. */
        privacy: 'Your email is handled under our privacy policy.',
        privacyLink: 'privacy policy',
        privacyHref: '/privacy-policy',
    },
};
