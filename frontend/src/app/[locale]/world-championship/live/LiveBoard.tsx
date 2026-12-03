'use client';

import { Chess, toDests } from '@/board/Board';
import '@/board/board.css';
import { getBoardSx, getCoordinateSx, getPieceSx } from '@/board/boardThemes';
import {
    BoardStyle,
    BoardStyleKey,
    CoordinateSize,
    CoordinateSizeKey,
    PieceStyle,
    PieceStyleKey,
} from '@/board/pgn/boardTools/underboard/settings/ViewerSettings';
import { WcShape } from '@jackstenglein/chess-dojo-common/src/wcLive/analysis';
import { Chessground } from '@lichess-org/chessground';
import { Api as BoardApi } from '@lichess-org/chessground/api';
import { DrawShape } from '@lichess-org/chessground/draw';
import { Key } from '@lichess-org/chessground/types';
import { Box } from '@mui/material';
import { RefObject, useEffect, useMemo, useRef, useState } from 'react';
import { useLocalStorage } from 'usehooks-ts';

interface LiveBoardProps {
    fen: string;
    lastMove?: [string, string];
    orientation: 'white' | 'black';
    /** When set, the side to move can drag a piece, and the move is passed here instead of played. */
    /**
     * Called with each move made on the board. Return true to keep the move on
     * the board (an analysis move); otherwise the pieces go back (a guess).
     */
    onGuess?: (uci: string) => boolean;
    /** The current guess, drawn as an arrow. */
    guessUci?: string;
    /**
     * The position after the current guess. When set, the other side's pieces
     * can be dragged too, to guess the reply to the guess.
     */
    replyFen?: string;
    /** The reply guessed after the current guess, drawn as a blue arrow. */
    replyUci?: string;
    /**
     * Arrows and circles shared with the other senseis. When onShapesChange is
     * set, what is drawn here is passed to it, and these replace what is drawn.
     */
    shapes?: WcShape[];
    onShapesChange?: (shapes: WcShape[]) => void;
    /**
     * Chessground writes the board's drawn size to this element, as ---cg-width
     * and ---cg-height, so things outside the board can line up with it. It
     * defaults to the board's own element.
     */
    sizeVarsTo?: RefObject<HTMLElement | null>;
    /** Tints the board, to show it is not the live position of the game. */
    tinted?: boolean;
}

/**
 * A board that shows one position. It never changes the position itself: a
 * dragged move is reported as a guess and the pieces go back where they were.
 */
