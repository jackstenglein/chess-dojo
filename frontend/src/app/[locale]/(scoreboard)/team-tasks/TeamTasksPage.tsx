'use client';

import {
    createTeamTask,
    deleteTeamTask,
    listTeamTasks,
    removeTeamMember,
    setTeamMember,
    setTeamTaskDone,
    updateTeamTask,
} from '@/api/teamTaskApi';
import LoadingPage from '@/loading/LoadingPage';
import {
    canFinishTask,
    ListTeamTasksResponse,
    TASK_REPEAT_LABELS,
    TeamTask,
    TeamTaskFields,
    teamToday,
} from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { Group, Repeat } from '@mui/icons-material';
import {
    Alert,
    Button,
    Checkbox,
    Container,
    ListItemButton,
    Paper,
    Snackbar,
    Stack,
    TextField,
    ToggleButton,
    ToggleButtonGroup,
    Typography,
} from '@mui/material';
import { AxiosError } from 'axios';
import { FormEvent, useEffect, useState } from 'react';
import { TaskDialog } from './TaskDialog';
import { TaskFields } from './TaskFields';
import { dueLabel, finishedTasks, groupTasks } from './taskGroups';
import { TeamDialog } from './TeamDialog';

/** Returns what to tell the user about a failed request. */
function errorMessage(err: unknown): string {
    const response = (err as AxiosError<{ message?: string }>).response;
    return response?.data.message ?? 'Something went wrong. Please try again.';
}

const newTask = (assignee: string): TeamTaskFields => ({
    title: '',
    notes: '',
    assignee,
    dueDate: '',
    repeat: 'none',
});

