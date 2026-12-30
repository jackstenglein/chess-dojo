import { useRequirements } from '@/api/cache/requirements';
import { RequestSnackbar } from '@/api/Request';
import { useAuth, useFreeTier } from '@/auth/Auth';
import { formatTime } from '@/board/pgn/boardTools/underboard/clock/ClockUsage';
import { Link } from '@/components/navigation/Link';
import { useTimelineContext } from '@/components/profile/activity/useTimeline';
import DeleteCustomTaskModal from '@/components/profile/trainingPlan/DeleteCustomTaskModal';
import Position from '@/components/profile/trainingPlan/Position';
import ProgressHistory from '@/components/profile/trainingPlan/ProgressHistory';
import { ProgressUpdater } from '@/components/profile/trainingPlan/ProgressUpdater';
import { TimerContext } from '@/components/timer/TimerContext';
import {
    CustomTask,
    getCurrentCount,
    getTotalCount,
    getUnitScore,
    goalPeriod,
    isComplete,
    isRequirement,
    Requirement,
    RequirementProgress,
    ScoreboardDisplay,
} from '@/database/requirement';
import { ALL_COHORTS, compareCohorts, dojoCohorts } from '@/database/user';
import { useTranslatedRequirement } from '@/translation/useTranslatedRequirement';
import { DAILY_MIX_TASK_ID } from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { AccessAlarm, Check, Lock, Loop, Pause, PlayArrow, Scoreboard } from '@mui/icons-material';
import { Box, Button, Chip, Dialog, DialogContent, Grid, Stack, Tooltip } from '@mui/material';
import { useTranslations } from 'next-intl';
import { use, useMemo, useState } from 'react';
import { useDoneColor } from './barColor';
import CustomTaskEditor from './CustomTaskEditor';
import { completedButtonStyles } from './daily/DailyCard';
import { isCheckOffTask, isTaskFinished } from './daily/todayCards';
import { ForgerGoalDialog, TACTICS_FORGER_TASK_ID } from './ForgerGoalDialog';
import { TaskDescription } from './TaskDescription';
import { TaskDialogFooter, TaskDialogHeader, taskDialogPrimaryButtonSx } from './TaskDialogFrame';
import { useMarkComplete } from './useMarkComplete';
import {
    VISION_TRAINER_TASK_DESCRIPTION,
    VISION_TRAINER_TASK_ID,
    VISION_TRAINER_TASK_NAME,
} from './visionTrainerTask';

export enum TaskDialogView {
    Details = 'DETAILS',
    Progress = 'PROGRESS',
    History = 'HISTORY',
}

interface TaskDialogProps {
    open: boolean;
    onClose: () => void;
    task: Requirement | CustomTask;
    initialView: TaskDialogView;
    progress: RequirementProgress | undefined;
    cohort: string;
    /** Time to prefill in the progress form, in minutes. */
    initialMinutes?: number;
    /**
     * Set when the dialog is opened from the starter plan, which keeps its own progress.
     * The dialog then only shows the task's details: logging training, the history and
     * the timer are hidden, and the main button runs onMarkComplete if it is given.
     */
    starterMode?: StarterModeProps;
}

/** How the task dialog behaves when opened from the starter plan. */
export interface StarterModeProps {
    /** The label of the main button. */
    label: string;
    /**
     * The title to show instead of the task's name, which is written for the full plan
     * ("Play 40 classical games per year") while the starter plan asks for one.
     */
    title?: string;
    /**
     * What the starter plan asks for, shown first in place of the description's
     * sentences that give the full plan's count ("Annotate 30 classical games…").
     */
    description?: string;
    /** A page where the member does the task, shown as a button beside the main one. */
    link?: { href: string; label: string };
    /** Marks the task complete on the starter plan. Omitted once it is complete. */
    onMarkComplete?: () => void;
}

/**
 * Returns the description without the sentences that give the task's count, such as
 * "Annotate {{count}} classical games and submit them to the Dojo Database."
 */
