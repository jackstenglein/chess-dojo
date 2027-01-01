import {
    addDays,
    canEditTask,
    canFinishTask,
    canRunProject,
    MAX_SUBTASKS,
    MAX_TAG_LENGTH,
    MAX_TAGS,
    normalizeTag,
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
import { Add, Check, Close, EventRepeat, TaskAlt } from '@mui/icons-material';
import {
    Alert,
    Autocomplete,
    Button,
    Checkbox,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    IconButton,
    MenuItem,
    Stack,
    TextField,
    ToggleButton,
    ToggleButtonGroup,
    Typography,
} from '@mui/material';
import { SyntheticEvent, useState } from 'react';
import { FormDialog } from './FormDialog';
import { ProjectDot } from './projectColors';
import { Subtasks } from './Subtasks';
import { dueLabel, placeOf, repeatLabel } from './taskGroups';

/** Adds a task, or shows one and lets those who can edit it change or delete it. */
export function TaskDialog({
    task,
    initial,
    me,
    members,
    projects,
    tags,
    saving,
    error,
    onSetSubtaskDone,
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
    /** The tags in use, to pick from. */
    tags: string[];
    saving: boolean;
    /** What went wrong with the last change, shown here as the dialog covers the page. */
    error: string;
    /** Ticks a subtask right away, for those who cannot edit the task. */
    onSetSubtaskDone: (subtaskId: string, done: boolean) => void;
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
        urgent: initial.urgent,
        tags: initial.tags,
        subtasks: [],
    });
    // Each row has a key of its own, as new subtasks have no id yet.
    const [subtasks, setSubtasks] = useState(() =>
        initial.subtasks.map((s) => ({ ...s, key: s.id })),
    );
    const [showMore, setShowMore] = useState(
        initial.subtasks.length > 0 || initial.tags.length > 0 || initial.notes !== '',
    );
    const [tagInput, setTagInput] = useState('');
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
                            task.urgent && 'Urgent',
                            start.project?.name,
                            start.thread?.name,
                            ...task.tags.map((tag) => `#${tag}`),
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                    </Typography>
                    {task.subtasks.length > 0 && (
                        <Stack sx={{ mt: 2 }}>
                            <Subtasks
                                subtasks={task.subtasks}
                                disabled={
                                    saving ||
                                    task.status === 'done' ||
                                    !canFinishTask(me, task, start.project)
                                }
                                onSetDone={onSetSubtaskDone}
                            />
                        </Stack>
                    )}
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

    /** Adds an empty subtask, after the one with the given key if there is one. */
    const addSubtask = (after?: string) => {
        if (subtasks.length >= MAX_SUBTASKS) {
            return;
        }
        const index = after ? subtasks.findIndex((s) => s.key === after) + 1 : subtasks.length;
        setSubtasks([
            ...subtasks.slice(0, index),
            { id: '', title: '', done: false, key: `new-${Date.now()}` },
            ...subtasks.slice(index),
        ]);
    };
    const changeSubtask = (key: string, change: { title?: string; done?: boolean }) =>
        setSubtasks(subtasks.map((s) => (s.key === key ? { ...s, ...change } : s)));

    const onSubmit = (e: SyntheticEvent) => {
        e.preventDefault();
        if (ready && !saving) {
            // Counts a tag that was typed but not confirmed with Enter.
            const typed = normalizeTag(tagInput);
            onSave({
                ...fields,
                tags: typed
                    ? [...new Set([...fields.tags, typed])].slice(0, MAX_TAGS)
                    : fields.tags,
                subtasks: subtasks
                    .filter((s) => s.title.trim() !== '')
                    .map(({ id, title, done }) => ({ id, title, done })),
            });
        }
    };

    return (
        <FormDialog open onClose={onClose} slotProps={{ paper: { component: 'form', onSubmit } }}>
            <DialogTitle>{task ? 'Edit task' : 'New task'}</DialogTitle>
            <DialogContent>
                <Stack spacing={2.5} sx={{ pt: 1 }}>
                    {error && <Alert severity='error'>{error}</Alert>}
                    <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
                        <TextField
                            fullWidth
                            autoFocus={!task}
                            label='What needs to be done?'
                            value={fields.title}
                            onChange={(e) => setFields({ ...fields, title: e.target.value })}
                            slotProps={{ htmlInput: { maxLength: 200 } }}
                        />
                        <Chip
                            icon={fields.urgent ? <Check /> : undefined}
                            label='Urgent'
                            color={fields.urgent ? 'warning' : 'default'}
                            variant={fields.urgent ? 'filled' : 'outlined'}
                            aria-pressed={fields.urgent}
                            onClick={() => setFields({ ...fields, urgent: !fields.urgent })}
                        />
                    </Stack>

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

                    {showMore ? (
                        <>
                            <div>
                                <Typography variant='subtitle2' component='h3' sx={{ mb: 0.5 }}>
                                    Subtasks
                                </Typography>
                                {subtasks.map((subtask, i) => (
                                    <Stack
                                        key={subtask.key}
                                        direction='row'
                                        sx={{ alignItems: 'center', mb: 0.5 }}
                                    >
                                        <Checkbox
                                            size='small'
                                            color='success'
                                            checked={subtask.done}
                                            onChange={(e) =>
                                                changeSubtask(subtask.key, {
                                                    done: e.target.checked,
                                                })
                                            }
                                            slotProps={{
                                                input: { 'aria-label': `Finish subtask ${i + 1}` },
                                            }}
                                        />
                                        <TextField
                                            fullWidth
                                            size='small'
                                            variant='standard'
                                            autoFocus={subtask.id === ''}
                                            placeholder='What is the step?'
                                            value={subtask.title}
                                            onChange={(e) =>
                                                changeSubtask(subtask.key, {
                                                    title: e.target.value,
                                                })
                                            }
                                            onKeyDown={(e) => {
                                                // Enter goes on to the next subtask instead of saving.
                                                if (
                                                    e.key === 'Enter' &&
                                                    !e.nativeEvent.isComposing
                                                ) {
                                                    e.preventDefault();
                                                    if (subtask.title.trim()) {
                                                        addSubtask(subtask.key);
                                                    }
                                                }
                                            }}
                                            slotProps={{
                                                htmlInput: {
                                                    maxLength: 200,
                                                    'aria-label': `Subtask ${i + 1}`,
                                                },
                                            }}
                                        />
                                        <IconButton
                                            size='small'
                                            aria-label={`Delete step ${i + 1}`}
                                            onClick={() =>
                                                setSubtasks(
                                                    subtasks.filter((s) => s.key !== subtask.key),
                                                )
                                            }
                                        >
                                            <Close fontSize='small' />
                                        </IconButton>
                                    </Stack>
                                ))}
                                {subtasks.length < MAX_SUBTASKS && (
                                    <Button
                                        size='small'
                                        startIcon={<Add />}
                                        onClick={() => addSubtask()}
                                    >
                                        Add subtask
                                    </Button>
                                )}
                            </div>

                            <Autocomplete
                                multiple
                                freeSolo
                                options={tags}
                                value={fields.tags}
                                inputValue={tagInput}
                                onInputChange={(_, value) => setTagInput(value)}
                                onChange={(_, value) =>
                                    setFields({
                                        ...fields,
                                        tags: [
                                            ...new Set(value.map(normalizeTag).filter(Boolean)),
                                        ].slice(0, MAX_TAGS),
                                    })
                                }
                                filterSelectedOptions
                                renderInput={(params) => (
                                    <TextField
                                        {...params}
                                        label='Tags (optional)'
                                        placeholder={
                                            fields.tags.length === 0
                                                ? 'Type a tag and press Enter'
                                                : ''
                                        }
                                        slotProps={{
                                            ...params.slotProps,
                                            htmlInput: {
                                                ...params.slotProps.htmlInput,
                                                maxLength: MAX_TAG_LENGTH,
                                            },
                                        }}
                                    />
                                )}
                            />

                            <TextField
                                label='Notes (optional)'
                                multiline
                                minRows={2}
                                value={fields.notes}
                                onChange={(e) => setFields({ ...fields, notes: e.target.value })}
                                slotProps={{ htmlInput: { maxLength: 5000 } }}
                            />
                        </>
                    ) : (
                        <Button
                            startIcon={<Add />}
                            onClick={() => setShowMore(true)}
                            sx={{ alignSelf: 'flex-start', textTransform: 'none' }}
                        >
                            Subtasks, tags or notes
                        </Button>
                    )}
                </Stack>
            </DialogContent>
            <DialogActions
                sx={{
                    px: 3,
                    pt: 1.5,
                    pb: 'max(16px, env(safe-area-inset-bottom))',
                    borderTop: { xs: 1, md: 0 },
                    borderColor: { xs: 'divider' },
                }}
            >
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
        </FormDialog>
    );
}
