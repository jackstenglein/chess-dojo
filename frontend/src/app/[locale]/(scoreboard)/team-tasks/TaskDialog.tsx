import {
    addDays,
    canEditTask,
    canRunProject,
    TASK_REPEAT_LABELS,
    TASK_REPEATS,
    TaskRepeat,
    TeamCaller,
    TeamMember,
    TeamProject,
    TeamTask,
    TeamTaskFields,
    teamToday,
} from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { EventRepeat, TaskAlt } from '@mui/icons-material';
import {
    Alert,
    Button,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    MenuItem,
    Stack,
    TextField,
    ToggleButton,
    ToggleButtonGroup,
    Typography,
} from '@mui/material';
import { SyntheticEvent, useState } from 'react';
import { ProjectDot } from './projectColors';
import { dueLabel, placeOf, repeatLabel } from './taskGroups';

/** Adds a task, or shows one and lets those who can edit it change or delete it. */
export function TaskDialog({
    task,
    initial,
    me,
    members,
    projects,
    saving,
    error,
    onSave,
    onDelete,
    onClose,
}: {
    /** The task to show, or undefined to add one. */
    task?: TeamTask;
    /** What the form starts with. */
    initial: TeamTaskFields;
    me: TeamCaller;
    members: TeamMember[];
    projects: TeamProject[];
    saving: boolean;
    /** What went wrong with the last change, shown here as the dialog covers the page. */
    error: string;
    onSave: (fields: TeamTaskFields) => void;
    onDelete: () => void;
    onClose: () => void;
}) {
    // The task may be in a thread that was removed since, which cannot be saved again.
    const start = placeOf(initial, projects);
    const [fields, setFields] = useState<TeamTaskFields>({
        title: initial.title,
        notes: initial.notes,
        assignee: initial.assignee,
        dueDate: initial.dueDate,
        repeat: initial.repeat,
        projectId: start.project?.id ?? '',
        threadId: start.thread?.id ?? '',
    });
    const today = teamToday();

    if (task && (task.status === 'done' || !canEditTask(me, task, start.project))) {
        return (
            <Dialog open onClose={onClose} fullWidth maxWidth='sm'>
                <DialogTitle sx={{ overflowWrap: 'anywhere' }}>{task.title}</DialogTitle>
                <DialogContent>
                    <Typography sx={{ color: 'text.secondary' }}>
                        {[
                            task.assigneeName,
                            task.dueDate && dueLabel(task.dueDate, today),
                            task.repeat !== 'none' && repeatLabel(task),
                            start.project?.name,
                            start.thread?.name,
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                    </Typography>
                    {task.notes && (
                        <Typography
                            sx={{ mt: 2, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
                        >
                            {task.notes}
                        </Typography>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={onClose}>Close</Button>
                </DialogActions>
            </Dialog>
        );
    }

    const { project } = placeOf(fields, projects);
    const recurring = fields.repeat !== 'none';
    const canAssign = canRunProject(me, project);
    const ready = fields.title.trim() !== '' && fields.assignee !== '';

    const setRecurring = (value: boolean) =>
        setFields({
            ...fields,
            repeat: value ? 'weekly' : 'none',
            // A repeating task counts from its first due date.
            dueDate: fields.dueDate || (value ? today : ''),
        });

    const setProject = (projectId: string) => {
        const next = projects.find((p) => p.id === projectId);
        setFields({
            ...fields,
            projectId,
            threadId: '',
            // Outside their own projects, members only add tasks for themselves.
            assignee: canRunProject(me, next) ? fields.assignee : me.username,
        });
    };

    const onSubmit = (e: SyntheticEvent) => {
        e.preventDefault();
        if (ready && !saving) {
            onSave(fields);
        }
    };

    return (
        <Dialog
            open
            onClose={onClose}
            fullWidth
            maxWidth='sm'
            slotProps={{ paper: { component: 'form', onSubmit } }}
        >
            <DialogTitle>{task ? 'Edit task' : 'New task'}</DialogTitle>
            <DialogContent>
                <Stack spacing={2.5} sx={{ pt: 1 }}>
                    {error && <Alert severity='error'>{error}</Alert>}
                    <TextField
                        autoFocus={!task}
                        label='What needs to be done?'
                        value={fields.title}
                        onChange={(e) => setFields({ ...fields, title: e.target.value })}
                        slotProps={{ htmlInput: { maxLength: 200 } }}
                    />

                    <ToggleButtonGroup
                        exclusive
                        fullWidth
                        color='primary'
                        value={recurring}
                        onChange={(_, value: boolean | null) =>
                            value !== null && value !== recurring && setRecurring(value)
                        }
                        aria-label='Kind of task'
                    >
                        <ToggleButton value={false} sx={{ gap: 1, textTransform: 'none' }}>
                            <TaskAlt fontSize='small' /> One time
                        </ToggleButton>
                        <ToggleButton value={true} sx={{ gap: 1, textTransform: 'none' }}>
                            <EventRepeat fontSize='small' /> Recurring
                        </ToggleButton>
                    </ToggleButtonGroup>

                    <div>
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                            {recurring && (
                                <TextField
                                    select
                                    fullWidth
                                    label='How often'
                                    value={fields.repeat}
                                    onChange={(e) =>
                                        setFields({
                                            ...fields,
                                            repeat: e.target.value as TaskRepeat,
                                        })
                                    }
                                >
                                    {TASK_REPEATS.filter((r) => r !== 'none').map((repeat) => (
                                        <MenuItem key={repeat} value={repeat}>
                                            {TASK_REPEAT_LABELS[repeat]}
                                        </MenuItem>
                                    ))}
                                </TextField>
                            )}
                            <TextField
                                type='date'
                                fullWidth
                                required={recurring}
                                label={
                                    recurring ? (task ? 'Next due' : 'First due') : 'Due (optional)'
                                }
                                value={fields.dueDate}
                                onChange={(e) => setFields({ ...fields, dueDate: e.target.value })}
                                slotProps={{ inputLabel: { shrink: true } }}
                            />
                        </Stack>
                        {recurring ? (
                            <Typography variant='body2' sx={{ mt: 1, color: 'text.secondary' }}>
                                {repeatLabel(fields)}. The next one appears when this one is
                                finished.
                            </Typography>
                        ) : (
                            <Stack direction='row' spacing={1} sx={{ mt: 1 }}>
                                {[
                                    { label: 'Today', day: today },
                                    { label: 'Tomorrow', day: addDays(today, 1) },
                                    { label: 'In a week', day: addDays(today, 7) },
                                ].map(({ label, day }) => (
                                    <Chip
                                        key={label}
                                        label={label}
                                        size='small'
                                        variant={fields.dueDate === day ? 'filled' : 'outlined'}
                                        color={fields.dueDate === day ? 'primary' : 'default'}
                                        onClick={() => setFields({ ...fields, dueDate: day })}
                                    />
                                ))}
                            </Stack>
                        )}
                    </div>

                    {canAssign && (
                        <TextField
                            select
                            label='Who'
                            value={fields.assignee}
                            onChange={(e) => setFields({ ...fields, assignee: e.target.value })}
                        >
                            {members.map((m) => (
                                <MenuItem key={m.id} value={m.id}>
                                    {m.displayName}
                                    {m.id === me.username && ' (me)'}
                                </MenuItem>
                            ))}
                        </TextField>
                    )}

                    {projects.length > 0 && (
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                            <TextField
                                select
                                fullWidth
                                label='Project'
                                value={fields.projectId}
                                onChange={(e) => setProject(e.target.value)}
                                slotProps={{
                                    inputLabel: { shrink: true },
                                    select: { displayEmpty: true },
                                }}
                            >
                                <MenuItem value=''>No project</MenuItem>
                                {projects.map((p) => (
                                    <MenuItem key={p.id} value={p.id}>
                                        <ProjectDot color={p.color} />
                                        &nbsp;&nbsp;{p.name}
                                    </MenuItem>
                                ))}
                            </TextField>
                            {project && project.threads.length > 0 && (
                                <TextField
                                    select
                                    fullWidth
                                    label='Thread'
                                    value={fields.threadId}
                                    onChange={(e) =>
                                        setFields({ ...fields, threadId: e.target.value })
                                    }
                                    slotProps={{
                                        inputLabel: { shrink: true },
                                        select: { displayEmpty: true },
                                    }}
                                >
                                    <MenuItem value=''>No thread</MenuItem>
                                    {project.threads.map((t) => (
                                        <MenuItem key={t.id} value={t.id}>
                                            {t.name}
                                        </MenuItem>
                                    ))}
                                </TextField>
                            )}
                        </Stack>
                    )}

                    <TextField
                        label='Notes (optional)'
                        multiline
                        minRows={2}
                        value={fields.notes}
                        onChange={(e) => setFields({ ...fields, notes: e.target.value })}
                        slotProps={{ htmlInput: { maxLength: 5000 } }}
                    />
                </Stack>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2 }}>
                {task && (
                    <Button
                        color='error'
                        disabled={saving}
                        onClick={() => window.confirm('Delete this task?') && onDelete()}
                        sx={{ mr: 'auto' }}
                    >
                        Delete
                    </Button>
                )}
                <Button onClick={onClose}>Cancel</Button>
                <Button type='submit' variant='contained' disabled={saving || !ready}>
                    {task ? 'Save' : 'Add task'}
                </Button>
            </DialogActions>
        </Dialog>
    );
}
