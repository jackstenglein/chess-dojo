import {
    isSuggestedVariation,
    isUnsavedVariation,
    isVariationSuggestor,
} from '@/board/pgn/boardTools/underboard/comments/suggestVariation';
import { MoveButtonSlotProps } from '@/board/pgn/pgnText/MoveButton';
import { useOpeningDeviationContext } from '@/components/openings/OpeningDeviationContext';
import OutOfBookMoveIcon from '@/components/openings/OutOfBookMoveIcon';
import Avatar from '@/profile/Avatar';
import { StockfishIcon } from '@/style/ChessIcons';
import { Move } from '@jackstenglein/chess';
import { Cloud, Warning } from '@mui/icons-material';
import { Stack, Tooltip } from '@mui/material';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

export const GameMoveButtonExtras = ({
    move,
    slotProps,
}: {
    move: Move;
    slotProps?: MoveButtonSlotProps;
}) => {
    const t = useTranslations('games.moveExtras');
    const deviation = useOpeningDeviationContext();
    const outOfBook =
        deviation?.ply === move.ply ? <OutOfBookMoveIcon deviation={deviation} /> : null;

    const withOutOfBook = (node: ReactNode) => {
        if (!outOfBook && !node) {
            return null;
        }
        if (!outOfBook) {
            return node;
        }
        if (!node) {
            return outOfBook;
        }
        return (
            <Stack direction='row' component='span' sx={{ alignItems: 'center' }}>
                {outOfBook}
                {node}
            </Stack>
        );
    };

    if (isSuggestedVariation(move)) {
        const comment = move?.commentDiag?.dojoComment || '';
        const firstComma = comment.indexOf(',');
        const lastComma = comment.lastIndexOf(',');
        const username = comment.slice(0, firstComma);
        const unsaved = isUnsavedVariation(move);

        if (
            isVariationSuggestor(username, move.previous) &&
            isUnsavedVariation(move.previous) === unsaved
        ) {
            return withOutOfBook(null);
        }

        if (unsaved) {
            return withOutOfBook(
                <Tooltip title={t('unsavedVariation')}>
                    <Warning fontSize='small' sx={{ ml: 0.5 }} color='error' />
                </Tooltip>,
            );
        }

        if (!slotProps?.hideSuggestedVariationOwner) {
            const displayName = comment.slice(firstComma + 1, lastComma);
            return withOutOfBook(
                <Tooltip title={t('suggestedBy', { displayName })}>
                    <span>
                        <Avatar
                            username={username}
                            displayName={displayName}
                            size={24}
                            sx={{ ml: 0.5 }}
                        />
                    </span>
                </Tooltip>,
            );
        }
    }

    const engine = move.commentDiag?.dojoEngine;
    const prevEngine = move.previous?.commentDiag?.dojoEngine;

    if (engine && engine !== prevEngine) {
        if (engine === 'CloudDB') {
            return withOutOfBook(
                <Tooltip title='This line was found with the Cloud Database.'>
                    <Cloud fontSize='small' sx={{ ml: 0.5 }} color='inherit' />
                </Tooltip>,
            );
        }

        return withOutOfBook(
            <Tooltip title={t('engineLine')}>
                <StockfishIcon fontSize='small' sx={{ ml: 0.5 }} color='error' />
            </Tooltip>,
        );
    }

    return withOutOfBook(null);
};