function withoutCountSentences(description: string): string {
    return description
        .split('\n')
        .map((line) =>
            line.includes('{{count}}')
                ? line
                      .split(/(?<=[.!?])\s+/)
                      .filter((sentence) => !sentence.includes('{{count}}'))
                      .join(' ')
                : line,
        )
        .join('\n')
        .replace(/^\s+/, '');
}

function getRequirementName(task: Requirement | CustomTask, cohort: string) {
    const totalCount = task.counts[cohort] ?? task.counts[ALL_COHORTS] ?? 0;
    let name = task.name.replaceAll('{{count}}', `${totalCount}`);
    if (task.scoreboardDisplay === ScoreboardDisplay.Checkbox && totalCount > 1) {
        name += ` (${totalCount})`;
    }
    return name;
}

export function TaskDialog({ open, initialView, task: rawTask, ...props }: TaskDialogProps) {
    const { user } = useAuth();
    const { owner } = useTimelineContext();
    const isOwner = !!user && user.username === owner;
    const [selectedView, setView] = useState(initialView);
    const view = isOwner ? selectedView : TaskDialogView.Details;
    const task = useTranslatedRequirement(rawTask) ?? rawTask;

    return (
        <Dialog
            open={open}
            onClose={props.onClose}
            // One look for every view; only the width changes, to fit what each shows:
            // history needs room for a row of fields per entry.
            maxWidth='md'
            slotProps={{
                paper: { sx: view === TaskDialogView.Progress ? { maxWidth: 480 } : undefined },
            }}
            fullWidth
        >
            {view === TaskDialogView.Details && (
                <DetailsDialog {...props} task={task} setView={setView} isOwner={isOwner} />
            )}
            {(view === TaskDialogView.Progress || view === TaskDialogView.History) && (
                <ProgressDialog {...props} task={task} view={view} setView={setView} />
            )}
        </Dialog>
    );
}

type ProgressDialogProps = Omit<TaskDialogProps, 'open' | 'initialView'> & {
    view: TaskDialogView;
    setView: (v: TaskDialogView) => void;
};

function ProgressDialog({
    onClose,
    task,
    progress,
    cohort,
    view,
    setView,
    initialMinutes,
}: ProgressDialogProps) {
    const t = useTranslations('profile.trainingPlan.taskDialog');
    const { user } = useAuth();

    const cohortOptions = task.counts[ALL_COHORTS]
        ? dojoCohorts
        : Object.keys(task.counts).sort(compareCohorts);

    let selectedCohort = cohortOptions[0];
    if (cohort && cohortOptions.includes(cohort)) {
        selectedCohort = cohort;
    } else if (user?.dojoCohort && cohortOptions.includes(user.dojoCohort)) {
        selectedCohort = user.dojoCohort;
    }

    const requirementName = getRequirementName(task, selectedCohort);

    return (
        <>
            <TaskDialogHeader
                category={task.category}
                title={requirementName}
                caption={view === TaskDialogView.History ? t('historyCaption') : undefined}
                onClose={onClose}
            />

            {view === TaskDialogView.History && (
                <ProgressHistory requirement={task} onClose={onClose} setView={setView} />
            )}
            {view === TaskDialogView.Progress && (
                <ProgressUpdater
                    requirement={task}
                    progress={progress}
                    cohort={selectedCohort}
                    onClose={onClose}
                    setView={setView}
                    initialMinutes={initialMinutes}
                />
            )}
        </>
    );
}

type DetailsDialogProps = Pick<TaskDialogProps, 'task' | 'onClose' | 'cohort' | 'starterMode'> & {
    setView: (view: TaskDialogView) => void;
    isOwner: boolean;
};

