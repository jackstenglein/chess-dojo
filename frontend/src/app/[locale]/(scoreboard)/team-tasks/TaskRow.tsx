import Avatar from '@/profile/Avatar';
import { TeamTask } from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import {
    CheckCircle,
    Checklist,
    ExpandLess,
    ExpandMore,
    RadioButtonUnchecked,
    Repeat,
} from '@mui/icons-material';
import { Box, ButtonBase, Checkbox, IconButton, Stack, Typography } from '@mui/material';
import { useState } from 'react';
import { ProjectDot } from './projectColors';
import { Subtasks } from './Subtasks';
import { dueLabel, repeatLabel, TaskPlace } from './taskGroups';
import { UrgentLabel } from './UrgentLabel';

/** One task: a circle to finish it and its details, which open it. */
export function TaskRow({
    task,
    place,
    today,
    showAssignee,
    disabled,
    onSetDone,
    onSetSubtaskDone,
    onOpen,
}: {
    task: TeamTask;
    /** Where the task belongs, or undefined where the page already shows that. */
    place?: TaskPlace;
    today: string;
    /** Whether to show who does it, which a page per person leaves out. */
    showAssignee: boolean;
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
                    icon={<RadioButtonUnchecked sx={{ fontSize: 26 }} />}
                    checkedIcon={<CheckCircle sx={{ fontSize: 26 }} />}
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
                        py: { xs: 1.75, md: 1.25 },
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
                                fontWeight: 500,
                                lineHeight: 1.35,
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
                                rowGap: 0.25,
                                mt: 0.5,
                                color: 'text.secondary',
                            }}
                        >
                            {task.urgent && !done && <UrgentLabel />}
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
                                        {place.project.name}
                                        {place.thread && (
                                            <Box
                                                component='span'
                                                sx={{ display: { xs: 'none', md: 'inline' } }}
                                            >
                                                {` › ${place.thread.name}`}
                                            </Box>
                                        )}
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
                    {showAssignee && (
                        <Stack
                            direction='row'
                            sx={{ alignItems: 'center', gap: 1, flexShrink: 0, maxWidth: 140 }}
                        >
                            <Typography
                                variant='body2'
                                noWrap
                                sx={{
                                    color: 'text.secondary',
                                    display: { xs: 'none', sm: 'block' },
                                }}
                            >
                                {task.assigneeName}
                            </Typography>
                            <Avatar
                                username={task.assignee}
                                displayName={task.assigneeName}
                                size={28}
                            />
                        </Stack>
                    )}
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
