import { describe, expect, it } from 'vitest';
import {
    annotateOpponentNodesWithPathReach,
    computeRepertoireCoverageCompletion,
    listCoverageMovesAtPosition,
    listQualifyingOpponentMoves,
    subtreeCompletion,
    type CoverageExplorerMove,
} from './coverage';
import { OpeningColor } from './database';
import { normalizeOpeningFen } from './pgnStats';

const afterE4 = normalizeOpeningFen(
    'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
);
const afterNf3 = normalizeOpeningFen(
    'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 0 1',
);
const afterBb5 = normalizeOpeningFen(
    'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 0 1',
);

const e4Moves: CoverageExplorerMove[] = [
    { san: 'e5', white: 100, black: 50, draws: 50 }, // 200 / 400 = 50%
    { san: 'c5', white: 100, black: 50, draws: 50 }, // 200
];
const nf3Moves: CoverageExplorerMove[] = [
    { san: 'Nc6', white: 100, black: 50, draws: 50 }, // 200 / 400 = 50%
    { san: 'Nf6', white: 100, black: 50, draws: 50 }, // 200
];
const bb5Moves: CoverageExplorerMove[] = [
    { san: 'a6', white: 80, black: 40, draws: 40 }, // 160 / 200 = 80%
    { san: 'Nf6', white: 20, black: 10, draws: 10 }, // 40
];

describe('listQualifyingOpponentMoves', () => {
    it('includes covered book moves alongside gaps', () => {
        const rows = listQualifyingOpponentMoves({
            fen: afterE4,
            ply: 1,
            bookSans: ['e5'],
            explorerMoves: e4Moves,
            positionGames: 400,
            pathReach: 1,
            xPercent: 5,
            minGames: 50,
        });
        expect(rows.map((r) => [r.san, r.kind])).toEqual([
            ['e5', 'covered'],
            ['c5', 'gap'],
        ]);
        expect(rows.every((r) => r.percent === 50)).toBe(true);
    });
});

describe('subtreeCompletion', () => {
    const pgn = '1. e4 e5 2. Nf3 Nc6 3. Bb5 *';
    const explorerByFen = new Map([
        [afterE4, e4Moves],
        [afterNf3, nf3Moves],
        [afterBb5, bb5Moves],
    ]);
    const positionGamesByFen = new Map([
        [afterE4, 400],
        [afterNf3, 400],
        [afterBb5, 200],
    ]);

    function maps() {
        const annotated = annotateOpponentNodesWithPathReach({
            pgn,
            color: OpeningColor.white,
            maxPly: 10,
            explorerByFen,
        });
        const pathReachByFen = new Map(annotated.map((n) => [n.fen, n.pathReach]));
        const bookSansByFen = new Map(annotated.map((n) => [n.fen, n.bookSans]));
        return { pathReachByFen, bookSansByFen };
    }

    it('weights deeper opponent moves by cumulative %; empty deeper book leaves gaps uncovered', () => {
        const { pathReachByFen, bookSansByFen } = maps();
        // After 1...e5: under Nf3, Nc6 covered (25% cum) and Nf6 gap (25%).
        // After 3.Bb5: pathReach 0.25; a6 = 20% cum gap; Nf6@Bb5 has only 40 games → skipped.
        const result = subtreeCompletion({
            pgn,
            color: OpeningColor.white,
            fen: afterE4,
            san: 'e5',
            ply: 1,
            maxPly: 10,
            explorerByFen,
            positionGamesByFen,
            pathReachByFen,
            bookSansByFen,
            xPercent: 5,
            minGames: 50,
        });

        // Targets: Nc6 25 + Nf6 25 + a6 20 = 70; covered only Nc6 25 → 25/70
        expect(result.targetWeight).toBeCloseTo(70, 5);
        expect(result.coveredWeight).toBeCloseTo(25, 5);
        expect(result.completion).toBeCloseTo(25 / 70, 5);
    });

    it('returns 100% when nothing below the threshold needs covering', () => {
        // Leaf: 3.Bb5 with no book replies and all deep moves dismissed / below threshold.
        const { pathReachByFen, bookSansByFen } = maps();
        const leafPgn = '1. e4 e5 2. Nf3 Nc6 3. Bb5 *';
        const result = subtreeCompletion({
            pgn: leafPgn,
            color: OpeningColor.white,
            fen: afterNf3,
            san: 'Nc6',
            ply: 3,
            maxPly: 4, // stop before collecting Bb5 opponent node (ply 5)
            explorerByFen,
            positionGamesByFen,
            pathReachByFen,
            bookSansByFen,
            xPercent: 5,
            minGames: 50,
        });
        // After Nc6 ply becomes 4 (our Bb5); walk enters Bb5 at ply 5 >= maxPly 4 → no targets
        expect(result).toEqual({ coveredWeight: 0, targetWeight: 0, completion: 1 });
    });

    it('excludes dismissed gaps from the target weight', () => {
        const { pathReachByFen, bookSansByFen } = maps();
        const nf6Key = `${afterNf3}|Nf6`;
        const result = subtreeCompletion({
            pgn,
            color: OpeningColor.white,
            fen: afterE4,
            san: 'e5',
            ply: 1,
            maxPly: 10,
            explorerByFen,
            positionGamesByFen,
            pathReachByFen,
            bookSansByFen,
            ignoredGaps: [nf6Key],
            xPercent: 5,
            minGames: 50,
        });
        // Without Nf6@Nf3 (25): targets Nc6 25 + a6 20 = 45; covered 25 → 25/45
        expect(result.targetWeight).toBeCloseTo(45, 5);
        expect(result.coveredWeight).toBeCloseTo(25, 5);
        expect(result.completion).toBeCloseTo(25 / 45, 5);
    });
});

