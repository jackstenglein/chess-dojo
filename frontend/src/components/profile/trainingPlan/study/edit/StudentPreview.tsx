import PgnErrorBoundary from '@/games/view/PgnErrorBoundary';
import { ArrowBack } from '@mui/icons-material';
import { Box, Button, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { Side } from '../courseEditor';
import { LessonBoard } from '../LessonBoard';
import { LessonCard } from '../LessonCard';
import { readerTextStyle, useAlwaysShowHints, useReaderTextSize } from '../ReaderTextSettings';
import type { StudyBoard } from '../useStudy';

const recordNothing = () => undefined;

/** Plays the chapter on its own copy of the game, so it changes neither the PGN nor progress. */
export function StudentPreview({
    pgn,
    side,
    onClose,
}: {
    pgn: string;
    side: Side;
    onClose: () => void;
}) {
    const t = useTranslations('study.edit.steps');
    const text = useReaderTextSize();
    const [alwaysShowHints] = useAlwaysShowHints();
    const titleId = useId();
    const [board] = useState<StudyBoard>(() => ({
        key: 'student-preview',
        pgn,
        latestPgn: () => pgn,
        mode: { kind: 'lesson' },
        chapterMode: 'lesson',
        orientation: side,
        context: {},
        disableExport: true,
    }));
    const back = (
        <Button
            variant='contained'
            disableElevation
            startIcon={<ArrowBack />}
            onClick={onClose}
            sx={{
                // Fills the row when it wraps below the text.
                flex: '1 0 auto',
                minHeight: 44,
                color: '#281600',
                bgcolor: '#ffb552',
                fontWeight: 600,
                textTransform: 'none',
                '&:hover': { bgcolor: '#ffc578' },
            }}
        >
            {t('backToEditing')}
        </Button>
    );
    return (
        <PgnErrorBoundary pgn={pgn} fallbackActions={back}>
            <LessonBoard
                board={board}
                onComplete={recordNothing}
                panel={({ state, send }) => (
                    <>
                        <Stack
                            sx={{ flexGrow: 1, minHeight: 0 }}
                            style={readerTextStyle(text.size)}
                        >
                            <LessonCard
                                state={state}
                                send={send}
                                alwaysShowHints={alwaysShowHints}
                            />
                        </Stack>
                        <Stack
                            direction='row'
                            role='region'
                            aria-labelledby={titleId}
                            sx={(theme) => ({
                                flexShrink: 0,
                                flexWrap: 'wrap',
                                alignItems: 'center',
                                columnGap: 1.5,
                                rowGap: 0.75,
                                px: 1.5,
                                py: 1,
                                borderTop: 1,
                                borderColor: '#904000',
                                bgcolor: '#fff0db',
                                ...theme.applyStyles('dark', {
                                    borderColor: '#ffbd70',
                                    bgcolor: '#432d18',
                                }),
                            })}
                        >
                            <Box sx={{ flex: '999 1 9rem', minWidth: 0 }}>
                                <Typography
                                    id={titleId}
                                    variant='body2'
                                    sx={(theme) => ({
                                        fontWeight: 600,
                                        color: '#904000',
                                        ...theme.applyStyles('dark', { color: '#ffbd70' }),
                                    })}
                                >
                                    {t('studentPreview')}
                                </Typography>
                                <Typography variant='body2'>{t('previewNote')}</Typography>
                            </Box>
                            {back}
                        </Stack>
                    </>
                )}
            />
        </PgnErrorBoundary>
    );
}