function DetailsDialog({
    task,
    onClose,
    cohort,
    setView,
    isOwner,
    starterMode,
}: DetailsDialogProps) {
    const t = useTranslations('profile.trainingPlan.taskDialog');
    const tCommon = useTranslations('profile.trainingPlan.common');
    const { user } = useAuth();
    const { entries: timeline } = useTimelineContext();
    const [showEditor, setShowEditor] = useState(false);
    const [showGoal, setShowGoal] = useState(false);
    const [showDeleter, setShowDeleter] = useState(false);
    const isFreeTier = useFreeTier();
    const {
        isRunning: timerRunning,
        timerSeconds,
        onStart: onStartTimer,
        onPause: onPauseTimer,
        task: timerTask,
        getLabel: getTimerLabel,
    } = use(TimerContext);
    const timerIsOtherTask = timerTask && timerTask.id !== task.id;
    const tDaily = useTranslations('profile.trainingPlan.daily');
    const { markComplete, request: markCompleteRequest } = useMarkComplete(task);
    const doneColor = useDoneColor();

    const selectedCohort = useMemo(() => {
        if (!task) {
            return cohort || user?.dojoCohort;
        }

        const cohortOptions = task.counts[ALL_COHORTS] ? dojoCohorts : Object.keys(task.counts);

        if (cohort && cohortOptions.includes(cohort)) {
            return cohort;
        }
        if (user?.dojoCohort && cohortOptions.includes(user.dojoCohort)) {
            return user.dojoCohort;
        }

        return cohortOptions.sort(compareCohorts)[0];
    }, [task, user?.dojoCohort, cohort]);

    // Welcome to the Dojo tasks and single checkboxes are marked complete directly.
    const checkOff = isCheckOffTask(task, selectedCohort ?? cohort);
    const finished = !!user && isTaskFinished(user, task, timeline);

    const { requirements } = useRequirements(ALL_COHORTS, false);

    const blocker = useMemo(() => {
        if (!isRequirement(task)) {
            return { isBlocked: false };
        }

        if (!task.blockers || task.blockers.length === 0) {
            return { isBlocked: false };
        }

        const requirementMap = requirements.reduce<Record<string, Requirement>>((acc, r) => {
            acc[r.id] = r;
            return acc;
        }, {});

        for (const blockerId of task.blockers) {
            const blocker = requirementMap[blockerId];
            if (
                blocker &&
                selectedCohort &&
                !isComplete(selectedCohort, blocker, user?.progress[blockerId], timeline, false)
            ) {
                return {
                    isBlocked: true,
                    reason: t('taskLockedUntil', {
                        category: blocker.category,
                        name: getRequirementName(blocker, selectedCohort),
                    }),
                };
            }
        }
        return { isBlocked: false };
    }, [task, requirements, selectedCohort, user, timeline, t]);

    if (!selectedCohort) {
        return null;
    }

    const progress = user?.progress[task.id];

    const totalCount = task.counts[selectedCohort] || task.counts[ALL_COHORTS] || 0;
    // A goal per day, week or month counts only this period's minutes.
    const currentCount = goalPeriod(task)
        ? getCurrentCount({ cohort: selectedCohort, requirement: task, progress, timeline })
        : progress?.counts?.[selectedCohort] || progress?.counts?.[ALL_COHORTS] || 0;
    // Tasks with no goal (time only) are never "completed", like isComplete() says.
    const isCompleted =
        task.scoreboardDisplay !== ScoreboardDisplay.NonDojo && currentCount >= totalCount;

    const requirementName = starterMode?.title ?? getRequirementName(task, selectedCohort);

    let description =
        isRequirement(task) && isFreeTier
            ? task.freeDescription || task.description
            : task.description;
    description = starterMode?.description
        ? `${starterMode.description}\n\n${withoutCountSentences(description)}`.trim()
        : description.replaceAll('{{count}}', `${totalCount}`);

    return (
        <>
            <TaskDialogHeader category={task.category} title={requirementName} onClose={onClose} />
            <DialogContent sx={{ pt: '4px !important' }}>
                <Stack spacing={3}>
                    <Stack
                        direction='row'
                        sx={{
                            gap: 2,
                            alignItems: 'center',
                        }}
                    >
                        {blocker.isBlocked ? (
                            <Tooltip title={blocker.reason}>
                                <Chip icon={<Lock />} label={t('locked')} color='error' />
                            </Tooltip>
                        ) : (
                            isCompleted && (
                                <Chip icon={<Check />} label={t('completed')} color='success' />
                            )
                        )}

                        {isOwner && !isRequirement(task) && task.owner === user?.username && (
                            <>
                                {task.id === TACTICS_FORGER_TASK_ID ||
                                task.id === VISION_TRAINER_TASK_ID ? (
                                    // These tasks log their own time: their name and
                                    // category are fixed, only the goal is the user's.
                                    <>
                                        <Button
                                            variant='contained'
                                            onClick={() => setShowGoal(true)}
                                        >
                                            Set goal
                                        </Button>
                                        {showGoal && (
                                            <ForgerGoalDialog
                                                open
                                                onClose={() => setShowGoal(false)}
                                                {...(task.id === VISION_TRAINER_TASK_ID && {
                                                    taskId: VISION_TRAINER_TASK_ID,
                                                    name: VISION_TRAINER_TASK_NAME,
                                                    description: VISION_TRAINER_TASK_DESCRIPTION,
                                                })}
                                            />
                                        )}
                                    </>
                                ) : (
                                    // Daily Mix logs its own time, and has nothing to set.
                                    task.id !== DAILY_MIX_TASK_ID && (
                                        <Button
                                            variant='contained'
                                            onClick={() => setShowEditor(true)}
                                        >
                                            {t('editTask')}
                                        </Button>
                                    )
                                )}
                                <Button
                                    variant='contained'
                                    color='error'
                                    onClick={() => setShowDeleter(true)}
                                >
                                    {t('deleteTask')}
                                </Button>

                                <CustomTaskEditor
                                    open={showEditor}
                                    onClose={() => setShowEditor(false)}
                                    task={task}
                                    initialCategory={task.category}
                                />

                                <DeleteCustomTaskModal
                                    task={task}
                                    open={showDeleter}
                                    onCancel={() => setShowDeleter(false)}
                                    onDelete={onClose}
                                />
                            </>
                        )}
                    </Stack>

                    {isRequirement(task) && (
                        <Stack
                            direction='row'
                            spacing={2}
                            sx={{
                                flexWrap: 'wrap',
                                rowGap: 1,
                            }}
                        >
                            <DojoPointChip requirement={task} cohort={selectedCohort} />
                            {/* The starter plan asks for one, so the yearly window doesn't apply. */}
                            {!starterMode && (
                                <ExpirationChip requirement={task} progress={progress} />
                            )}
                            <RepeatChip requirement={task} />
                            {task.blockers && (
                                <BlockerChips requirement={task} cohort={selectedCohort} />
                            )}
                        </Stack>
                    )}

                    <TaskDescription>{description}</TaskDescription>

                    {isRequirement(task) && task.positions && (
                        <Grid
                            container
                            sx={{
                                gap: 2,
                            }}
                        >
                            {task.positions.map((p) => (
                                <Grid key={p.fen} size='auto'>
                                    <Position position={p} />
                                </Grid>
                            ))}
                        </Grid>
                    )}

                    {isRequirement(task) &&
                        task.videoUrls?.map((url, idx) => (
                            <Box sx={{ mt: 3, width: 1, aspectRatio: '1.77' }} key={url}>
                                <iframe
                                    src={url}
                                    title={`${task.name} Video ${idx + 1}`}
                                    allow='accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share'
                                    allowFullScreen={true}
                                    style={{ width: '100%', height: '100%', border: 0 }}
                                />
                            </Box>
                        ))}
                </Stack>
            </DialogContent>
            <RequestSnackbar request={markCompleteRequest} />
            {/* Only the profile owner can log progress; the starter plan is always theirs. */}
            {isOwner && (
                <TaskDialogFooter
                    view={TaskDialogView.Details}
                    setView={starterMode ? undefined : setView}
                    extra={
                        // Check-off tasks are just done or not, so there's no time to track.
                        starterMode || checkOff ? undefined : timerRunning ? (
                            <Button
                                color='warning'
                                size='small'
                                startIcon={<Pause />}
                                onClick={() => {
                                    onPauseTimer();
                                    setView(TaskDialogView.Progress);
                                }}
                                sx={{ textTransform: 'none', ml: 1 }}
                            >
                                {t('pauseTimer', { time: formatTime(timerSeconds) })}
                            </Button>
                        ) : (
                            <Button
                                color={timerIsOtherTask ? 'error' : 'warning'}
                                size='small'
                                startIcon={<PlayArrow />}
                                onClick={() => onStartTimer(task.id)}
                                sx={{ textTransform: 'none', ml: 1 }}
                            >
                                {getTimerLabel(task.id)}
                            </Button>
                        )
                    }
                >
                    <Button color='inherit' onClick={onClose} sx={{ textTransform: 'none' }}>
                        {tCommon('cancel')}
                    </Button>
                    {starterMode ? (
                        <>
                            {starterMode.link && (
                                <Button
                                    component={Link}
                                    href={starterMode.link.href}
                                    sx={{ textTransform: 'none' }}
                                >
                                    {starterMode.link.label}
                                </Button>
                            )}
                            {starterMode.onMarkComplete && (
                                <Button
                                    variant='contained'
                                    disableElevation
                                    onClick={starterMode.onMarkComplete}
                                    sx={taskDialogPrimaryButtonSx}
                                >
                                    {starterMode.label}
                                </Button>
                            )}
                        </>
                    ) : checkOff ? (
                        <Button
                            variant='contained'
                            color={finished ? 'success' : 'primary'}
                            disableElevation
                            startIcon={<Check />}
                            disabled={finished}
                            loading={markCompleteRequest.isLoading()}
                            onClick={async () => {
                                if (await markComplete()) {
                                    onClose();
                                }
                            }}
                            sx={(theme) => ({
                                ...taskDialogPrimaryButtonSx,
                                ...(finished ? completedButtonStyles(theme, doneColor) : {}),
                            })}
                            data-testid='task-dialog-mark-complete'
                        >
                            {finished ? tDaily('completed') : tDaily('markComplete')}
                        </Button>
                    ) : (
                        <Button
                            variant='contained'
                            disableElevation
                            onClick={() => setView(TaskDialogView.Progress)}
                            sx={taskDialogPrimaryButtonSx}
                        >
                            {tCommon('logTraining')}
                        </Button>
                    )}
                </TaskDialogFooter>
            )}
        </>
    );
}

