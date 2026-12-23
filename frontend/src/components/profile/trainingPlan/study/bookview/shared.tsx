import Board, { type BoardApi } from '@/board/Board';
import { ChessContext } from '@/board/pgn/PgnBoard';
import { Chess, Move } from '@jackstenglein/chess';
import { nags } from '@jackstenglein/chess-dojo-common/src/pgn/nag';
import { read as readPieces, write as writePieces } from '@lichess-org/chessground/fen';
import { Box, ButtonBase, Link } from '@mui/material';
import { useTranslations } from 'next-intl';
import { createContext, memo, use, useId, useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

export function moveLabel(move: Move, numbered = true) {
    const annotations = move.nags?.map((nag) => nags[nag]).filter(Boolean) ?? [];
    const before = annotations
        .filter((nag) => nag.prefix)
        .map((nag) => nag.label)
        .join('');
    const after = annotations
        .filter((nag) => !nag.prefix)
        .map((nag) => nag.label)
        .join('');
    const prefix = numbered ? `${Math.ceil(move.ply / 2)}${move.color === 'w' ? '.' : '...'} ` : '';
    return `${prefix}${before}${move.san}${after}`;
}

export function MoveButton({
    move,
    active,
    mainline,
    numbered,
    onClick,
}: {
    move: Move;
    active: boolean;
    mainline: boolean;
    numbered: boolean;
    onClick: (move: Move) => void;
}) {
    return (
        <ButtonBase
            onClick={() => onClick(move)}
            aria-current={active ? 'step' : undefined}
            aria-label={moveLabel(move)}
            data-move={move.uci}
            data-ply={move.ply}
            data-mainline={mainline || undefined}
            sx={{
                px: 0.375,
                borderRadius: 0.75,
                font: 'inherit',
                fontWeight: mainline ? 700 : 600,
                verticalAlign: 'baseline',
                color: active ? 'primary.contrastText' : 'inherit',
                bgcolor: active ? 'primary.main' : undefined,
                '&:hover': { bgcolor: active ? 'primary.main' : 'action.hover' },
                '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main' },
            }}
        >
            {moveLabel(move, numbered)}
        </ButtonBase>
    );
}

export function Position({
    game,
    move,
    diagramFen,
    orientation,
}: {
    game: Chess;
    diagramFen?: string;
    orientation: 'white' | 'black';
    move: Move | null;
}) {
    const t = useTranslations('study.bookView');
    const fen = diagramFen ?? game.fen(move);
    const chess = useMemo(() => {
        if (diagramFen) return undefined;
        const position = new Chess({ fen });
        position.pgn.gameComment = (move ? move.commentDiag : game.pgn.gameComment) ?? {};
        return position;
    }, [diagramFen, fen, game, move]);
    const showLastMove = (board: BoardApi) =>
        board.set({ lastMove: move ? [move.from, move.to] : [] });
    return (
        <Box
            role='img'
            aria-label={
                move
                    ? t('positionAfter', { move: moveLabel(move) })
                    : t(diagramFen ? 'board' : 'startingPosition')
            }
            data-fen={fen}
            sx={{ width: 1, aspectRatio: '1', flexShrink: 0 }}
        >
            <ChessContext.Provider
                value={{ chess, orientation, config: { initKey: `${fen}|${move?.uci ?? ''}` } }}
            >
                <Board
                    onInitialize={showLastMove}
                    config={{
                        orientation,
                        ...(diagramFen && {
                            fen: diagramFen,
                            lastMove: [],
                            turnColor: diagramFen.split(/\s+/)[1] === 'b' ? 'black' : 'white',
                        }),
                        viewOnly: true,
                        movable: { dests: new Map() },
                        animation: { enabled: false },
                    }}
                />
            </ChessContext.Provider>
        </Box>
    );
}

export interface Diagram {
    id: string;
    fen: string;
}

export const DiagramContext = createContext<{
    active?: string;
    show: (diagram: Diagram) => void;
} | null>(null);

function commentDiagramFen(alt: string | undefined, enclosingFen: string) {
    const fen = alt?.trim();
    if (!fen) return enclosingFen;
    const [placement, turn] = fen.split(/\s+/);
    // A composed diagram can omit kings. Only its pieces and side to move are displayed.
    return /^[prnbqk1-8/]+$/i.test(placement) &&
        writePieces(readPieces(placement)) === placement &&
        (!turn || turn === 'w' || turn === 'b')
        ? fen
        : enclosingFen;
}

function DiagramButton({ fen }: { fen: string }) {
    const diagrams = use(DiagramContext);
    const id = useId();
    const t = useTranslations('study.bookView');
    if (!diagrams) return null;
    return (
        <ButtonBase
            aria-current={diagrams.active === id ? 'step' : undefined}
            onClick={() => diagrams.show({ id, fen })}
            sx={{
                px: 0.5,
                borderRadius: 0.5,
                typography: 'caption',
                fontSize: 'calc(var(--book-font-size, 1rem) * 0.75)',
                color: 'primary.main',
                textDecoration: 'underline',
                '&[aria-current]': { bgcolor: 'primary.main', color: 'primary.contrastText' },
                '&.Mui-focusVisible': { outline: '2px solid' },
            }}
        >
            {t('showPosition')}
        </ButtonBase>
    );
}

export const Prose = memo(function Prose({ text, fen }: { text: string; fen: string }) {
    return (
        <Box
            sx={{
                display: 'contents',
                overflowWrap: 'anywhere',
                '& p': { m: 0, whiteSpace: 'pre-line' },
                '& > p:first-child': { display: 'inline' },
                '& p + p': { mt: 1 },
                '& ol, & ul': { my: 0.75, pl: 3 },
                '& blockquote': { my: 0.75, mx: 1, pl: 1.5, borderLeft: 2, borderColor: 'divider' },
                '& pre': { whiteSpace: 'pre-wrap' },
                '& table': { display: 'block', overflowX: 'auto' },
            }}
        >
            <ReactMarkdown
                skipHtml
                remarkPlugins={[remarkGfm]}
                components={{
                    img: ({ src, alt }) =>
                        src === 'fen' ? <DiagramButton fen={commentDiagramFen(alt, fen)} /> : null,
                    a: ({ href, children }) => (
                        <Link href={href} target='_blank' rel='noreferrer'>
                            {children}
                        </Link>
                    ),
                }}
            >
                {text}
            </ReactMarkdown>
        </Box>
    );
});
