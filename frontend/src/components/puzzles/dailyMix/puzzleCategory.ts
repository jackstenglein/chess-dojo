import { DailyMixSolution } from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';

/**
 * The plain categories of the positional puzzles, and the themes of the pool in each. Many of the
 * themes are so exact that they would explain the move.
 */
const CATEGORIES: Record<string, string[]> = {
    'Pawn play': [
        'Pawn play',
        'The king pawn push',
        'The f-pawn goes on',
        'Space with the c-pawn',
        'Space with the a-pawn',
        'Space with the b-pawn',
        'Kingside space with the g-pawn',
        'The h-pawn march',
        'The b-pawn kicks the knight',
        'Win time with the b-pawn',
        'The f-pawn backs up the king pawn',
        'Put the question to the bishop',
        'Break the pin with the g-pawn',
        'Stop the pin',
    ],
    'Pawn break': [
        'The central break',
        'The f-pawn break',
        "The rook's pawn lever",
        'Hit the d-pawn with the c-pawn',
        'Kick the centre with the f-pawn',
        'The pawn break on the sixth rank',
    ],
    'Central play': ['Close the centre', 'Release the tension', 'Build the centre'],
    Maneuver: [
        'Maneuvers',
        'The Spanish knight tour',
        'Regroup the bishop',
        'A home for the bishop',
        'Knight to the kingside through the e-file',
        'Chase the bishop with a kingside knight',
        'Knight hits the bishop',
        'Clear the way for the f-pawn',
        'Keep the bishop',
        'Step out of the pin',
    ],
    Trades: [
        'Trades',
        'Take the bishop pair',
        'Trade the bad bishop',
        'Offer the bishop trade in front of the king pawn',
        'Offer the queen trade',
        'Bishop takes knight to damage the pawns',
        'Bishop takes knight to win a square',
        'Take the bishop and double the e-pawns',
    ],
    Recapture: ['Which way to take back'],
    Outpost: [
        'Outpost',
        'The d-file outpost',
        'The f-file outpost',
        'On the way to the f-file outpost',
        'Knight deep on the c-file',
    ],
    'Rook activity': [
        'Rook to the open file',
        'Take the open file',
        'Rook lift',
        'The rook lift',
        'Rook behind the king pawn',
    ],
    Pin: ["The pin on the king's knight", "Pin the queen's knight", 'Keep the pin'],
    Castling: ['Castle now'],
    'King activity': ['The king helps'],
    Sacrifice: ['Positional pawn sacrifice', 'Exchange sacrifice'],
};

const CATEGORY_OF = new Map(
    Object.entries(CATEGORIES).flatMap(([name, themes]) => themes.map((t) => [t, name] as const)),
);

/** What a puzzle was about in a word or two. Nothing for a positional theme that is not known. */
export function puzzleCategory({
    kind,
    theme,
}: Pick<DailyMixSolution, 'kind' | 'theme'>): string | undefined {
    return kind === 'tactical' ? theme : CATEGORY_OF.get(theme);
}