function dojoPointDescription(
    requirement: Requirement,
    cohort: string,
    t: ReturnType<typeof useTranslations<'profile.trainingPlan.taskDialog'>>,
) {
    if (requirement.totalScore) {
        return t('dojoPointsTotal', { score: requirement.totalScore });
    }

    const unitScore = Math.round(100 * getUnitScore(cohort, requirement)) / 100;

    if (unitScore === 0) {
        return t('dojoPointsNone');
    }

    if (getTotalCount(cohort, requirement) === 1) {
        return t('dojoPointsTotal', { score: unitScore });
    }

    let unit = 'unit';
    if (requirement.progressBarSuffix === '%') {
        unit = 'percentage';
    } else if (requirement.progressBarSuffix) {
        unit = requirement.progressBarSuffix.toLowerCase();
        if (unit.endsWith('s')) {
            unit = unit.substring(0, unit.length - 1);
        }
    }

    return t('dojoPointsPerUnit', { score: unitScore, unit });
}

function DojoPointChip({ requirement, cohort }: { requirement: Requirement; cohort: string }) {
    const t = useTranslations('profile.trainingPlan.taskDialog');
    if (!isRequirement(requirement)) {
        return null;
    }

    const description = dojoPointDescription(requirement, cohort, t);
    let unitScore = getUnitScore(cohort, requirement);
    if (requirement.scoreboardDisplay === ScoreboardDisplay.Minutes) {
        unitScore *= 60;
    }

    const score = requirement.totalScore
        ? requirement.totalScore
        : Math.round(100 * unitScore) / 100;

    return (
        <Tooltip title={description}>
            <Chip color='secondary' icon={<Scoreboard />} label={t('pointsLabel', { score })} />
        </Tooltip>
    );
}