describe('listCoverageMovesAtPosition', () => {
    it('attaches completion 0 on gaps and subtree ratio on covered rows', () => {
        const pgn = '1. e4 e5 2. Nf3 Nc6 3. Bb5 *';
        const explorerByFen = new Map([
            [afterE4, e4Moves],
            [afterNf3, nf3Moves],
            [afterBb5, bb5Moves],
        ]);
        const positionGamesByFen = new Map([
            [afterE4, 400],
            [afterNf3, 400],
            [afterBb5, 200],
        ]);
        const annotated = annotateOpponentNodesWithPathReach({
            pgn,
            color: OpeningColor.white,
            maxPly: 10,
            explorerByFen,
        });
        const pathReachByFen = new Map(annotated.map((n) => [n.fen, n.pathReach]));
        const bookSansByFen = new Map(annotated.map((n) => [n.fen, n.bookSans]));

        const rows = listCoverageMovesAtPosition({
            fen: afterE4,
            ply: 1,
            bookSans: ['e5'],
            explorerMoves: e4Moves,
            positionGames: 400,
            pathReach: 1,
            xPercent: 5,
            minGames: 50,
            subtree: {
                pgn,
                color: OpeningColor.white,
                maxPly: 10,
                explorerByFen,
                positionGamesByFen,
                pathReachByFen,
                bookSansByFen,
            },
        });

        const e5 = rows.find((r) => r.san === 'e5');
        const c5 = rows.find((r) => r.san === 'c5');
        expect(e5?.kind).toBe('covered');
        expect(e5?.completion).toBeCloseTo(25 / 70, 5);
        expect(c5?.kind).toBe('gap');
        expect(c5?.completion).toBe(0);
    });
});

describe('computeRepertoireCoverageCompletion', () => {
    it('sums qualifying moves across the whole tree (root-level completion)', () => {
        const pgn = '1. e4 e5 2. Nf3 Nc6 3. Bb5 *';
        const explorerByFen = new Map([
            [afterE4, e4Moves],
            [afterNf3, nf3Moves],
            [afterBb5, bb5Moves],
        ]);
        const positionGamesByFen = new Map([
            [afterE4, 400],
            [afterNf3, 400],
            [afterBb5, 200],
        ]);
        const annotated = annotateOpponentNodesWithPathReach({
            pgn,
            color: OpeningColor.white,
            maxPly: 10,
            explorerByFen,
        });

        const result = computeRepertoireCoverageCompletion({
            nodes: annotated,
            explorerByFen,
            positionGamesByFen,
            xPercent: 5,
            minGames: 50,
        });

        // afterE4: e5 50 covered + c5 50 gap; afterNf3: Nc6 25 + Nf6 25; afterBb5: a6 20
        // target 170, covered 75 → 75/170
        expect(result.targetWeight).toBeCloseTo(170, 5);
        expect(result.coveredWeight).toBeCloseTo(75, 5);
        expect(result.completion).toBeCloseTo(75 / 170, 5);
    });
});
