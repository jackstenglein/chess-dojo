import { Chess, renderVariation } from '@jackstenglein/chess';
import { Button, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { readerTextSx } from './ReaderTextSettings';
import { SolveStatus } from './SolveBoard';

export type SolveReview =
    { kind: 'read'; open: () => void } | { kind: 'inline'; pgn: string; giveUp: () => void };

export interface SolveCardProps {
    memorize: boolean;
    status: SolveStatus;
    review: SolveReview;
}

/** Show the prompt, feedback on the last move or the solved state. */
export function SolveCard({ memorize, status, review }: SolveCardProps) {
    const t = useTranslations('study.solve');
    const explorer = useTranslations('analysisBoard.explorer');
    const prompt = useTranslations(memorize ? 'study.memorize' : 'study.solve');

    const [line, setLine] = useState<string>();
    const toMoveLabel = (toMove: 'white' | 'black') => (
        <Typography variant='subtitle2'>
            {toMove === 'white' ? t('whiteToMove') : t('blackToMove')}
        </Typography>
    );
    const finished = status.kind === 'complete' || status.kind === 'givenUp';
    const giveUp = review.kind === 'inline' && !finished;
    const onAction = () => {
        if (review.kind === 'read') {
            review.open();
        } else if (giveUp) {
            review.giveUp();
        } else {
            const chess = new Chess({ pgn: review.pgn });
            setLine(
                renderVariation(chess.history(), {
                    skipComments: true,
                    skipVariations: true,
                    skipNags: true,
                    skipClocks: true,
                    skipDrawables: true,
                }),
            );
        }
    };

    return (
        <Stack
            data-testid='study-solve-card'
            data-status={status.kind}
            sx={{
                px: 1.5,
                py: 1,
                gap: 1,
                flexGrow: 1,
                overflowY: 'auto',
                overflowWrap: 'anywhere',
                ...readerTextSx,
            }}
        >
            {status.kind === 'empty' && (
                <Typography variant='body2'>{explorer('noMovesPlayed')}</Typography>
            )}
            {(status.kind === 'prompt' || status.kind === 'freePlay') && (
                <>
                    {status.toMove && toMoveLabel(status.toMove)}
                    <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                        {status.kind === 'freePlay'
                            ? t('freePlay')
                            : prompt(review.kind === 'inline' ? 'restrictedPrompt' : 'prompt')}
                    </Typography>
                </>
            )}
            {status.kind === 'wrong' && (
                <>
                    {toMoveLabel(status.toMove)}
                    <Typography variant='body2'>{status.feedback ?? t('wrong')}</Typography>
                </>
            )}
            {status.kind === 'correct' && (
                <Typography variant='subtitle2'>{t('correct')}</Typography>
            )}
            {status.kind === 'givenUp' && (
                <Typography variant='subtitle2'>{t('givenUp')}</Typography>
            )}
            {status.kind === 'complete' && (
                <Typography variant='subtitle2'>{t('solved')}</Typography>
            )}
            {line !== undefined ? (
                <Typography variant='body2'>{line}</Typography>
            ) : (
                (status.kind === 'prompt' ||
                    status.kind === 'wrong' ||
                    (review.kind === 'inline' && finished)) && (
                    <Button
                        size='small'
                        onClick={onAction}
                        data-testid={giveUp ? 'study-give-up' : 'study-show-solution'}
                        sx={{ alignSelf: 'flex-start' }}
                    >
                        {giveUp ? t('giveUp') : t('showSolution')}
                    </Button>
                )
            )}
        </Stack>
    );
}