/** The tasks of the Dojo team: who does what, by when. */
export function TeamTasksPage() {
    const [data, setData] = useState<ListTeamTasksResponse>();
    const [loadError, setLoadError] = useState('');
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const [view, setView] = useState<'mine' | 'everyone'>('mine');
    const [adding, setAdding] = useState<TeamTaskFields>(newTask(''));
    const [opened, setOpened] = useState<TeamTask>();
    const [teamOpen, setTeamOpen] = useState(false);
    const [showFinished, setShowFinished] = useState(false);
    const [finished, setFinished] = useState<TeamTask>();

    useEffect(() => {
        listTeamTasks()
            .then(({ data }) => {
                const { me, members } = data;
                setData(data);
                setView(me.role === 'manager' ? 'everyone' : 'mine');
                const self = members.some((m) => m.id === me.username);
                setAdding(newTask(self ? me.username : (members[0]?.id ?? '')));
            })
            .catch((err: unknown) => setLoadError(errorMessage(err)));
    }, []);

    if (loadError) {
        return (
            <Container maxWidth='md' sx={{ py: 5 }}>
                <Alert severity='error'>{loadError}</Alert>
            </Container>
        );
    }
    if (!data) {
        return <LoadingPage />;
    }

    const { me, members, tasks } = data;
    const today = teamToday();
    const shown = view === 'mine' ? tasks.filter((t) => t.assignee === me.username) : tasks;
    const groups = groupTasks(shown, today);
    const done = finishedTasks(shown);

    /** Runs a request, showing what went wrong if it fails. Returns whether it worked. */
    const save = async (run: () => Promise<void>) => {
        setSaving(true);
        setError('');
        try {
            await run();
            return true;
        } catch (err) {
            setError(errorMessage(err));
            return false;
        } finally {
            setSaving(false);
        }
    };

    /** Puts the changed tasks in the list and takes the removed one out. */
    const applyTasks = (changed: TeamTask[], removedId?: string) => {
        const ids = new Set([...changed.map((t) => t.id), removedId]);
        setData(
            (prev) =>
                prev && {
                    ...prev,
                    tasks: [...prev.tasks.filter((t) => !ids.has(t.id)), ...changed],
                },
        );
    };

    const onAdd = async (e: FormEvent) => {
        e.preventDefault();
        if (!adding.title.trim() || !adding.assignee || saving) {
            return;
        }
        await save(async () => {
            const { data: task } = await createTeamTask(adding);
            applyTasks([task]);
            // The person stays picked, for adding several tasks in a row.
            setAdding(newTask(adding.assignee));
            if (task.assignee !== me.username) {
                setView('everyone');
            }
        });
    };

    const onSetDone = (task: TeamTask, isDone: boolean) =>
        save(async () => {
            const { data: result } = await setTeamTaskDone(task.id, isDone);
            applyTasks(result.next ? [result.task, result.next] : [result.task], result.removedId);
            setFinished(isDone ? result.task : undefined);
        });

    const onEdit = async (task: TeamTask, fields: TeamTaskFields) => {
        await save(async () => {
            applyTasks([(await updateTeamTask(task.id, fields)).data]);
            setOpened(undefined);
        });
    };

    const onDelete = async (task: TeamTask) => {
        await save(async () => {
            await deleteTeamTask(task.id);
            applyTasks([], task.id);
            setOpened(undefined);
        });
    };

    const row = (task: TeamTask) => (
        <TaskRow
            key={task.id}
            task={task}
            today={today}
            showAssignee={view === 'everyone'}
            disabled={saving || !canFinishTask(me, task)}
            onSetDone={(isDone) => void onSetDone(task, isDone)}
            onOpen={() => setOpened(task)}
        />
    );

    return (
        <Container maxWidth='md' sx={{ py: { xs: 3, sm: 5 } }}>
            <Stack direction='row' sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1.5, mb: 2 }}>
                <Typography variant='h4' component='h1' sx={{ flexGrow: 1 }}>
                    Tasks
                </Typography>
                <ToggleButtonGroup
                    exclusive
                    size='small'
                    value={view}
                    onChange={(_, value: typeof view | null) => value && setView(value)}
                >
                    <ToggleButton value='mine'>Mine</ToggleButton>
                    <ToggleButton value='everyone'>Everyone</ToggleButton>
                </ToggleButtonGroup>
                {me.role === 'manager' && (
                    <Button startIcon={<Group />} onClick={() => setTeamOpen(true)}>
                        Team
                    </Button>
                )}
            </Stack>

            {error && (
                <Alert severity='error' onClose={() => setError('')} sx={{ mb: 2 }}>
                    {error}
                </Alert>
            )}

            {members.length === 0 ? (
                <Paper variant='outlined' sx={{ p: 4, textAlign: 'center' }}>
                    <Typography sx={{ mb: 2 }}>First, add the people on your team.</Typography>
                    <Button variant='contained' onClick={() => setTeamOpen(true)}>
                        Add your team
                    </Button>
                </Paper>
            ) : (
                <Paper
                    variant='outlined'
                    component='form'
                    onSubmit={(e: FormEvent) => void onAdd(e)}
                    sx={{ p: 2, mb: 3 }}
                >
                    <TextField
                        fullWidth
                        placeholder='What needs to be done?'
                        value={adding.title}
                        onChange={(e) => setAdding({ ...adding, title: e.target.value })}
                        slotProps={{ htmlInput: { maxLength: 200, 'aria-label': 'New task' } }}
                    />
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mt: 1.5 }}>
                        <TaskFields
                            fields={adding}
                            onChange={setAdding}
                            me={me}
                            members={members}
                        />
                        <Button
                            type='submit'
                            variant='contained'
                            disabled={saving || !adding.title.trim() || !adding.assignee}
                        >
                            Add
                        </Button>
                    </Stack>
                </Paper>
            )}

            {members.length > 0 && groups.length === 0 && (
                <Typography sx={{ color: 'text.secondary', textAlign: 'center', py: 4 }}>
                    Nothing to do. 🎉
                </Typography>
            )}
            {groups.map((group) => (
                <section key={group.name} aria-label={group.name}>
                    <Typography
                        variant='subtitle2'
                        component='h2'
                        sx={{
                            mt: 2,
                            mb: 0.5,
                            color: group.name === 'Overdue' ? 'error.main' : 'text.secondary',
                        }}
                    >
                        {group.name}
                    </Typography>
                    {group.tasks.map(row)}
                </section>
            ))}

            {done.length > 0 && (
                <section aria-label='Finished'>
                    <Button
                        size='small'
                        color='inherit'
                        onClick={() => setShowFinished(!showFinished)}
                        sx={{ mt: 3, color: 'text.secondary' }}
                    >
                        {showFinished ? 'Hide finished' : `Show finished (${done.length})`}
                    </Button>
                    {showFinished && done.map(row)}
                </section>
            )}

            {opened && (
                <TaskDialog
                    task={opened}
                    me={me}
                    members={members}
                    saving={saving}
                    error={error}
                    onSave={(fields) => void onEdit(opened, fields)}
                    onDelete={() => void onDelete(opened)}
                    onClose={() => setOpened(undefined)}
                />
            )}
            {teamOpen && (
                <TeamDialog
                    members={members}
                    saving={saving}
                    error={error}
                    onSet={(username, role) =>
                        void save(async () => {
                            const { data: member } = await setTeamMember(username, role);
                            setData({
                                ...data,
                                members: [
                                    ...members.filter((m) => m.id !== member.id),
                                    member,
                                ].sort((a, b) => a.displayName.localeCompare(b.displayName)),
                            });
                            setAdding((prev) => ({
                                ...prev,
                                assignee: prev.assignee || member.id,
                            }));
                        })
                    }
                    onRemove={(member) =>
                        void save(async () => {
                            await removeTeamMember(member.id);
                            const rest = members.filter((m) => m.id !== member.id);
                            setData({ ...data, members: rest });
                            setAdding((prev) => ({
                                ...prev,
                                assignee:
                                    prev.assignee === member.id
                                        ? (rest[0]?.id ?? '')
                                        : prev.assignee,
                            }));
                        })
                    }
                    onClose={() => setTeamOpen(false)}
                />
            )}
            <Snackbar
                open={!!finished}
                autoHideDuration={6000}
                onClose={(_, reason) => reason !== 'clickaway' && setFinished(undefined)}
                message='Finished'
                action={
                    <Button
                        size='small'
                        disabled={saving}
                        onClick={() => finished && void onSetDone(finished, false)}
                    >
                        Undo
                    </Button>
                }
            />
        </Container>
    );
}

