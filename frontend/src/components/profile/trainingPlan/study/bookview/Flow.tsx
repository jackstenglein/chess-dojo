import { Chess, Move } from '@jackstenglein/chess';
import { Box, Typography, type Theme } from '@mui/material';
import { useTranslations } from 'next-intl';
import { Fragment } from 'react';
import { MoveButton, Prose } from './shared';

interface FlowProps {
    game: Chess;
    current: Move | null;
    select: (move: Move) => void;
}

function bookFont(variant: 'body1' | 'body2' | 'subtitle2') {
    return (theme: Theme) =>
        `var(--book-font, ${theme.typography[variant].fontFamily ?? 'inherit'})`;
}

function words(text?: string) {
    return text?.replaceAll('[#]', '').trim();
}

function passages(line: Move[]) {
    const paragraphs: Move[][] = [];
    let run: Move[] = [];
    for (const move of line) {
        if (words(move.commentMove) && run.length) {
            paragraphs.push(run);
            run = [];
        }
        run.push(move);
        if (words(move.commentAfter) || move.variations.length) {
            paragraphs.push(run);
            run = [];
        }
    }
    if (run.length) paragraphs.push(run);
    return paragraphs;
}

function Line({
    moves,
    depth,
    current,
    select,
}: Omit<FlowProps, 'game'> & { moves: Move[]; depth: number }) {
    const t = useTranslations('study.bookView');
    return passages(moves).map((run) => {
        const first = run[0];
        const last = run[run.length - 1];
        const before = words(first.commentMove);
        const after = words(last.commentAfter);
        const lineStarts = depth > 0 && first === moves[0];
        const gameResumes = depth === 0 && Boolean(first.previous?.variations.length);
        return (
            <Box key={first.ply} sx={{ '& + &': { mt: depth === 0 ? 1.5 : 0.75 } }}>
                {(lineStarts || gameResumes) && (
                    <Typography
                        component='span'
                        variant='caption'
                        sx={{
                            color: 'text.secondary',
                            fontSize: 'calc(var(--book-font-size, 1rem) * 0.75)',
                            fontWeight: 600,
                            mr: 0.75,
                        }}
                    >
                        {lineStarts ? t('variation') : t('gameLine')}
                    </Typography>
                )}
                {before && <Prose text={before} fen={first.fen} />}{' '}
                {run.map((move, index) => (
                    <Fragment key={move.ply}>
                        <MoveButton
                            move={move}
                            active={move === current}
                            mainline={depth === 0}
                            numbered={index === 0 || move.color === 'w'}
                            onClick={select}
                        />{' '}
                    </Fragment>
                ))}
                {after && <Prose text={after} fen={last.fen} />}
                {last.variations.map((variation, index) => (
                    <Box
                        key={index}
                        role='group'
                        aria-label={t('variation')}
                        sx={{
                            my: 1,
                            pl: depth < 2 ? { xs: 1.25, sm: 2 } : 0.5,
                            borderLeft: 2,
                            borderColor: 'divider',
                            typography: 'body2',
                            fontFamily: bookFont('body2'),
                            fontSize: 'calc(var(--book-font-size, 1rem) * 0.875)',
                            lineHeight: 'var(--book-leading, 1.7)',
                            color: 'text.secondary',
                        }}
                    >
                        <Line
                            moves={variation}
                            depth={depth + 1}
                            current={current}
                            select={select}
                        />
                    </Box>
                ))}
            </Box>
        );
    });
}

export function Flow({ game, current, select }: FlowProps) {
    const intro = words(game.pgn.gameComment.comment);
    const result = game.pgn.renderResult();
    return (
        <Box
            component='article'
            sx={{
                minWidth: 0,
                typography: 'body1',
                fontFamily: bookFont('body1'),
                fontSize: 'var(--book-font-size, 1rem)',
                lineHeight: 'var(--book-leading, 1.75)',
                maxWidth: 'var(--book-width, none)',
                mx: 'auto',
            }}
        >
            {intro && (
                <Box sx={{ mb: 2 }}>
                    <Prose text={intro} fen={game.setUpFen()} />
                </Box>
            )}
            <Line moves={game.history()} depth={0} current={current} select={select} />
            {result !== '*' && (
                <Typography
                    component='div'
                    variant='subtitle2'
                    sx={{ mt: 1.5, fontFamily: bookFont('subtitle2'), fontSize: '0.875em' }}
                >
                    {result}
                </Typography>
            )}
        </Box>
    );
}
