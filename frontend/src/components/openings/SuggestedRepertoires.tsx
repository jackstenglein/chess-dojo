'use client';

import { useRequirements } from '@/api/cache/requirements';
import { useAuth } from '@/auth/Auth';
import {
    OPENING_SUGGESTIONS,
    OpeningRepertoireSummary,
    OpeningSuggestion,
    resolveSuggestionRequirement,
} from '@/database/openings';
import { Requirement } from '@/database/requirement';
import { ArrowForward } from '@mui/icons-material';
import { Box, Card, CardActionArea, Stack, Typography } from '@mui/material';
import { useMemo } from 'react';
import BoardThumbnail from './BoardThumbnail';
import { suggestionThumbnail } from './suggestionThumbnail';

interface SuggestedRepertoiresProps {
    /** The user's repertoires. Suggestions that already have a linked repertoire are hidden. */
    repertoires: OpeningRepertoireSummary[];
    /** Creates the repertoire for a suggestion, linked to the training plan requirement. */
    onCreate: (suggestion: OpeningSuggestion, requirement: Requirement) => void;
    disabled?: boolean;
}

/**
 * Suggested repertoires for the training plan opening tasks in the user's cohort. Clicking
 * one creates it. Once the user has a repertoire linked to a task, its suggestion is hidden
 * (and shows again if that repertoire is deleted).
 */
export default function SuggestedRepertoires({
    repertoires,
    onCreate,
    disabled,
}: SuggestedRepertoiresProps) {
    const { user } = useAuth();
    const cohort = user?.dojoCohort ?? '';
    const { requirements } = useRequirements(cohort, false);

    const suggestions = useMemo(() => {
        const created = new Set(repertoires.map((r) => r.trainingPlan?.task));
        return OPENING_SUGGESTIONS.filter((s) => !created.has(s.task)).flatMap((suggestion) => {
            const requirement = resolveSuggestionRequirement(suggestion.task, cohort, requirements);
            return requirement ? [{ suggestion, requirement }] : [];
        });
    }, [repertoires, requirements, cohort]);

    if (suggestions.length === 0) {
        return null;
    }

    return (
        <Stack spacing={1.5} sx={{ mb: 4 }} data-testid='suggested-repertoires'>
            <Box>
                <Typography variant='h6'>Suggested repertoires</Typography>
                <Typography variant='body2' color='text.secondary'>
                    Start the repertoires in your training plan. Time you spend editing them is
                    logged to the matching task.
                </Typography>
            </Box>
            <Box
                sx={{
                    display: 'grid',
                    gap: 1.5,
                    gridTemplateColumns: {
                        xs: '1fr',
                        sm: 'repeat(2, minmax(0, 1fr))',
                    },
                }}
            >
                {suggestions.map(({ suggestion, requirement }) => (
                    <SuggestionCard
                        key={suggestion.task}
                        suggestion={suggestion}
                        requirement={requirement}
                        disabled={disabled}
                        onCreate={onCreate}
                    />
                ))}
            </Box>
        </Stack>
    );
}

function SuggestionCard({
    suggestion,
    requirement,
    disabled,
    onCreate,
}: {
    suggestion: OpeningSuggestion;
    requirement: Requirement;
    disabled?: boolean;
    onCreate: SuggestedRepertoiresProps['onCreate'];
}) {
    const { fen, orientation } = suggestionThumbnail(suggestion);
    const detail =
        suggestion.color === 'white'
            ? 'You play White'
            : `You play Black · after 1. ${suggestion.firstMove}`;

    return (
        <Card
            variant='outlined'
            sx={{
                transition: (theme) =>
                    theme.transitions.create(['border-color', 'box-shadow', 'transform'], {
                        duration: theme.transitions.duration.shorter,
                    }),
                '&:hover': disabled
                    ? undefined
                    : {
                          borderColor: 'primary.main',
                          boxShadow: 3,
                          transform: 'translateY(-2px)',
                      },
                '&:hover [data-start]': { bgcolor: 'primary.dark' },
                '@media (prefers-reduced-motion: reduce)': {
                    transition: 'none',
                    '&:hover': { transform: 'none' },
                },
            }}
        >
            <CardActionArea
                disabled={disabled}
                onClick={() => onCreate(suggestion, requirement)}
                data-testid={`suggested-${suggestion.task}`}
                aria-label={`Start ${suggestion.name}`}
                sx={{ p: 1.5, height: 1, display: 'flex', alignItems: 'stretch', gap: 2 }}
            >
                <BoardThumbnail fen={fen} orientation={orientation} size={{ xs: 96, sm: 104 }} />
                <Stack sx={{ minWidth: 0, flex: 1, justifyContent: 'space-between' }}>
                    <Box sx={{ minWidth: 0 }}>
                        <Typography variant='subtitle1' sx={{ fontWeight: 600, lineHeight: 1.25 }}>
                            {suggestion.name}
                        </Typography>
                        <Typography variant='body2' color='text.secondary' sx={{ mt: 0.25 }}>
                            {requirement.name}
                        </Typography>
                        <Typography variant='caption' color='text.secondary'>
                            {detail}
                        </Typography>
                    </Box>
                    <Box
                        data-start
                        sx={{
                            alignSelf: 'flex-start',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 0.5,
                            mt: 1,
                            px: 1.5,
                            py: 0.5,
                            borderRadius: 1,
                            bgcolor: 'primary.main',
                            color: 'primary.contrastText',
                            typography: 'button',
                            transition: (theme) => theme.transitions.create('background-color'),
                        }}
                    >
                        Start
                        <ArrowForward fontSize='inherit' />
                    </Box>
                </Stack>
            </CardActionArea>
        </Card>
    );
}