function ExpirationChip({
    requirement,
    progress,
}: {
    requirement: Requirement;
    progress?: RequirementProgress;
}) {
    const t = useTranslations('profile.trainingPlan.taskDialog');
    if (!isRequirement(requirement)) {
        return null;
    }

    if (requirement.scoreboardDisplay === ScoreboardDisplay.Yearly) {
        return (
            <Tooltip title={t('expirationYearly')}>
                <Chip color='secondary' icon={<AccessAlarm />} label={t('oneYear')} />
            </Tooltip>
        );
    }

    if (requirement.expirationDays < 0) {
        return null;
    }

    const expirationYears = requirement.expirationDays / 365;
    if (!expirationYears) {
        return null;
    }

    const value = expirationYears >= 1 ? expirationYears : Math.round(expirationYears * 12);
    const isYears = expirationYears >= 1;

    let formattedDate: string | undefined;
    if (progress?.updatedAt) {
        const expirationDate = new Date(progress.updatedAt);
        expirationDate.setDate(expirationDate.getDate() + requirement.expirationDays);
        formattedDate = expirationDate.toLocaleDateString();
    }

    const title = formattedDate
        ? isYears
            ? t('expirationYearsWithDate', { value, date: formattedDate })
            : t('expirationMonthsWithDate', { value, date: formattedDate })
        : isYears
          ? t('expirationYears', { value })
          : t('expirationMonths', { value });

    const chipLabel = formattedDate
        ? isYears
            ? t('expirationYearsLabelWithDate', { value, date: formattedDate })
            : t('expirationMonthsLabelWithDate', { value, date: formattedDate })
        : isYears
          ? t('expirationYearsLabel', { value })
          : t('expirationMonthsLabel', { value });

    return (
        <Tooltip title={title}>
            <Chip color='secondary' icon={<AccessAlarm />} label={chipLabel} />
        </Tooltip>
    );
}

