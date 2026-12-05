'use client';

import { DefaultUnderboardTab } from '@/board/pgn/boardTools/underboard/underboardTabs';
import PgnBoard from '@/board/pgn/PgnBoard';
import { GameContext } from '@/context/useGame';
import { Chess } from '@jackstenglein/chess';
import { AppBar, Box, Button, Dialog, Stack, Toolbar, Typography } from '@mui/material';
import { useMemo } from 'react';

/** A puzzle the Tactics Forger asks to analyse: Lichess format (FEN before their move, UCI moves). */
export interface ForgerAnalysis {
    fen: string;
    moves: string[];
    orientation?: 'white' | 'black';
    title?: string;
}

/** Builds a PGN from the puzzle's start and its solution moves, stopping at any move that doesn't fit. */
function puzzlePgn({ fen, moves }: ForgerAnalysis): string {
    const chess = new Chess({ fen });
    for (const uci of moves) {
        try {
            if (!chess.move(uci)) break; // the library takes UCI strings
        } catch {
            break;
        }
    }
    return chess.renderPgn();
}

/** Where the puzzle opens in its own tab: the analysis page, with the puzzle in the query. */
export function forgerAnalysisUrl(a: ForgerAnalysis): string {
    const q = new URLSearchParams({ fen: a.fen, moves: a.moves.join(' ') });
    if (a.orientation) q.set('orientation', a.orientation);
    if (a.title) q.set('title', a.title);
    return `/tactics-forger/analysis?${q.toString()}`;
}

/** The puzzle from the analysis page's query, or null if it has no position. */
export function parseForgerAnalysis(q: URLSearchParams): ForgerAnalysis | null {
    const fen = q.get('fen');
    if (!fen) return null;
    const o = q.get('orientation');
    return {
        fen,
        moves: (q.get('moves') ?? '').split(' ').filter(Boolean),
        orientation: o === 'black' ? 'black' : 'white',
        title: q.get('title') ?? undefined,
    };
}

/** The site's analysis board (with Stockfish) for one puzzle and its solution. */
export function ForgerAnalysisBoard({ analysis }: { analysis: ForgerAnalysis }) {
    const pgn = useMemo(() => puzzlePgn(analysis), [analysis]);
    return (
        <GameContext.Provider value={{ isOwner: true }}>
            <PgnBoard
                pgn={pgn}
                showPlayerHeaders={false}
                startOrientation={analysis.orientation ?? 'white'}
                underboardTabs={[DefaultUnderboardTab.Explorer, DefaultUnderboardTab.Settings]}
                rightTabs={[DefaultUnderboardTab.PgnText]}
                initialRightTab={DefaultUnderboardTab.PgnText}
                tabStorageKeyPrefix='tactics-forger-analysis'
                allowMoveDeletion
                disableNullMoves={false}
            />
        </GameContext.Provider>
    );
}

/**
 * The analysis board over the Tactics Forger, used when the browser blocks the new tab. The frame stays mounted underneath, so closing it returns the player to their set.
 */
export function ForgerAnalysisDialog({
    analysis,
    onClose,
}: {
    analysis: ForgerAnalysis;
    onClose: () => void;
}) {
    return (
        <Dialog open fullScreen onClose={onClose}>
            <AppBar
                position='static'
                color='default'
                elevation={0}
                sx={{ borderBottom: 1, borderColor: 'divider' }}
            >
                <Toolbar sx={{ gap: 2 }}>
                    <Typography noWrap sx={{ flexGrow: 1, minWidth: 0, fontWeight: 'bold' }}>
                        {analysis.title ?? 'Puzzle analysis'}
                    </Typography>
                    <Button
                        variant='contained'
                        onClick={onClose}
                        sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}
                    >
                        Back
                        <Box component='span' sx={{ display: { xs: 'none', sm: 'inline' } }}>
                            &nbsp;to the Forger
                        </Box>
                    </Button>
                </Toolbar>
            </AppBar>
            <Stack sx={{ p: 2, flexGrow: 1, minHeight: 0, overflow: 'auto' }}>
                <ForgerAnalysisBoard analysis={analysis} />
            </Stack>
        </Dialog>
    );
}
