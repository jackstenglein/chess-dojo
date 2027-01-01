import Avatar from '@/profile/Avatar';
import { TeamTask } from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import {
    CheckCircle,
    Checklist,
    ExpandLess,
    ExpandMore,
    Flag,
    RadioButtonUnchecked,
    Repeat,
} from '@mui/icons-material';
import { Box, ButtonBase, Checkbox, IconButton, Stack, Typography } from '@mui/material';
import { useState } from 'react';
import { ProjectDot } from './projectColors';
import { Subtasks } from './Subtasks';
import { dueLabel, repeatLabel, TaskPlace } from './taskGroups';

/** One task: a circle to finish it and its details, which open it. */
export function TaskRow({
    task,
    place,
    today,
    disabled,
    onSetDone,
    onSetSubtaskDone,
    onOpen,
}: {
    task: TeamTask;
    /** Where the task belongs, or undefined where the page already shows that. */
    place?: TaskPlace;
    today: string;
    /** Whether the task cannot be finished or reopened by the user. */
    disabled: boolean;
    onSetDone: (done: boolean) => void;
    onSetSubtaskDone: (subtaskId: string, done: boolean) => void;
    onOpen: () => void;
}) {
    const [expanded, setExpanded] = useState(false);
    const done = task.status === 'done';
    const late = !done && task.dueDate !== '' && task.dueDate < today;

    return (
        <Box sx={{ '&:not(:last-of-type)': { borderBottom: 1, borderColor: 'divider' } }}>
            <Stack
                direction='row'
                sx={{ alignItems: 'center', '&:hover': { bgcolor: 'action.hover' } }}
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
                            {task.urgent && !done && (
                                <Flag
                                    titleAccess='Urgent'
                                    color='error'
                                    sx={{ fontSize: 18, mr: 0.5, verticalAlign: 'text-bottom' }}
                                />
                            )}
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
                                        fontWeight:
                                            late || task.dueDate === today ? 600 : undefined,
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
                            {task.subtasks.length > 0 && (
                                <Stack direction='row' sx={{ alignItems: 'center', gap: 0.5 }}>
                                    <Checklist sx={{ fontSize: 16 }} />
                                    <Typography variant='body2'>
                                        {task.subtasks.filter((s) => s.done).length}/
                                        {task.subtasks.length}
                                    </Typography>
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
                            {task.tags.map((tag) => (
                                <Typography
                                    key={tag}
                                    variant='body2'
                                    sx={{ color: 'primary.main' }}
                                >
                                    #{tag}
                                </Typography>
                            ))}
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
                        <Avatar
                            username={task.assignee}
                            displayName={task.assigneeName}
                            size={28}
                        />
                    </Stack>
                </ButtonBase>
                {task.subtasks.length > 0 && (
                    <IconButton
                        aria-label={`${expanded ? 'Hide' : 'Show'} subtasks of ${task.title}`}
                        aria-expanded={expanded}
                        onClick={() => setExpanded(!expanded)}
                        sx={{ mr: 1 }}
                    >
                        {expanded ? <ExpandLess /> : <ExpandMore />}
                    </IconButton>
                )}
            </Stack>
            {expanded && (
                <Box sx={{ pl: 6.5, pr: 2, pb: 1 }}>
                    <Subtasks
                        subtasks={task.subtasks}
                        disabled={disabled || done}
                        onSetDone={onSetSubtaskDone}
                    />
                </Box>
            )}
        </Box>
    );
}
