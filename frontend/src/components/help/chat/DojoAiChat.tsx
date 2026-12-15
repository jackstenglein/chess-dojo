'use client';

import { getChatHistory, sendChatFeedback, sendMessage } from '@/api/chatBotApi';
import { useAuth } from '@/auth/Auth';
import { ChatInput } from '@/components/help/chat/ChatInput';
import { ChatMessage } from '@/components/help/chat/ChatMessage';
import LoadingPage from '@/loading/LoadingPage';
import { logger } from '@/logging/logger';
import { Message } from '@jackstenglein/chess-dojo-common/src/chatBot/api';
import { Box, Button, CircularProgress, Container, Typography } from '@mui/material';
import axios from 'axios';
import { Filter } from 'bad-words';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';

/**
 * Renders the DojoAI assistant chat interface, either as the full page or in compact drawer mode.
 * @param compact Whether to render in compact drawer mode.
 */
export function DojoAiChat({ compact = false }: { compact?: boolean }) {
    const t = useTranslations('help.chat');
    const [messages, setMessages] = useState<Message[]>([]);
    const [isThinking, setIsThinking] = useState(false);
    const [isLoadingHistory, setIsLoadingHistory] = useState(true);
    const messagesEndRef = useRef<HTMLDivElement | null>(null);
    const [anonId] = useState(() => uuidv4());
    const { user } = useAuth();

    const isAuthenticated = Boolean(user);
    const threadId = isAuthenticated ? 'default' : anonId;

    const SIGNED_IN_QUESTIONS = [
        t('signedInQuestion0'),
        t('signedInQuestion1'),
        t('signedInQuestion2'),
    ];
    const SIGNED_OUT_QUESTIONS = [
        t('signedOutQuestion0'),
        t('signedOutQuestion1'),
        t('signedOutQuestion2'),
    ];

    useEffect(() => {
        let cancelled = false;
        const fetchHistory = async () => {
            if (!isAuthenticated) {
                if (!cancelled) {
                    setIsLoadingHistory(false);
                }
                return;
            }
            try {
                const res = await getChatHistory(threadId, true);
                if (!cancelled) {
                    setMessages(res.data.messages);
                }
            } catch (err) {
                logger.error?.('[DojoAiChat] Failed to fetch history:', err);
            } finally {
                if (!cancelled) {
                    setIsLoadingHistory(false);
                }
            }
        };

        void fetchHistory();
        return () => {
            cancelled = true;
        };
    }, [isAuthenticated, threadId]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages, isThinking]);

    const handleSend = async (text: string) => {
        setMessages((prev) => [
            ...prev,
            {
                id: uuidv4(),
                role: 'user',
                content: text,
                createdAt: new Date().toISOString(),
            },
        ]);

        if (new Filter().isProfane(text)) {
            setMessages((prev) => [
                ...prev,
                {
                    id: uuidv4(),
                    role: 'assistant',
                    content: t('profanityWarning'),
                    createdAt: new Date().toISOString(),
                },
            ]);
            return;
        }

        setIsThinking(true);

        try {
            const res = await sendMessage({ message: text, threadId }, isAuthenticated);
            setMessages((prev) => [
                ...prev,
                {
                    id: res.data.messageId ?? uuidv4(),
                    role: 'assistant',
                    content: res.data.text,
                    createdAt: new Date().toISOString(),
                },
            ]);
        } catch (err) {
            logger.error?.('[DojoAiChat] Send message failed:', err);
            const isRateLimited = axios.isAxiosError(err) && err.response?.status === 429;
            setMessages((prev) => [
                ...prev,
                {
                    id: uuidv4(),
                    role: 'assistant',
                    content: isRateLimited ? t('rateLimitError') : t('errorMessage'),
                    createdAt: new Date().toISOString(),
                },
            ]);
        } finally {
            setIsThinking(false);
        }
    };

    const handleFeedback = (messageId: string, rating: 'up' | 'down') => {
        setMessages((prev) =>
            prev.map((m) => (m.id === messageId ? { ...m, feedback: rating } : m)),
        );
        void sendChatFeedback({ messageId, threadId, rating }, isAuthenticated).catch(
            (err: unknown) => {
                logger.error?.('[DojoAiChat] Feedback failed:', err);
            },
        );
    };

    if (isLoadingHistory) {
        if (compact) {
            return (
                <Box
                    sx={{
                        display: 'flex',
                        justifyContent: 'center',
                        alignItems: 'center',
                        flex: 1,
                        p: 4,
                    }}
                >
                    <CircularProgress />
                </Box>
            );
        }
        return <LoadingPage />;
    }

    const suggestedQuestions = user ? SIGNED_IN_QUESTIONS : SIGNED_OUT_QUESTIONS;

    const messageList = (
        <Box
            sx={{
                display: 'flex',
                flexDirection: 'column',
                gap: compact ? 2 : 2.5,
            }}
        >
            {messages.length === 0 && (
                <Box
                    sx={{
                        p: compact ? 1 : 3,
                        pb: 0,
                        display: 'flex',
                        gap: 1.5,
                        flexWrap: 'wrap',
                        justifyContent: 'center',
                    }}
                >
                    {suggestedQuestions.map((question) => (
                        <Button
                            key={question}
                            variant='outlined'
                            size={compact ? 'small' : 'medium'}
                            onClick={() => handleSend(question)}
                            sx={{ borderRadius: 5, px: compact ? 2 : 3, textTransform: 'none' }}
                        >
                            {question}
                        </Button>
                    ))}
                </Box>
            )}

            {messages.map((msg) => (
                <ChatMessage key={msg.id} message={msg} onFeedback={handleFeedback} />
            ))}

            {isThinking && (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, pl: 1 }}>
                    <CircularProgress size={16} thickness={5} />
                    <Typography
                        variant='body2'
                        sx={{
                            color: 'text.secondary',
                        }}
                    >
                        {t('thinking')}
                    </Typography>
                </Box>
            )}

            <div ref={messagesEndRef} />
        </Box>
    );

    if (compact) {
        return (
            <Box
                sx={{
                    display: 'flex',
                    flexDirection: 'column',
                    flex: 1,
                    minHeight: 0,
                    overflow: 'hidden',
                }}
            >
                <Box sx={{ flex: 1, overflowY: 'auto', px: 2, py: 1.5 }}>
                    <Typography
                        variant='caption'
                        sx={{
                            display: 'block',
                            color: 'text.secondary',
                            textAlign: 'center',
                            mb: 2,
                        }}
                    >
                        ⚠️ {t('betaWarning')}
                    </Typography>
                    {messageList}
                </Box>
                <Box sx={{ px: 1.5, borderTop: 1, borderColor: 'divider' }}>
                    <ChatInput onSend={handleSend} />
                </Box>
            </Box>
        );
    }

    return (
        <Box
            sx={{
                display: 'flex',
                flexDirection: 'column',
            }}
        >
            <Container
                maxWidth='md'
                sx={{
                    display: 'flex',
                    flexDirection: 'column',
                    py: 2,
                }}
            >
                <Typography
                    variant='h4'
                    sx={{
                        textAlign: 'center',
                        mb: 2,
                    }}
                >
                    {t('title')}
                </Typography>
                <Typography
                    variant='body2'
                    sx={{
                        color: 'text.secondary',
                        textAlign: 'center',
                        mb: 4,
                        maxWidth: 'sm',
                        alignSelf: 'center',
                    }}
                >
                    ⚠️ {t('betaWarning')}
                </Typography>

                {messageList}

                <Box sx={{ pt: 1.5, pb: 2 }}>
                    <ChatInput onSend={handleSend} />
                </Box>
            </Container>
        </Box>
    );
}
