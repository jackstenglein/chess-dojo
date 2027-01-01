import Avatar from '@/profile/Avatar';
import { TeamTask } from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { CheckCircle, RadioButtonUnchecked, Repeat } from '@mui/icons-material';
import { Box, ButtonBase, Checkbox, Stack, Typography } from '@mui/material';
import { ProjectDot } from './projectColors';
import { dueLabel, repeatLabel, TaskPlace } from './taskGroups';

/** One task: a circle to finish it and its details, which open it. */
export function TaskRow({
    task,
    place,
    today,
    disabled,
    onSetDone,
    onOpen,
}: {
    task: TeamTask;
    /** Where the task belongs, or undefined where the page already shows that. */
    place?: TaskPlace;
    today: string;
    /** Whether the task cannot be finished or reopened by the user. */
    disabled: boolean;
    onSetDone: (done: boolean) => void;
    onOpen: () => void;
}) {
    const done = task.status === 'done';
    const late = !done && task.dueDate !== '' && task.dueDate < today;

    return (
        <Stack
            direction='row'
            sx={{
                alignItems: 'center',
                '&:not(:last-of-type)': { borderBottom: 1, borderColor: 'divider' },
                '&:hover': { bgcolor: 'action.hover' },
            }}
        >
            <Checkbox
                checked={done}
                disabled={disabled}
                onChange={(e) => onSetDone(e.target.checked)}
                icon={<RadioButtonUnchecked />}
                checkedIcon={<CheckCircle />}
                color='success'
                slotProps={{ input: { 'aria-label': `Finish ${task.title}` } }}
                sx={{ ml: 0.5 }}
            />
            <ButtonBase
                onClick={onOpen}
                sx={{
                    flexGrow: 1,
                    minWidth: 0,
                    gap: 1.5,
                    py: 1.25,
                    pl: 0.5,
                    pr: 2,
                    textAlign: 'left',
                    justifyContent: 'flex-start',
                }}
            >
                <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                    <Typography
                        sx={{
                            overflowWrap: 'anywhere',
                            ...(done && {
                                textDecoration: 'line-through',
                                color: 'text.secondary',
                            }),
                        }}
                    >
                        {task.title}
                    </Typography>
                    <Stack
                        direction='row'
                        sx={{
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            columnGap: 1.5,
                            color: 'text.secondary',
                        }}
                    >
                        {!done && task.dueDate && (
                            <Typography
                                variant='body2'
                                sx={{
                                    fontWeight: late || task.dueDate === today ? 600 : undefined,
                                    color: late
                                        ? 'error.main'
                                        : task.dueDate === today
                                          ? 'success.main'
                                          : undefined,
                                }}
                            >
                                {dueLabel(task.dueDate, today)}
                            </Typography>
                        )}
                        {task.repeat !== 'none' && (
                            <Stack direction='row' sx={{ alignItems: 'center', gap: 0.5 }}>
                                <Repeat sx={{ fontSize: 15 }} />
                                <Typography variant='body2'>{repeatLabel(task)}</Typography>
                            </Stack>
                        )}
                        {place?.project && (
                            <Stack direction='row' sx={{ alignItems: 'center', gap: 0.75 }}>
                                <ProjectDot color={place.project.color} size={8} />
                                <Typography variant='body2'>
                                    {[place.project.name, place.thread?.name]
                                        .filter(Boolean)
                                        .join(' › ')}
                                </Typography>
                            </Stack>
                        )}
                    </Stack>
                </Box>
                <Stack
                    direction='row'
                    sx={{ alignItems: 'center', gap: 1, flexShrink: 0, maxWidth: 140 }}
                >
                    <Typography
                        variant='body2'
                        noWrap
                        sx={{ color: 'text.secondary', display: { xs: 'none', sm: 'block' } }}
                    >
                        {task.assigneeName}
                    </Typography>
                    <Avatar username={task.assignee} displayName={task.assigneeName} size={28} />
                </Stack>
            </ButtonBase>
        </Stack>
    );
}