const RepeatChip = ({ requirement }: { requirement: Requirement }) => {
    const t = useTranslations('profile.trainingPlan.taskDialog');
    let title = '';
    let label = '';

    if (requirement.scoreboardDisplay === ScoreboardDisplay.Yearly) {
        title = t('repeatYearly');
        label = t('progressCarriesOver');
    } else if (requirement.numberOfCohorts === -1) {
        title = t('repeatResets');
        label = t('progressResets');
    } else if (requirement.numberOfCohorts === 1 || requirement.numberOfCohorts === 0) {
        title = t('repeatCarriesOver');
        label = t('progressCarriesOver');
    } else {
        title = t('repeatNCohorts', { count: requirement.numberOfCohorts });
        label = t('nCohorts', { count: requirement.numberOfCohorts });
    }

    return (
        <Tooltip title={title}>
            <Chip color='secondary' icon={<Loop />} label={label} />
        </Tooltip>
    );
};

const BlockerChips = ({ requirement, cohort }: { requirement: Requirement; cohort: string }) => {
    const t = useTranslations('profile.trainingPlan.taskDialog');
    const { requirements } = useRequirements(ALL_COHORTS, false);
    const requirementMap = useMemo(() => {
        return requirements.reduce<Record<string, Requirement>>((acc, r) => {
            acc[r.id] = r;
            return acc;
        }, {});
    }, [requirements]);

    if (!requirement.blockers || requirement.blockers.length === 0) {
        return null;
    }

    return (
        <>
            {requirement.blockers.map((id) => {
                const blocker = requirementMap[id];
                if (!blocker) {
                    return null;
                }

                const blockerName = getRequirementName(blocker, cohort);

                return (
                    <Tooltip
                        key={id}
                        title={t('blockerTooltip', {
                            category: blocker.category,
                            name: blockerName,
                        })}
                    >
                        <Chip color='secondary' icon={<Lock />} label={blockerName} />
                    </Tooltip>
                );
            })}
        </>
    );
};
