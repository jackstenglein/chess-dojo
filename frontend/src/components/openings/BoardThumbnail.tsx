'use client';

import '@/board/board.css';
import { getBoardSx, getPieceSx } from '@/board/boardThemes';
import {
    BoardStyle,
    BoardStyleKey,
    PieceStyle,
    PieceStyleKey,
} from '@/board/pgn/boardTools/underboard/settings/ViewerSettings';
import { Chessground } from '@lichess-org/chessground';
import { Api } from '@lichess-org/chessground/api';
import { Box } from '@mui/material';
import { useEffect, useRef } from 'react';
import { useLocalStorage } from 'usehooks-ts';

interface BoardThumbnailProps {
    fen: string;
    orientation: 'white' | 'black';
    /** Square size in CSS units. Defaults to filling the parent's width. */
    size?: number | string | { xs?: number | string; sm?: number | string };
}

/**
 * A small static (not interactive) board in the visitor's own board and piece theme, with no
 * coordinates.
 */
export default function BoardThumbnail({ fen, orientation, size }: BoardThumbnailProps) {
    const ref = useRef<HTMLDivElement>(null);
    const board = useRef<Api>(undefined);
    const [boardStyle] = useLocalStorage<BoardStyle>(BoardStyleKey, BoardStyle.Standard);
    const [pieceStyle] = useLocalStorage<PieceStyle>(PieceStyleKey, PieceStyle.Standard);

    useEffect(() => {
        if (!ref.current) {
            return;
        }
        const api = Chessground(ref.current, {
            fen,
            orientation,
            coordinates: false,
            viewOnly: true,
            animation: { enabled: false },
            addDimensionsCssVarsTo: ref.current,
        });
        board.current = api;
        return () => {
            api.destroy();
            board.current = undefined;
        };
        // The position is kept up to date by the effect below.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        board.current?.set({ fen, orientation });
    }, [fen, orientation]);

    return (
        <Box
            data-testid='board-thumbnail'
            sx={{
                width: size ?? 1,
                aspectRatio: '1 / 1',
                flexShrink: 0,
                alignSelf: 'flex-start',
                borderRadius: 1,
                overflow: 'hidden',
                boxShadow: 1,
                pointerEvents: 'none',
                ...getPieceSx(pieceStyle),
                ...getBoardSx(boardStyle),
            }}
        >
            <div ref={ref} style={{ width: '100%', height: '100%', position: 'relative' }} />
        </Box>
    );
}
