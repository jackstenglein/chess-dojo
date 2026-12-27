import Board, { BoardApi, PrimitiveMove, toDests } from '@/board/Board';
import { ChessContext } from '@/board/pgn/PgnBoard';
import { PieceSounds } from '@/board/pgn/boardTools/underboard/settings/ViewerSettings';
import { useBoardSound } from '@/board/sounds/useBoardSound';
import { Chess } from '@jackstenglein/chess';
import { DrawShape } from '@lichess-org/chessground/draw';
import { Key } from '@lichess-org/chessground/types';
import { Box } from '@mui/material';
import { useCallback, useEffect, useState } from 'react';
import { useLocalStorage } from 'usehooks-ts';

type MoveInput = Parameters<Chess['move']>[0];

const NO_SHAPES: DrawShape[] = [];

/** The two squares of a move such as e2e4. */
export const squaresOf = (uci: string) => [uci.slice(0, 2), uci.slice(2, 4)] as [Key, Key];

/** Returns the position after the given moves. */
export function afterMoves(fen: string, moves: string[]): string {
    const chess = new Chess({ fen });
    for (const uci of moves) {
        chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] } as MoveInput);
    }
    return chess.fen();
}

/** Returns the moves in notation, e.g. ["Nf3", "d5"]. */
export function toSan(fen: string, moves: string[]): string[] {
    const chess = new Chess({ fen });
    return moves.map(
        (uci) =>
            chess.move({
                from: uci.slice(0, 2),
                to: uci.slice(2, 4),
                promotion: uci[4],
            } as MoveInput)?.san ?? uci,
    );
}

interface MixBoardProps {
    fen: string;
    orientation: 'white' | 'black';
    /** The move that led to the position, highlighted. */
    last?: string;
    shapes?: DrawShape[];
    /** Called with the move the player makes. Without it the pieces cannot be moved. */
    onMove?: (uci: string) => void;
}

/** A board that shows one position and lets the player make one move. */
export function MixBoard({
    fen,
    orientation,
    last,
    shapes = NO_SHAPES,
    onMove: onPlay,
}: MixBoardProps) {
    const [chess] = useState(() => new Chess());
    const [board, setBoard] = useState<BoardApi>();
    const [soundsEnabled] = useLocalStorage<boolean>(PieceSounds.key, PieceSounds.default);
    const { playSound } = useBoardSound(soundsEnabled);
    const canMove = Boolean(onPlay);

    useEffect(() => {
        if (!board) return;
        chess.load(fen);
        const color = chess.turn() === 'w' ? 'white' : 'black';
        // A new puzzle appears at once. Otherwise the pieces of the last one would slide and fade
        // over it. This has to be set before the position.
        board.set({ animation: { enabled: !canMove } });
        board.set({
            fen,
            orientation,
            turnColor: color,
            lastMove: last ? squaresOf(last) : [],
            check: chess.isCheck(),
            movable: {
                free: false,
                color: canMove ? color : undefined,
                dests: canMove ? toDests(chess) : new Map<Key, Key[]>(),
            },
            premovable: { enabled: false },
            drawable: { shapes: [], autoShapes: shapes },
        });
        if (!canMove) board.selectSquare(null);
    }, [board, chess, fen, orientation, last, shapes, canMove]);

    const onMove = useCallback(
        (_board: BoardApi, chess: Chess, { orig, dest, promotion }: PrimitiveMove) => {
            const move = chess.move({ from: orig, to: dest, promotion });
            if (move) playSound(move, chess.isCheck());
            onPlay?.(`${orig}${dest}${promotion ?? ''}`);
        },
        [onPlay, playSound],
    );

    return (
        <ChessContext.Provider value={{ chess, board, orientation }}>
            <Box sx={{ width: 1, aspectRatio: 1 }}>
                <Board onInitialize={setBoard} onMove={onMove} />
            </Box>
        </ChessContext.Provider>
    );
}