/** One task: a checkbox to finish it and its details, which open it. */
function TaskRow({
    task,
    today,
    showAssignee,
    disabled,
    onSetDone,
    onOpen,
}: {
    task: TeamTask;
    today: string;
    showAssignee: boolean;
    disabled: boolean;
    onSetDone: (done: boolean) => void;
    onOpen: () => void;
}) {
    const done = task.status === 'done';
    const details = [
        showAssignee && task.assigneeName,
        !done && task.dueDate && dueLabel(task.dueDate, today),
    ].filter(Boolean);

    return (
        <Stack
            direction='row'
            sx={{ alignItems: 'center', borderBottom: 1, borderColor: 'divider' }}
        >
            <Checkbox
                checked={done}
                disabled={disabled}
                onChange={(e) => onSetDone(e.target.checked)}
                slotProps={{ input: { 'aria-label': `Finish ${task.title}` } }}
            />
            <ListItemButton onClick={onOpen} sx={{ gap: 1, px: 1, minWidth: 0 }}>
                <Typography
                    sx={{
                        flexGrow: 1,
                        overflowWrap: 'anywhere',
                        ...(done && { textDecoration: 'line-through', color: 'text.secondary' }),
                    }}
                >
                    {task.title}
                </Typography>
                {task.repeat !== 'none' && (
                    <Repeat
                        titleAccess={TASK_REPEAT_LABELS[task.repeat]}
                        sx={{ fontSize: 16, color: 'text.secondary' }}
                    />
                )}
                <Typography
                    variant='body2'
                    sx={{
                        flexShrink: 0,
                        color:
                            !done && task.dueDate && task.dueDate < today
                                ? 'error.main'
                                : 'text.secondary',
                    }}
                >
                    {details.join(' · ')}
                </Typography>
            </ListItemButton>
        </Stack>
    );
}
