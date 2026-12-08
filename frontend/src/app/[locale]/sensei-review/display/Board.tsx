'use client';

import s from './display.module.css';
import { MOVES, PLY_MISTAKE, POSITIONS, squareXY } from './game';

const PIECES = '/static/board/pieces/standard';

function pieceStyle(kind: string, x: number, y: number) {
    return {
        backgroundImage: `url(${PIECES}/${kind}.webp)`,
        transform: `translate(${x * 100}%, ${y * 100}%)`,
    };
}

/**
 * The game board in the site's standard board and pieces, Black at the bottom. Pieces keep
 * their identity between plies, so a ply change slides one piece. With `mark`, the arrow and
 * the "??" are drawn on 19...Bg5.
 */
export function GameBoard({ ply, mark }: { ply: number; mark: boolean }) {
    const pieces = POSITIONS[ply];
    const last = ply > 0 ? MOVES[ply - 1] : undefined;
    const from = last ? squareXY(last.from) : undefined;
    const to = last ? squareXY(last.to) : undefined;
    const showMark = mark && ply === PLY_MISTAKE;

    return (
        <div className={s.board} data-mark={showMark} aria-hidden>
            {from && to && (
                <>
                    <span
                        className={s.squareTint}
                        style={{ transform: `translate(${from.x * 100}%, ${from.y * 100}%)` }}
                    />
                    <span
                        className={s.squareTint}
                        style={{ transform: `translate(${to.x * 100}%, ${to.y * 100}%)` }}
                    />
                </>
            )}
            {pieces.map((piece) => {
                const at = piece.square ? squareXY(piece.square) : undefined;
                const previous = POSITIONS[Math.max(0, ply - 1)].find((p) => p.id === piece.id);
                const fallback = previous?.square ? squareXY(previous.square) : { x: 0, y: 0 };
                const xy = at ?? fallback;
                return (
                    <span
                        key={piece.id}
                        className={s.piece}
                        data-gone={!at}
                        style={pieceStyle(piece.kind, xy.x, xy.y)}
                    />
                );
            })}
            {/* The arrow f6 to g5 and the "??" mark, drawn when Jesse gets to the mistake. */}
            <svg className={s.boardArrow} viewBox='0 0 8 8'>
                <line x1={2.3} y1={5.3} x2={1.92} y2={4.92} pathLength={1} />
                <path d='M1.64 4.64 L2.06 4.78 L1.78 5.06 Z' />
            </svg>
            <span className={s.blunder}>??</span>
        </div>
    );
}

const FEN_KIND: Record<string, string> = {
    p: 'bP',
    n: 'bN',
    b: 'bB',
    r: 'bR',
    q: 'bQ',
    k: 'bK',
    P: 'wP',
    N: 'wN',
    B: 'wB',
    R: 'wR',
    Q: 'wQ',
    K: 'wK',
};

/** A still position from a FEN, for the small scenes. Black at the bottom when flipped. */
export function StillBoard({ fen, flipped = false }: { fen: string; flipped?: boolean }) {
    const rows = fen.split(' ')[0].split('/');
    const pieces: { kind: string; x: number; y: number }[] = [];
    rows.forEach((row, rowIndex) => {
        let file = 0;
        for (const char of row) {
            if (/\d/.test(char)) {
                file += Number(char);
                continue;
            }
            pieces.push({
                kind: FEN_KIND[char],
                x: flipped ? 7 - file : file,
                y: flipped ? 7 - rowIndex : rowIndex,
            });
            file++;
        }
    });
    return (
        <div className={s.board} aria-hidden>
            {pieces.map((piece) => (
                <span
                    key={`${piece.x}-${piece.y}`}
                    className={s.piece}
                    style={pieceStyle(piece.kind, piece.x, piece.y)}
                />
            ))}
        </div>
    );
}
