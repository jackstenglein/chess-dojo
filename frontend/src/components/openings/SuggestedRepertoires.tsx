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
import { Box, Card, CardActionArea, Chip, Stack, Typography } from '@mui/material';
import { useMemo } from 'react';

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
            <Stack direction='row' useFlexGap sx={{ flexWrap: 'wrap', gap: 1.5 }}>
                {suggestions.map(({ suggestion, requirement }) => (
                    <Card
                        key={suggestion.task}
                        variant='outlined'
                        sx={{ width: { xs: 1, sm: 'calc(50% - 6px)' } }}
                    >
                        <CardActionArea
                            disabled={disabled}
                            onClick={() => onCreate(suggestion, requirement)}
                            data-testid={`suggested-${suggestion.task}`}
                            sx={{ p: 1.5, height: 1 }}
                        >
                            <Stack
                                direction='row'
                                spacing={1}
                                sx={{ alignItems: 'center', justifyContent: 'space-between' }}
                            >
                                <Box sx={{ minWidth: 0 }}>
                                    <Typography variant='subtitle1' noWrap>
                                        {suggestion.name}
                                    </Typography>
                                    <Typography variant='caption' color='text.secondary'>
                                        {suggestion.color === 'white' ? 'White' : 'Black'}
                                        {suggestion.firstMove
                                            ? ` · starts after 1. ${suggestion.firstMove}`
                                            : ''}
                                        {' · '}
                                        {requirement.name}
                                    </Typography>
                                </Box>
                                <Chip label='Create' size='small' color='primary' />
                            </Stack>
                        </CardActionArea>
                    </Card>
                ))}
            </Stack>
        </Stack>
    );
}
