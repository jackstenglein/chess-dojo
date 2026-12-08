/**
 * The sample review's game and Jesse's clip, as data for the display. The moves were rebuilt
 * from the recording; identity is stripped: no names, ratings, event, dates or notes.
 */

/** [san, uci, clock used mm:ss] */
const RAW: [string, string, string][] = [
    ['e4', 'e2e4', '00:30'],
    ['c5', 'c7c5', '00:30'],
    ['Nf3', 'g1f3', '00:08'],
    ['d6', 'd7d6', '00:09'],
    ['d4', 'd2d4', '00:09'],
    ['cxd4', 'c5d4', '00:08'],
    ['Nxd4', 'f3d4', '00:02'],
    ['Nf6', 'g8f6', '00:10'],
    ['Nc3', 'b1c3', '00:33'],
    ['a6', 'a7a6', '00:09'],
    ['Be3', 'c1e3', '00:41'],
    ['e5', 'e7e5', '00:13'],
    ['Nde2', 'd4e2', '01:10'],
    ['Be7', 'f8e7', '01:28'],
    ['Qd2', 'd1d2', '05:47'],
    ['Be6', 'c8e6', '01:38'],
    ['O-O-O', 'e1c1', '02:04'],
    ['O-O', 'e8g8', '01:12'],
    ['f4', 'f2f4', '00:55'],
    ['Nc6', 'b8c6', '03:30'],
    ['g4', 'g2g4', '12:08'],
    ['Nxg4', 'f6g4', '02:06'],
    ['Kb1', 'c1b1', '01:15'],
    ['b5', 'b7b5', '03:30'],
    ['Nd5', 'c3d5', '03:42'],
    ['Bxd5', 'e6d5', '04:43'],
    ['exd5', 'e4d5', '00:49'],
    ['exf4', 'e5f4', '01:18'],
    ['Nxf4', 'e2f4', '01:34'],
    ['Nce5', 'c6e5', '01:36'],
    ['Be2', 'f1e2', '02:25'],
    ['Nc4', 'e5c4', '03:23'],
    ['Bxc4', 'e2c4', '00:22'],
    ['bxc4', 'b5c4', '00:57'],
    ['Bd4', 'e3d4', '00:41'],
    ['Bf6', 'e7f6', '03:21'],
    ['Nh5', 'f4h5', '04:33'],
    ['Bg5', 'f6g5', '05:32'],
    ['Qg2', 'd2g2', '04:46'],
    ['Nf6', 'g4f6', '03:41'],
    ['Qxg5', 'g2g5', '01:08'],
    ['Nxh5', 'f6h5', '02:44'],
    ['Qxh5', 'g5h5', '00:18'],
    ['f6', 'f7f6', '00:07'],
    ['Rhg1', 'h1g1', '01:42'],
    ['Rb8', 'a8b8', '01:39'],
    ['Qg4', 'h5g4', '01:59'],
    ['Qc7', 'd8c7', '02:30'],
    ['Bc3', 'd4c3', '00:56'],
    ['Rf7', 'f8f7', '01:10'],
    ['Rd4', 'd1d4', '02:20'],
    ['Rc8', 'b8c8', '04:57'],
    ['Rf1', 'g1f1', '02:28'],
    ['Kh8', 'g8h8', '02:36'],
];

/** The position after 19.Nh5. */
export const PLY_BEFORE_MISTAKE = 37;
/** 19...Bg5?? */
export const PLY_MISTAKE = 38;

export interface Move {
    ply: number;
    san: string;
    from: string;
    to: string;
}

export const MOVES: Move[] = RAW.map(([san, uci], index) => ({
    ply: index + 1,
    san,
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
}));

export interface Piece {
    id: string;
    /** e.g. 'wK', 'bP' */
    kind: string;
    /** Square, or null once captured. */
    square: string | null;
}

const BACK_RANK = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];
const FILES = 'abcdefgh';

function startPosition(): Piece[] {
    const pieces: Piece[] = [];
    for (let file = 0; file < 8; file++) {
        pieces.push({ id: `w${file}`, kind: `w${BACK_RANK[file]}`, square: `${FILES[file]}1` });
        pieces.push({ id: `wp${file}`, kind: 'wP', square: `${FILES[file]}2` });
        pieces.push({ id: `bp${file}`, kind: 'bP', square: `${FILES[file]}7` });
        pieces.push({ id: `b${file}`, kind: `b${BACK_RANK[file]}`, square: `${FILES[file]}8` });
    }
    return pieces;
}

const CASTLE_ROOK: Record<string, [string, string]> = {
    e1c1: ['a1', 'd1'],
    e1g1: ['h1', 'f1'],
    e8c8: ['a8', 'd8'],
    e8g8: ['h8', 'f8'],
};

/** POSITIONS[ply] is every piece after that ply; ids are stable so pieces can slide. */
export const POSITIONS: Piece[][] = (() => {
    const positions: Piece[][] = [startPosition()];
    for (const move of MOVES) {
        const next = positions[positions.length - 1].map((piece) => ({ ...piece }));
        const captured = next.find((piece) => piece.square === move.to);
        if (captured) {
            captured.square = null;
        }
        const mover = next.find((piece) => piece.square === move.from);
        if (mover) {
            mover.square = move.to;
            const rook = mover.kind[1] === 'K' ? CASTLE_ROOK[move.from + move.to] : undefined;
            if (rook) {
                const rookPiece = next.find((piece) => piece.square === rook[0]);
                if (rookPiece) {
                    rookPiece.square = rook[1];
                }
            }
        }
        positions.push(next);
    }
    return positions;
})();

const START_CLOCK = 45 * 60;
const INCREMENT = 30;

/** Remaining clock after each of a side's moves, in seconds (45+30). */
export const CLOCKS: { white: number[]; black: number[] } = (() => {
    const clocks = { white: [START_CLOCK], black: [START_CLOCK] };
    RAW.forEach(([, , used], index) => {
        const [minutes, seconds] = used.split(':').map(Number);
        const side = index % 2 === 0 ? clocks.white : clocks.black;
        side.push(side[side.length - 1] - (minutes * 60 + seconds) + INCREMENT);
    });
    return clocks;
})();

/** Board coordinates with Black at the bottom, as on the member's own game page. */
export function squareXY(square: string): { x: number; y: number } {
    return { x: 7 - FILES.indexOf(square[0]), y: Number(square[1]) - 1 };
}

/** Where the clip's three files are served from: the only asset path that skips sign-in. */
export const CLIP = {
    webm: '/static/sensei-review/jesse-tile.webm',
    mp4: '/static/sensei-review/jesse-tile.mp4',
    poster: '/static/sensei-review/jesse-tile-poster.jpg',
};

/**
 * Jesse's words, verbatim, as three caption lines. Each line shows in full from the moment he
 * starts it until the next one starts, like a call's captions, so no line is ever half
 * written. The times are clip seconds (source time minus 3052.5 s), placed by a forced aligner
 * (Montreal Forced Aligner) on the sample review's own audio, and checked against Whisper and
 * the YouTube transcript. He breaks off the first sentence and starts again.
 */
export const CAPTION_LINES: { at: number; text: string }[] = [
    { at: 0, text: 'And then now I still like your position, but now it becomes…' },
    { at: 3.45, text: 'But this is fine. That’s still okay.' },
    { at: 6.63, text: 'And then here I think you started losing your mind.' },
];
/** The moment Jesse says "And then here": 19...Bg5 goes on the board. */
export const MISTAKE_AT = 6.6;
export const CLIP_LENGTH = 9.5;
export const FINAL_CAPTION = CAPTION_LINES[CAPTION_LINES.length - 1].text;
