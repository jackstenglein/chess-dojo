// How it works: COPY.md section 3, plus the example data of the five scenes. Every number in
// SCENES is made up and shown under an "Example" chip; none of it is a member's data.

export interface Step {
    key: 'team' | 'train' | 'calls' | 'turn' | 'recordings';
    title: string;
    body: string;
}

export const HOW_IT_WORKS = {
    headline: 'One week on a review team',
    steps: [
        {
            key: 'team',
            title: 'Join a team at your rating',
            body: 'Staff place you on the review team for your rating. Each team has four to eight players and a private Discord channel.',
        },
        {
            key: 'train',
            title: 'Spar and follow your plan',
            body: 'Between calls you spar with your teammates and set the games up yourselves in the team’s Discord. The training plan for your rating sets your daily and weekly tasks.',
        },
        {
            key: 'calls',
            title: 'Two review calls a week',
            body: 'Each week the team holds a peer review, where the players go through one member’s games together. A few days later a GM or IM takes the same member’s games in a sensei review, with the team on the call.',
        },
        {
            key: 'turn',
            title: 'Your turn',
            body: 'When your turn comes up in the review queue, the sensei goes through your games and your Dojo profile: training hours, tasks done and skipped, long games played. In the other weeks you watch it happen to players at your level.',
        },
        {
            key: 'recordings',
            title: 'Every team’s recordings',
            body: 'Every review call is recorded. Watch the calls of every team, at every rating, whenever it suits you.',
        },
    ] satisfies Step[],
};

/** Example data for the scenes. Labels are short forms of the step copy above. */
export const SCENES = {
    team: {
        title: 'Review teams',
        ratingLabel: 'Your rating',
        /** A rating inside a real band (1300-1600), so the matching team is Lasker. */
        rating: 1480,
        team: 'Lasker',
        note: 'Four to eight players and a private Discord channel',
    },
    train: {
        title: 'Training plan',
        tasksTitle: 'This week',
        tasks: [
            { name: 'Play a long game', tag: 'Games', done: true },
            { name: 'Go through that game', tag: 'Analysis', done: true },
            { name: 'Spar a rook endgame', tag: 'With a teammate', done: true },
            { name: 'Tactics', tag: 'Training plan', done: false },
        ],
        progress: '3 of 4 done',
        sparTitle: 'Sparring',
        sparNote: 'Rook endgame, against a teammate',
        /** A plain rook endgame, not a position from any member's game. */
        sparFen: '8/8/8/4k3/R7/4PK2/8/3r4 w - - 0 1',
    },
    calls: {
        title: 'Review calls',
        /** A week strip that starts on the peer review's day. The days are an example. */
        days: ['Thu', 'Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed'],
        peer: {
            day: 0,
            when: 'Thursday',
            name: 'Peer review',
            note: 'The team goes through one member’s games',
        },
        sensei: {
            day: 4,
            when: 'Monday',
            name: 'Sensei review',
            note: 'A GM or IM takes the same games, with the team on the call',
        },
        gap: 'A few days later',
    },
    turn: {
        title: 'Review queue',
        flag: 'Your turn this week',
        gamesTitle: 'Your games',
        games: [
            { opening: 'Najdorf Sicilian', control: '45+30', result: 'Loss' },
            { opening: 'Caro-Kann', control: '90+30', result: 'Win' },
            { opening: 'Queen’s Gambit Declined', control: '45+30', result: 'Draw' },
            { opening: 'Italian Game', control: '90+30', result: 'Win' },
        ],
        profileTitle: 'Your Dojo profile',
        profile: [
            { label: 'Training hours', value: '11.5' },
            { label: 'Tasks done', value: '14' },
            { label: 'Tasks skipped', value: '3' },
            { label: 'Long games', value: '3' },
        ],
    },
    recordings: {
        title: 'Review recordings',
        nowTitle: 'Sensei review',
        nowBy: 'GM Jesse Kraai',
        listTitle: 'Every team’s calls',
    },
};
