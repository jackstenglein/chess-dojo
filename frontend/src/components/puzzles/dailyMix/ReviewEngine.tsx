import { useChess } from '@/board/pgn/PgnBoard';
import LineEvaluation from '@/board/pgn/pgnText/engine/LineEval';
import {
    ENGINE_LINE_COUNT,
    EngineName,
    engines,
    LineEval,
    PositionEval,
} from '@/stockfish/engine/engine';
import { useEval } from '@/stockfish/hooks/useEval';
import { Box, FormControlLabel, List, Stack, Switch, Typography } from '@mui/material';
import { ReactNode } from 'react';
import { useLocalStorage } from 'usehooks-ts';

/** The small engine. It is under 2 MB, so it also starts fast on a phone. */
const ENGINE = engines.find((e) => e.name === EngineName.Stockfish19Lite) ?? engines[0];

/** The height of one engine line. */
const LINE_HEIGHT = 33;

/**
 * Stockfish on the position on the board. A click on a move of its lines plays it.
 * @param controls Shown beside the switch.
 */
export function ReviewEngine({ controls }: { controls: ReactNode }) {
    const { chess } = useChess();
    const [enabled, setEnabled] = useLocalStorage('daily-mix-engine', true);
    const [lineCount] = useLocalStorage<number>(ENGINE_LINE_COUNT.Key, ENGINE_LINE_COUNT.Default);
    const over = chess?.isGameOver();
    const evaluation = useEval(enabled && !over, ENGINE.name);
    const count = Math.max(1, lineCount);

    return (
        <Box>
            <Stack
                direction='row'
                sx={{
                    alignItems: 'center',
                    // Room for everything on the smallest phones.
                    '@media (max-width: 359px)': { '& .MuiIconButton-root': { px: 0.25 } },
                }}
            >
                {controls}
                <FormControlLabel
                    control={
                        <Switch
                            size='small'
                            checked={enabled}
                            onChange={(_, on) => setEnabled(on)}
                        />
                    }
                    label='Stockfish'
                    labelPlacement='start'
                    sx={{ ml: 'auto', mr: 0, gap: 0.5 }}
                    slotProps={{ typography: { variant: 'body2' } }}
                />
            </Stack>
            {enabled && (
                // It keeps its height, so that nothing below it jumps.
                <Box sx={{ minHeight: count * LINE_HEIGHT }}>
                    {over ? (
                        <Typography sx={{ py: 0.5 }}>
                            {chess?.isCheckmate() ? 'Checkmate' : 'Draw'}
                        </Typography>
                    ) : (
                        <List disablePadding aria-label='Stockfish'>
                            {linesOf(evaluation, count).map((line, i) => (
                                <LineEvaluation key={i} engineInfo={ENGINE} line={line} enabled />
                            ))}
                        </List>
                    )}
                </Box>
            )}
        </Box>
    );
}

/** The engine's lines, or empty ones to wait for them. */
function linesOf(evaluation: PositionEval | undefined, count: number): LineEval[] {
    if (evaluation?.lines.length) return evaluation.lines.slice(0, count);
    return Array.from({ length: count }, (_, i) => ({ fen: '', pv: [], depth: 0, multiPv: i + 1 }));
}