export function LiveBoard({
    fen,
    lastMove,
    orientation,
    onGuess,
    guessUci,
    replyFen,
    replyUci,
    shapes,
    onShapesChange,
    sizeVarsTo,
    tinted,
}: LiveBoardProps) {
    const ref = useRef<HTMLDivElement>(null);
    const [board, setBoard] = useState<BoardApi>();
    const [boardStyle] = useLocalStorage<BoardStyle>(BoardStyleKey, BoardStyle.Standard);
    const [pieceStyle] = useLocalStorage<PieceStyle>(PieceStyleKey, PieceStyle.Standard);
    const [coordinateSize] = useLocalStorage<CoordinateSize>(
        CoordinateSizeKey,
        CoordinateSize.Standard,
    );

    const onGuessRef = useRef(onGuess);
    useEffect(() => {
        onGuessRef.current = onGuess;
    }, [onGuess]);
    const onShapesRef = useRef(onShapesChange);
    useEffect(() => {
        onShapesRef.current = onShapesChange;
    }, [onShapesChange]);

    useEffect(() => {
        if (!ref.current) {
            return;
        }
        const el = ref.current;
        const api = Chessground(el, {
            coordinates: true,
            drawable: {
                // A sensei's drawing goes to the other senseis.
                onChange: (drawn) => onShapesRef.current?.(toWcShapes(drawn)),
            },
        });
        api.set({ addDimensionsCssVarsTo: sizeVarsTo?.current ?? el });
        setBoard(api);

        // Chessground remembers where the board is and only measures again on
        // a resize or a scroll. When something above the board grows after it
        // loads, the board moves down and every click lands a square low (d2
        // picks d1). Measuring again as each click or touch starts, before
        // chessground handles it, keeps the squares right.
        const remeasure = () => api.state.dom.bounds.clear();
        el.addEventListener('mousedown', remeasure, { capture: true });
        el.addEventListener('touchstart', remeasure, { capture: true, passive: true });
        return () => {
            el.removeEventListener('mousedown', remeasure, { capture: true });
            el.removeEventListener('touchstart', remeasure, { capture: true });
            api.destroy();
        };
    }, [sizeVarsTo]);

    const chess = useMemo(() => new Chess({ fen }), [fen]);
    const turnColor = chess.turn() === 'w' ? 'white' : 'black';
    const guessing = !!onGuess;
    // The side to move guesses from this position; the other side's pieces
    // guess the reply, with the moves they have after the guess.
    const dests = useMemo(() => {
        const own = toDests(chess);
        if (!replyFen) {
            return own;
        }
        try {
            // toDests lists every square, with no moves for the side not to move.
            // Only the reply side's real moves are added, or those empty lists
            // would replace the moves of the side to move, and none of its
            // pieces could be moved once a guess was in.
            const merged = new Map(own);
            for (const [square, to] of toDests(new Chess({ fen: replyFen }))) {
                if (to.length > 0) {
                    merged.set(square, to);
                }
            }
            return merged;
        } catch {
            return own;
        }
    }, [chess, replyFen]);
    const movableColor = replyFen ? 'both' : turnColor;
    // The page passes a new lastMove array on every render, and it renders each
    // second while a clock runs. Comparing it as text keeps the effect below from
    // running every second.
    const lastMoveKey = lastMove?.join('');
    // Chessground clears the arrows and circles drawn with the right mouse button
    // whenever it is given a position. The position is given only when it changes,
    // so drawings stay until the next move, as on Lichess.
    const shownFen = useRef<string>(undefined);

    useEffect(() => {
        if (!board) {
            return;
        }
        const lastMoveKeys = lastMoveKey
            ? ([lastMoveKey.slice(0, 2), lastMoveKey.slice(2, 4)] as Key[])
            : undefined;
        const newPosition = shownFen.current !== fen;
        shownFen.current = fen;
        board.set({
            ...(newPosition && { fen }),
            orientation,
            turnColor,
            lastMove: lastMoveKeys,
            check: chess.isCheck() ? turnColor : false,
            movable: {
                free: false,
                color: guessing ? movableColor : undefined,
                dests: guessing ? dests : new Map(),
                showDests: true,
                events: {
                    after: (orig, dest) => {
                        const piece = chess.get(orig as never);
                        const lastRank = dest[1] === '8' || dest[1] === '1';
                        // Guesses promote to a queen.
                        const promotion = piece?.type === 'p' && lastRank ? 'q' : '';
                        const keep = onGuessRef.current?.(`${orig}${dest}${promotion}`) === true;
                        if (!keep) {
                            // Put the pieces back: a guess is shown as an arrow. They go
                            // back at once. A piece that slides back to where it came
                            // from looks like a move the board refused.
                            // Chessground also passed the turn and forgot the legal
                            // moves when the piece was dropped, so both are given
                            // back too. Otherwise nothing could be moved until the
                            // position changed.
                            board.set({
                                fen,
                                turnColor,
                                lastMove: lastMoveKeys,
                                check: chess.isCheck() ? turnColor : false,
                                movable: { color: movableColor, dests },
                                animation: { enabled: false },
                            });
                            board.set({ animation: { enabled: true } });
                        }
                    },
                },
            },
            premovable: { enabled: false },
            draggable: { enabled: guessing },
            selectable: { enabled: guessing },
        });
    }, [board, fen, lastMoveKey, orientation, turnColor, chess, guessing, dests, movableColor]);

    useEffect(() => {
        const arrow = (uci: string, brush: string): DrawShape => ({
            orig: uci.slice(0, 2) as Key,
            dest: uci.slice(2, 4) as Key,
            brush,
        });
        const auto: DrawShape[] = [];
        if (guessUci) {
            auto.push(arrow(guessUci, 'green'));
            if (replyUci) {
                auto.push(arrow(replyUci, 'blue'));
            }
        }
        board?.setAutoShapes(auto);
    }, [board, guessUci, replyUci, fen]);

    // The senseis' shared drawing. It is given again after a new position,
    // since chessground clears the drawing when it is given a position.
    const shapesKey = shapes ? JSON.stringify(shapes) : undefined;
    useEffect(() => {
        if (!board || shapesKey === undefined) {
            return;
        }
        const shared = JSON.parse(shapesKey) as WcShape[];
        if (JSON.stringify(toWcShapes(board.state.drawable.shapes)) !== shapesKey) {
            board.setShapes(shared.map((sh) => ({ ...sh }) as DrawShape));
        }
    }, [board, shapesKey, fen]);

    return (
        <Box
            sx={{
                width: 1,
                aspectRatio: '1 / 1',
                ...getPieceSx(pieceStyle),
                ...getBoardSx(boardStyle),
                ...getCoordinateSx(coordinateSize),
                position: 'relative',
                borderRadius: '4px',
                filter: tinted ? ANALYSIS_TINT : 'none',
                boxShadow: tinted ? ANALYSIS_FRAME : '0 0 0 0 transparent',
                transition: 'filter 200ms, box-shadow 200ms',
            }}
            data-tinted={tinted ? 'true' : undefined}
        >
            <div ref={ref} style={{ width: '100%', height: '100%', position: 'relative' }} />
        </Box>
    );
}

/**
 * Away from the live position the board glows amber, so viewers can tell
 * analysis from the game. The squares only warm up a little: they stay as
 * bright as on the live board.
 */
const ANALYSIS_TINT = 'sepia(0.18) saturate(1.2) brightness(1.03)';
const ANALYSIS_FRAME = '0 0 0 3px #f5a623, 0 0 22px 4px rgba(245, 166, 35, 0.55)';

/** The four brushes a drawing is shared with: right-drag, with Shift, Alt or both. */
const SHARED_BRUSHES = new Set(['green', 'red', 'blue', 'yellow']);
const MAX_SHARED_SHAPES = 40;

function toWcShapes(drawn: DrawShape[]): WcShape[] {
    return drawn
        .filter((sh) => SHARED_BRUSHES.has(sh.brush ?? 'green'))
        .slice(0, MAX_SHARED_SHAPES)
        .map((sh) => ({
            orig: sh.orig,
            ...(sh.dest ? { dest: sh.dest } : {}),
            brush: (sh.brush ?? 'green') as WcShape['brush'],
        }));
}
