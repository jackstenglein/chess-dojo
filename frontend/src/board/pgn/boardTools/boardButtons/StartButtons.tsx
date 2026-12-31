import { exportBlocked } from '@/components/profile/trainingPlan/study/copies';
import useGame from '@/context/useGame';
import { stripLocalePrefixFromUrl } from '@/i18n/locales';
import { Check, ContentPaste } from '@mui/icons-material';
import { IconButton, Menu, MenuItem, Stack, Tooltip } from '@mui/material';
import { useTranslations } from 'next-intl';
import React, { useState } from 'react';

import { useChess } from '../../PgnBoard';

const StartButtons = () => {
    const t = useTranslations('analysisBoard.boardButtons');
    const { chess, config } = useChess();
    const { game } = useGame();
    const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
    const [copied, setCopied] = useState('');

    const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
        setAnchorEl(event.currentTarget);
    };

    const handleClose = () => {
        setAnchorEl(null);
    };

    const onCopy = (name: string) => {
        setCopied(name);
        handleClose();
        setTimeout(() => {
            setCopied('');
        }, 2500);
    };

    const onCopyUrl = async () => {
        const url = new URL(window.location.href);
        const fen = chess?.fen();
        if (fen) {
            url.searchParams.set('fen', fen);
        }
        await navigator.clipboard.writeText(stripLocalePrefixFromUrl(url.href));
        onCopy('url');
    };

    const onCopyFen = async () => {
        await navigator.clipboard.writeText(chess?.fen() || '');
        onCopy('fen');
    };

    const onCopyPGN = async () => {
        await navigator.clipboard.writeText(chess?.renderPgn() || '');
        onCopy('pgn');
    };

    return (
        <Stack direction='row'>
            <Tooltip title={t('copy')}>
                <IconButton onClick={handleClick}>
                    {copied ? (
                        <Check sx={{ color: 'text.secondary' }} />
                    ) : (
                        <ContentPaste sx={{ color: 'text.secondary' }} />
                    )}
                </IconButton>
            </Tooltip>

            <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={handleClose}>
                <MenuItem onClick={onCopyUrl}>{t('copyUrl')}</MenuItem>
                <MenuItem onClick={onCopyFen}>{t('copyFen')}</MenuItem>
                {!config?.disableGameCopy && !exportBlocked(config, game?.headers) && (
                    <MenuItem onClick={onCopyPGN}>{t('copyPgn')}</MenuItem>
                )}
            </Menu>
        </Stack>
    );
};

export default StartButtons;
