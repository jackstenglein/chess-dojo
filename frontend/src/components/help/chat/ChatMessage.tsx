'use client';

import { logger } from '@/logging/logger';
import { Message } from '@jackstenglein/chess-dojo-common/src/chatBot/api';
import CheckIcon from '@mui/icons-material/Check';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import ThumbDownIcon from '@mui/icons-material/ThumbDown';
import ThumbDownOffAltIcon from '@mui/icons-material/ThumbDownOffAlt';
import ThumbUpIcon from '@mui/icons-material/ThumbUp';
import ThumbUpOffAltIcon from '@mui/icons-material/ThumbUpOffAlt';
import { Box, IconButton, Tooltip } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

/**
 * Renders a single message in the chat history with DojoAI.
 * @param message The message to render.
 * @param onFeedback Optional callback invoked when the user rates an assistant reply.
 */
export function ChatMessage({
    message,
    onFeedback,
}: {
    message: Message;
    onFeedback?: (messageId: string, rating: 'up' | 'down') => void;
}) {
    const t = useTranslations('help.chat');
    const isUser = message.role === 'user';
    const [copied, setCopied] = useState(false);

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(message.content);
            setCopied(true);
        } catch (err) {
            logger.error?.('Failed to copy:', err);
        }
    };

    return (
        <Box
            sx={{
                alignSelf: isUser ? 'flex-end' : 'flex-start',
                bgcolor: isUser ? 'info.main' : 'divider',
                color: isUser ? 'info.contrastText' : 'text.primary',
                px: 2,
                py: 1.5,
                borderRadius: 2,
                maxWidth: '80%',
                position: 'relative',
            }}
        >
            {isUser ? (
                message.content
            ) : (
                <>
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown>
                    <Box
                        sx={{
                            display: 'flex',
                            justifyContent: 'flex-end',
                            gap: 0.25,
                            mt: 0.5,
                        }}
                    >
                        {onFeedback && (
                            <>
                                <Tooltip
                                    title={
                                        message.feedback === 'up'
                                            ? t('feedbackThanks')
                                            : t('helpful')
                                    }
                                >
                                    <IconButton
                                        onClick={() => onFeedback(message.id, 'up')}
                                        size='small'
                                        color={message.feedback === 'up' ? 'primary' : 'default'}
                                        aria-label={t('helpful')}
                                    >
                                        {message.feedback === 'up' ? (
                                            <ThumbUpIcon fontSize='inherit' />
                                        ) : (
                                            <ThumbUpOffAltIcon fontSize='inherit' />
                                        )}
                                    </IconButton>
                                </Tooltip>
                                <Tooltip
                                    title={
                                        message.feedback === 'down'
                                            ? t('feedbackThanks')
                                            : t('notHelpful')
                                    }
                                >
                                    <IconButton
                                        onClick={() => onFeedback(message.id, 'down')}
                                        size='small'
                                        color={message.feedback === 'down' ? 'error' : 'default'}
                                        aria-label={t('notHelpful')}
                                    >
                                        {message.feedback === 'down' ? (
                                            <ThumbDownIcon fontSize='inherit' />
                                        ) : (
                                            <ThumbDownOffAltIcon fontSize='inherit' />
                                        )}
                                    </IconButton>
                                </Tooltip>
                            </>
                        )}
                        <Tooltip title={copied ? t('copied') : t('copyToClipboard')}>
                            <IconButton onClick={handleCopy} size='small'>
                                {copied ? (
                                    <CheckIcon fontSize='inherit' />
                                ) : (
                                    <ContentCopyIcon fontSize='inherit' />
                                )}
                            </IconButton>
                        </Tooltip>
                    </Box>
                </>
            )}
        </Box>
    );
}
