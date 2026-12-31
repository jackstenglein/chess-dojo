import { useReconcile } from '@/board/Board';
import { BlockBoardKeyboardShortcuts } from '@/board/pgn/PgnBoard';
import { useUndoDelete } from '@/board/pgn/UndoDelete';
import { Chess, Move } from '@jackstenglein/chess';
import { DeleteOutlined } from '@mui/icons-material';
import {
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
    ListItemIcon,
    ListItemText,
    Menu,
    MenuItem,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { moveLabel } from '../bookview/shared';
import { deleteAlternative, movesAfter } from './lessonQuestion';

/** Mount to open the context menu. Confirm before deleting a variation. */
export function VariationMenu({
    chess,
    expected,
    variation,
    anchor,
    onClose,
    onDeleted,
}: {
    chess: Chess;
    expected: Move;
    variation: Move;
    anchor: HTMLElement;
    onClose: () => void;
    onDeleted: () => void;
}) {
    const t = useTranslations('study.edit.steps');
    const tManage = useTranslations('study.manage');
    const reconcile = useReconcile();
    const { onMovesDeleted } = useUndoDelete();
    const [confirming, setConfirming] = useState(false);
    const bodyId = useId();
    const move = moveLabel(variation);
    const later = movesAfter(variation);

    const confirm = () => {
        const pgn = chess.renderPgn();
        if (!deleteAlternative(chess, expected, variation)) {
            onClose();
            return;
        }
        reconcile();
        onMovesDeleted({ moves: later + 1, pgn });
        onDeleted();
    };

    if (confirming) {
        return (
            <Dialog
                open
                onClose={onClose}
                className={BlockBoardKeyboardShortcuts}
                // The board listens for keys on the window.
                onKeyDown={(event) => event.stopPropagation()}
                aria-describedby={bodyId}
            >
                <DialogTitle>{t('deleteVariationTitle', { move })}</DialogTitle>
                <DialogContent>
                    <DialogContentText id={bodyId}>
                        {later
                            ? t('deleteVariationLine', { count: later })
                            : t('deleteVariationMove')}
                    </DialogContentText>
                </DialogContent>
                <DialogActions>
                    <Button onClick={onClose}>{tManage('cancel')}</Button>
                    <Button color='error' variant='contained' onClick={confirm}>
                        {t('deleteVariation')}
                    </Button>
                </DialogActions>
            </Dialog>
        );
    }
    return (
        <Menu
            open
            anchorEl={anchor}
            onClose={onClose}
            className={BlockBoardKeyboardShortcuts}
            onKeyDown={(event) => event.stopPropagation()}
            slotProps={{
                root: {
                    onContextMenu: (event: React.MouseEvent) => {
                        event.preventDefault();
                        // The key that opened the menu can send this event to the focused item.
                        const inMenu =
                            event.target instanceof Element &&
                            event.target.closest('[role="menu"]');
                        if (!inMenu) onClose();
                    },
                },
                list: { 'aria-label': t('variationActions', { move }) },
            }}
        >
            <MenuItem
                onClick={() => setConfirming(true)}
                sx={{ '@media (pointer: coarse)': { minHeight: 44 } }}
            >
                <ListItemIcon>
                    <DeleteOutlined fontSize='small' />
                </ListItemIcon>
                <ListItemText>{t('deleteVariation')}</ListItemText>
            </MenuItem>
        </Menu>
    );
}
