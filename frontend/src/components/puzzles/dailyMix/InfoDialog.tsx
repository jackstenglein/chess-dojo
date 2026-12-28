import { Close, InfoOutlined } from '@mui/icons-material';
import { Box, Dialog, IconButton, Stack } from '@mui/material';
import { useMemo, useState } from 'react';
import { MixBoard, squaresOf } from './MixBoard';
import { BOOK, headingSx, INK, RUBRIC, vellumSx } from './oldWorld';

interface Example {
    name: string;
    fen: string;
    best: string;
    /** The best move in notation, and the evaluation after it, by Stockfish. */
    moves: string;
    /** The game it comes from. */
    game?: string;
}

/** One example of each kind of puzzle. None of them is in the pool. */
const TACTICAL: Example[] = [
    {
        name: 'Winning material',
        fen: 'r6k/1p1nN1p1/p2N1q1p/2pP1Q2/P7/3p3P/1P3PPK/8 w - - 4 37',
        best: 'd6f7',
        moves: '37. Nf7+ Qxf7 38. Qxf7 +−',
    },
    {
        name: 'Checkmate',
        fen: '8/pp5Q/1kp4p/3qB1r1/3P4/1P3P1K/P4P1P/2R5 b - - 4 31',
        best: 'd5f3',
        moves: '31… Qxf3+ 32. Bg3 Rh5#',
    },
];
const POSITIONAL: Example[] = [
    {
        name: 'Pawn play',
        fen: 'r5k1/pp2qpbp/2p1n1p1/4p3/2b1PP2/P3B1PP/1PP2RB1/3NQ1K1 w - - 1 21',
        best: 'f4f5',
        moves: '21. f5 ⩲',
        game: 'Sax – Schussler, 1978',
    },
    {
        name: 'Maneuver',
        fen: 'r1bqr1k1/3n1pbp/p2p1np1/3P4/Ppp1P3/5N1P/1PQ2PP1/RNB1RBK1 b - - 1 15',
        best: 'd7c5',
        moves: '15… Nc5 ∓',
        game: 'Taimanov – Petrosian, 1953',
    },
    {
        name: 'Recapture',
        fen: 'r4rk1/pb2qp1p/1pn1pbp1/2p1p3/2PP4/1P3NP1/PBQ2PBP/R2R2K1 w - - 0 16',
        best: 'd4e5',
        moves: '16. dxe5 =',
        game: 'Petrosian – Karpov, 1980',
    },
    {
        name: 'Trades',
        fen: 'r3r1k1/1p3pbp/1nb5/p1p1pP2/P2nP2q/1PNPB2P/1R4B1/2NQ1RK1 w - - 1 23',
        best: 'd1g4',
        moves: '23. Qg4 ±',
        game: 'Shamkovich – Balashov, 1979',
    },
];

/** An icon that opens what the puzzles are like, with examples. */
export function InfoDialog() {
    const [open, setOpen] = useState(false);
    return (
        <>
            <IconButton
                aria-label='About Daily Mix'
                size='small'
                onClick={() => setOpen(true)}
                sx={{ color: 'inherit', alignSelf: 'center' }}
            >
                <InfoOutlined fontSize='small' />
            </IconButton>
            <Dialog
                open={open}
                onClose={() => setOpen(false)}
                aria-labelledby='daily-mix-info'
                maxWidth='sm'
                fullWidth
                slotProps={{
                    paper: {
                        sx: {
                            ...vellumSx,
                            m: { xs: 1.5, sm: 4 },
                            width: { xs: 'calc(100% - 24px)', sm: 1 },
                            maxHeight: { xs: 'calc(100% - 24px)', sm: 'calc(100% - 64px)' },
                            p: { xs: 2, sm: 3 },
                            fontFamily: BOOK,
                            fontWeight: 500,
                            fontSize: 18,
                            lineHeight: 1.3,
                            fontVariantNumeric: 'lining-nums',
                        },
                    },
                }}
            >
                <Stack direction='row' sx={{ alignItems: 'center' }}>
                    <Box
                        component='h2'
                        id='daily-mix-info'
                        sx={{ ...headingSx, m: 0, flexGrow: 1, fontSize: 24 }}
                    >
                        Daily Mix
                    </Box>
                    <IconButton
                        aria-label='Close'
                        edge='end'
                        onClick={() => setOpen(false)}
                        sx={{ color: 'inherit' }}
                    >
                        <Close />
                    </IconButton>
                </Stack>
                <Box component='p' sx={{ m: 0, mt: 0.5 }}>
                    Every puzzle has one clear best move. Half are tactical and half are positional,
                    in random order.
                </Box>
                <Box component='p' sx={{ m: 0, mt: 1 }}>
                    Finish any one set of a day by midnight your time to keep your streak. December
                    27 to January 2 all count until the end of January 2.
                </Box>
                <Examples
                    title='Tactical'
                    text='The best move wins material or leads to checkmate.'
                    examples={TACTICAL}
                />
                <Examples
                    title='Positional'
                    text='The best move is at least half a pawn better than any other.'
                    examples={POSITIONAL}
                />
            </Dialog>
        </>
    );
}

function Examples({ title, text, examples }: { title: string; text: string; examples: Example[] }) {
    return (
        <Box sx={{ mt: 2, pt: 1.5, borderTop: `4px double ${INK}` }}>
            <Box component='h3' sx={{ ...headingSx, m: 0, fontSize: 20 }}>
                {title}
            </Box>
            <Box component='p' sx={{ m: 0, mb: 1.5 }}>
                {text}
            </Box>
            <Box
                sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: { xs: 1.5, sm: 2.5 } }}
            >
                {examples.map((example) => (
                    <ExampleBoard key={example.name} {...example} />
                ))}
            </Box>
        </Box>
    );
}

function ExampleBoard({ name, fen, best, moves, game }: Example) {
    const shapes = useMemo(() => {
        const [orig, dest] = squaresOf(best);
        return [{ orig, dest, brush: 'green' }];
    }, [best]);
    return (
        <Box sx={{ minWidth: 0 }}>
            <Box sx={{ pointerEvents: 'none' }}>
                <MixBoard
                    fen={fen}
                    last={best}
                    orientation={fen.split(' ')[1] === 'w' ? 'white' : 'black'}
                    shapes={shapes}
                />
            </Box>
            <Box sx={{ mt: 0.5, fontWeight: 700 }}>{name}</Box>
            <Box sx={{ fontWeight: 600, color: RUBRIC }}>{moves}</Box>
            {game && <Box sx={{ fontSize: 16, lineHeight: 1.2 }}>{game}</Box>}
        </Box>
    );
}
