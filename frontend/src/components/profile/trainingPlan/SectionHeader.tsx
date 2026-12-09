import { formatTime } from '@/database/requirement';
import { ExpandMore } from '@mui/icons-material';
import { Box, ButtonBase, Tooltip, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { use, useState } from 'react';
import { useGetBarColor } from './barColor';
import { GoalBar, GoalTime } from './GoalBar';
import { TrainingPlanContext } from './TrainingPlanTab';
import { WorkGoalDialog } from './WorkGoalDialog';

/**
 * The width of the title column in the Today and This Week headers, in px,
 * including the header's 8px inset. The bar starts after it, so the This Week
 * category bars below line up with it.
 */
export const SECTION_TITLE_WIDTH = 208;

/** The width of the progress bar in the header, matching the category bars below it. */
export const SECTION_BAR_WIDTH = 144;

/**
 * The v1 header of the Today and This Week sections: the title, which shows or hides
 * the section, then a bar and the time logged against the goal, laid out like the
 * This Week category rows below so they line up. For the plan's owner, the bar
 * and time open the weekly goal editor.
 */
export function SectionHeader({
    title,
    expanded,
    onToggle,
    goal,
    worked,
    showProgress = true,
    testId,
}: {
    /** The section's title. */
    title: string;
    /** Whether the section is shown. */
    expanded: boolean;
    /** Called when the title is clicked. */
    onToggle: () => void;
    /** The goal for the section, in minutes. */
    goal: number;
    /** The time worked in the section, in minutes. */
    worked: number;
    /** Whether to show the progress (false while loading). */
    showProgress?: boolean;
    /** Prefix for the test ids of the title (`-title`), chevron (`-toggle`) and bar (`-goal`). */
    testId: string;
}) {
    const tCommon = useTranslations('profile.trainingPlan.common');
    const tMenu = useTranslations('profile.trainingPlan.planMenu');
    const tTime = useTranslations('common');
    const { user, isCurrentUser } = use(TrainingPlanContext);
    const [goalOpen, setGoalOpen] = useState(false);

    const percent = goal > 0 ? Math.min(100, (100 * worked) / goal) : 0;
    const getBarColor = useGetBarColor();
    const doneColor = getBarColor(100);
    const time = `${formatTime(worked, tTime)} / ${formatTime(goal, tTime)}`;

    const progress = (
        <>
            <GoalBar
                worked={worked}
                goal={goal}
                color={getBarColor(percent)}
                doneColor={doneColor}
                height={22}
                label={time}
                sparks
            />
            {worked >= goal && goal > 0 && (
                <GoalTime worked={worked} goal={goal} doneColor={doneColor} checkOnly />
            )}
        </>
    );
    // The bar, with the time written on it, and the check once the goal is met sit
    // in the header's last two columns.
    const progressSx = {
        gridColumn: '2 / 4',
        display: 'grid',
        gridTemplateColumns: 'subgrid',
        alignItems: 'center',
        justifyItems: 'start',
        '& > :first-of-type': { justifySelf: 'stretch' },
    } as const;

    return (
        <Box
            data-testid={`${testId}-header`}
            sx={{
                display: 'grid',
                alignItems: 'center',
                justifyContent: 'start',
                columnGap: 2,
                px: 1,
                py: 0.5,
                gridTemplateColumns: {
                    xs: 'minmax(0, 1fr) 112px auto',
                    sm: `${SECTION_TITLE_WIDTH - 8}px ${SECTION_BAR_WIDTH}px auto`,
                },
            }}
        >
            <Tooltip title={expanded ? tCommon('hide') : tCommon('show')} placement='top-start'>
                <ButtonBase
                    onClick={onToggle}
                    aria-label={expanded ? tCommon('hide') : tCommon('show')}
                    aria-expanded={expanded}
                    data-testid={`${testId}-toggle`}
                    sx={{
                        justifySelf: 'start',
                        gap: 0.5,
                        borderRadius: 1,
                        color: 'text.primary',
                        '& .section-chevron': { color: 'text.secondary' },
                        '&:hover .section-chevron, &.Mui-focusVisible .section-chevron': {
                            color: 'text.primary',
                        },
                    }}
                >
                    <Typography
                        variant='h5'
                        component='h2'
                        data-testid={`${testId}-title`}
                        sx={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}
                    >
                        {title}
                    </Typography>
                    <ExpandMore
                        className='section-chevron'
                        sx={{
                            transform: expanded ? 'rotate(180deg)' : undefined,
                            transition: 'transform 150ms cubic-bezier(0.4, 0, 0.2, 1), color 150ms',
                        }}
                    />
                </ButtonBase>
            </Tooltip>

            {showProgress &&
                (isCurrentUser ? (
                    <Tooltip title={tMenu('workGoal')}>
                        <ButtonBase
                            onClick={() => setGoalOpen(true)}
                            aria-label={`${tMenu('workGoal')}: ${time}`}
                            data-testid={`${testId}-goal`}
                            sx={{
                                ...progressSx,
                                py: 0.5,
                                borderRadius: 1,
                                '&:hover, &.Mui-focusVisible': { opacity: 0.8 },
                            }}
                        >
                            {progress}
                        </ButtonBase>
                    </Tooltip>
                ) : (
                    <Box sx={progressSx}>{progress}</Box>
                ))}

            {isCurrentUser && (
                <WorkGoalDialog
                    open={goalOpen}
                    onClose={() => setGoalOpen(false)}
                    initialWeekStart={user.weekStart}
                    workGoal={user.workGoal}
                    workGoalHistory={user.workGoalHistory}
                />
            )}
        </Box>
    );
}
