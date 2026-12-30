import Board, { BoardApi, toDests } from '@/board/Board';
import { ChessContext } from '@/board/pgn/PgnBoard';
import { Color, EventType, Move } from '@jackstenglein/chess';
import {
    DailyMixAnswer,
    DailyMixPlayed,
    DailyMixPuzzle,
    DailyMixSolution,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { DrawShape } from '@lichess-org/chessground/draw';
import { ChevronLeft, ChevronRight, Undo } from '@mui/icons-material';
import { Box, Button, IconButton, Link, Stack, Typography } from '@mui/material';
import { useEffect, useMemo, useState } from 'react';
import { formatTime, KIND_TEXT } from './dailyMixText';
import { legalChess, squaresOf, toSan } from './MixBoard';
import { BOOK, headingSx } from './oldWorld';
import { puzzleCategory } from './puzzleCategory';
import { ReviewEngine } from './ReviewEngine';

/** The position with the solution played out from it, and nothing on the board yet. */
function openSolution(fen: string, solution: string[]) {
    const chess = legalChess(fen);
    const moves = solution.map((uci) => chess.move(uci)).filter((m) => m !== null);
    chess.seek(null);
    return { chess, moves };
}

/** Every move from the start to the given one, and on to the end of its line. */
function lineThrough(move: Move): Move[] {
    const line = [move];
    for (let m = move.previous; m; m = m.previous) line.unshift(m);
    for (let m = move.next; m; m = m.next) line.push(m);
    return line;
}

/**
 * One puzzle to go over: the solution, any other move from any position, and what Stockfish thinks.
 * Give it a new key for another puzzle.
 */
export function PuzzleReview({
    puzzle,
    answer,
    solution,
}: {
    puzzle: DailyMixPuzzle;
    answer: DailyMixAnswer;
    solution: DailyMixSolution;
}) {
    const [{ chess, moves }] = useState(() => openSolution(puzzle.fen, solution.moves));
    const [board, setBoard] = useState<BoardApi>();
    const [current, setCurrent] = useState<Move | null>(null);
    /** The moves to step through: the solution, or a side line that was tried. */
    const [line, setLine] = useState(moves);
    const orientation = puzzle.fen.split(' ')[1] === 'w' ? 'white' : 'black';

    useEffect(() => {
        const observer = {
            types: [EventType.LegalMove],
            handler: () => {
                const move = chess.currentMove();
                setCurrent(move);
                setLine((l) => (!move || l.includes(move) ? l : lineThrough(move)));
            },
        };
        chess.addObserver(observer);
        return () => chess.removeObserver(observer);
    }, [chess]);

    const arrows = useMemo((): DrawShape[] => {
        const arrow = (uci: string, brush: string) => {
            const [orig, dest] = squaresOf(uci);
            return { orig, dest, brush };
        };
        if (answer.correct) return [arrow(answer.move, 'green')];
        return [
            ...(answer.move ? [arrow(answer.move, 'red')] : []),
            arrow(solution.moves[0], 'green'),
        ];
    }, [answer, solution]);

    useEffect(() => {
        if (!board) return;
        const turn = chess.turn() === Color.white ? 'white' : 'black';
        board.set({
            fen: chess.fen(),
            orientation,
            turnColor: turn,
            lastMove: current ? [current.from, current.to] : squaresOf(puzzle.last),
            check: chess.isCheck(),
            movable: { color: turn, dests: toDests(chess) },
            premovable: { enabled: false },
            drawable: { shapes: [], autoShapes: current ? [] : arrows },
        });
    }, [board, chess, current, orientation, puzzle.last, arrows]);

    const context = useMemo(
        () => ({ chess, board, orientation }) as const,
        [chess, board, orientation],
    );

    const at = current ? line.indexOf(current) : -1;
    const side = line.filter((m) => !moves.includes(m));
    const toSolution = (move: Move | null) => {
        setLine(moves);
        chess.seek(move);
    };
    const [answerSan] = useMemo(
        () => toSan(puzzle.fen, answer.move ? [answer.move] : []),
        [puzzle.fen, answer.move],
    );
    const category = puzzleCategory(solution);

    return (
        <ChessContext.Provider value={context}>
            <Box sx={{ width: 1, aspectRatio: 1 }}>
                <Board onInitialize={setBoard} />
            </Box>
            <Stack sx={{ gap: { xs: 1, md: 2 }, minWidth: 0 }}>
                <ReviewEngine
                    controls={
                        <>
                            <IconButton
                                aria-label='Previous move'
                                edge='start'
                                disabled={!current}
                                onClick={() => chess.seek(line[at - 1] ?? null)}
                            >
                                <ChevronLeft />
                            </IconButton>
                            <IconButton
                                aria-label='Next move'
                                disabled={at === line.length - 1}
                                onClick={() => chess.seek(line[at + 1])}
                            >
                                <ChevronRight />
                            </IconButton>
                            {side.length > 0 && (
                                <Button
                                    size='small'
                                    // The smallest phones have no room for a wider one.
                                    sx={{
                                        minWidth: 0,
                                        px: 0.5,
                                        '@media (max-width: 359px)': {
                                            fontSize: 11,
                                            '& .MuiButton-startIcon': { display: 'none' },
                                        },
                                    }}
                                    startIcon={<Undo />}
                                    onClick={() =>
                                        toSolution(line.findLast((m) => moves.includes(m)) ?? null)
                                    }
                                >
                                    Solution
                                </Button>
                            )}
                        </>
                    }
                />
                {/* The notation has a sheet of its own, and what the puzzle is about another font. */}
                <Box
                    sx={{
                        p: 1,
                        border: '1px solid',
                        borderColor: 'divider',
                        borderRadius: '2px',
                        bgcolor: 'action.hover',
                    }}
                >
                    <Moves moves={moves} current={current} onSelect={toSolution} bold />
                    {solution.played && (
                        <GameLine
                            fen={puzzle.fen}
                            moves={solution.moves}
                            played={solution.played}
                            onSelect={(move) => {
                                chess.seek(moves[(solution.played?.after ?? 0) - 1] ?? null);
                                chess.move(move);
                            }}
                        />
                    )}
                    {side.length > 0 && (
                        <Box sx={{ pl: 1.5, borderLeft: '2px solid', borderColor: 'divider' }}>
                            <Moves moves={side} current={current} onSelect={(m) => chess.seek(m)} />
                        </Box>
                    )}
                </Box>
                <Box
                    sx={{
                        fontFamily: BOOK,
                        fontSize: 18,
                        fontVariantNumeric: 'lining-nums',
                        '& .MuiTypography-root': { font: 'inherit', lineHeight: 1.35 },
                    }}
                >
                    <Box component='h2' sx={{ ...headingSx, fontSize: 19, m: 0, mb: 0.25 }}>
                        {KIND_TEXT[solution.kind]}
                        {category && ` · ${category}`}
                    </Box>
                    <Typography sx={{ color: 'text.secondary' }}>
                        {solution.rating}
                        {solution.game && !solution.played && ` · ${solution.game}`}
                        {solution.kind === 'tactical' && solution.id && (
                            <>
                                {' · '}
                                <Link
                                    href={`https://lichess.org/training/${solution.id}`}
                                    target='_blank'
                                    rel='noopener noreferrer'
                                >
                                    Lichess puzzle
                                </Link>
                            </>
                        )}
                    </Typography>
                    {answerSan ? (
                        <Typography>
                            You played{' '}
                            <Link
                                component='button'
                                type='button'
                                color='inherit'
                                sx={{ font: 'inherit', fontWeight: 700, verticalAlign: 'baseline' }}
                                onClick={() => {
                                    chess.seek(null);
                                    chess.move(answer.move);
                                }}
                            >
                                {answerSan}
                            </Link>{' '}
                            in {formatTime(answer.ms)}
                        </Typography>
                    ) : (
                        <Typography>Time ran out</Typography>
                    )}
                </Box>
            </Stack>
        </ChessContext.Provider>
    );
}

/** The game that the puzzle comes from, after the move with which it left the solution, if it did. */
function GameLine({
    fen,
    moves,
    played,
    onSelect,
}: {
    fen: string;
    moves: string[];
    played: DailyMixPlayed;
    onSelect: (move: string) => void;
}) {
    const { game, after, move } = played;
    const san = useMemo(
        () => move && toSan(fen, [...moves.slice(0, after), move])[after],
        [fen, moves, after, move],
    );
    const [, turn, , , , number] = fen.split(' ');
    const ply = 2 * Number(number) - (turn === 'w' ? 2 : 1) + after;
    return (
        <Box sx={{ px: 0.75, pb: 0.5, color: 'text.secondary', lineHeight: 1.4 }}>
            {move && san && (
                <>
                    <Link
                        component='button'
                        type='button'
                        color='text.primary'
                        underline='hover'
                        sx={{ font: 'inherit', verticalAlign: 'baseline' }}
                        onClick={() => onSelect(move)}
                    >
                        {Math.floor(ply / 2) + 1}
                        {ply % 2 ? '… ' : '. '}
                        {san}
                    </Link>{' '}
                </>
            )}
            {/* The year stays on the line of the place. */}
            {game.replace(/ (\d+)$/, '\u00a0$1')}
        </Box>
    );
}

/** A line of moves to click on. */
function Moves({
    moves,
    current,
    onSelect,
    bold,
}: {
    moves: Move[];
    current: Move | null;
    onSelect: (move: Move) => void;
    /** Whether the first move stands out. */
    bold?: boolean;
}) {
    return (
        <Stack direction='row' sx={{ flexWrap: 'wrap', columnGap: 0.5 }}>
            {moves.map((move, i) => (
                <Box
                    key={i}
                    component='button'
                    type='button'
                    onClick={() => onSelect(move)}
                    aria-current={move === current ? 'true' : undefined}
                    sx={{
                        border: 0,
                        borderRadius: 1,
                        px: 0.75,
                        py: 0.5,
                        font: 'inherit',
                        color: 'inherit',
                        cursor: 'pointer',
                        fontWeight: bold && i === 0 ? 700 : 400,
                        bgcolor: move === current ? 'action.selected' : 'transparent',
                        '&:hover': { bgcolor: 'action.hover' },
                    }}
                >
                    {move.color === Color.white
                        ? `${Math.ceil(move.ply / 2)}. `
                        : i === 0 && `${Math.ceil(move.ply / 2)}… `}
                    {move.san}
                </Box>
            ))}
        </Stack>
    );
}
