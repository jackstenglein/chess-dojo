'use client';

import {
    createTeamProject,
    createTeamTask,
    deleteTeamProject,
    deleteTeamTask,
    listTeamTasks,
    removeTeamMember,
    setSubtaskDone,
    setTeamMember,
    setTeamTaskDone,
    updateTeamProject,
    updateTeamTask,
} from '@/api/teamTaskApi';
import { useNextSearchParams } from '@/hooks/useNextSearchParams';
import LoadingPage from '@/loading/LoadingPage';
import Avatar from '@/profile/Avatar';
import {
    canFinishTask,
    canRunProject,
    ListTeamTasksResponse,
    PROJECT_COLORS,
    TeamProject,
    TeamProjectFields,
    TeamTask,
    TeamTaskFields,
    teamToday,
} from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { Add, Edit, Group } from '@mui/icons-material';
import { Alert, Box, Button, Container, Paper, Snackbar, Stack, Typography } from '@mui/material';
import { useEffect, useState } from 'react';
import { errorMessage } from './errorMessage';
import { LinkedText } from './LinkedText';
import { ManagedProjects } from './ManagedProjects';
import { ProjectDot } from './projectColors';
import { ProjectDialog } from './ProjectDialog';
import { ProjectNav } from './ProjectNav';
import { ProjectUpdates } from './ProjectUpdates';
import { Section } from './Section';
import { TaskDialog } from './TaskDialog';
import {
    countTags,
    finishedTasks,
    groupByThread,
    groupForPerson,
    groupTasks,
    placeOf,
} from './taskGroups';
import { TaskRow } from './TaskRow';
import { isInView, parseView, TaskView, viewParams } from './taskView';
import { TeamDialog } from './TeamDialog';

/** The form that is open, if any. */
type OpenDialog =
    | { kind: 'task'; task?: TeamTask; initial: TeamTaskFields }
    | {
          kind: 'project';
          project?: TeamProject;
          initial: TeamProjectFields;
          addThread?: boolean;
      }
    | { kind: 'team' };

/** The tasks and projects of the Dojo team: who does what, by when. */
export function TeamTasksPage() {
    const [data, setData] = useState<ListTeamTasksResponse>();
    const [loadError, setLoadError] = useState('');
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const { searchParams, setSearchParams } = useNextSearchParams();
    const [dialog, setDialog] = useState<OpenDialog>();
    const [showFinished, setShowFinished] = useState(false);
    const [finished, setFinished] = useState<TeamTask>();

    useEffect(() => {
        listTeamTasks()
            .then(({ data }) => setData(data))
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

    const { me, members, projects, tasks } = data;
    const isManager = me.role === 'manager';
    const today = teamToday();
    const view = parseView(searchParams, data);
    const setView = (next: TaskView) => setSearchParams(viewParams(next));
    const project = view.kind === 'project' ? projects.find((p) => p.id === view.id) : undefined;
    const shown = tasks.filter((t) => isInView(t, view));
    const done = finishedTasks(shown);

    const openDialog = (next: OpenDialog | undefined) => {
        setError('');
        setDialog(next);
    };

    /** Opens the form for a new task, in the project that is shown. */
    const onNewTask = (threadId = '') => {
        const onTeam = members.some((m) => m.id === me.username);
        openDialog({
            kind: 'task',
            initial: {
                title: '',
                notes: '',
                assignee:
                    (view.kind === 'person' &&
                        isManager &&
                        members.find((m) => m.id === view.id)?.id) ||
                    (onTeam ? me.username : (project?.owner ?? members[0]?.id ?? '')),
                dueDate: '',
                repeat: 'none',
                projectId: project?.id ?? '',
                threadId,
                urgent: false,
                tags: view.kind === 'tag' ? [view.id] : [],
                subtasks: [],
            },
        });
    };

    /** Opens the form for a new project, in a color that is not used yet. */
    const onNewProject = () => {
        const used = new Set(projects.map((p) => p.color));
        openDialog({
            kind: 'project',
            initial: {
                name: '',
                owner: members.some((m) => m.id === me.username) ? me.username : '',
                color:
                    PROJECT_COLORS.find((c) => !used.has(c)) ??
                    PROJECT_COLORS[projects.length % PROJECT_COLORS.length],
                details: '',
                threads: [],
            },
        });
    };

    const onEditProject = () =>
        project && openDialog({ kind: 'project', project, initial: project });

    /** Runs a request, showing what went wrong if it fails. */
    const save = async (run: () => Promise<void>) => {
        setSaving(true);
        setError('');
        try {
            await run();
        } catch (err) {
            setError(errorMessage(err));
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

    const onSaveTask = (fields: TeamTaskFields, task?: TeamTask) =>
        save(async () => {
            const { data: saved } = await (task
                ? updateTeamTask(task.id, fields)
                : createTeamTask(fields));
            applyTasks([saved]);
            setDialog(undefined);
            // Shows a new task that would otherwise seem to have disappeared.
            if (!task && !isInView(saved, view)) {
                setView(
                    saved.projectId
                        ? { kind: 'project', id: saved.projectId }
                        : { kind: 'person', id: saved.assignee },
                );
            }
        });

    const onDeleteTask = (task: TeamTask) =>
        save(async () => {
            await deleteTeamTask(task.id);
            applyTasks([], task.id);
            setDialog(undefined);
        });

    const onSetDone = (task: TeamTask, isDone: boolean) =>
        save(async () => {
            const { data: result } = await setTeamTaskDone(task.id, isDone);
            applyTasks(result.next ? [result.task, result.next] : [result.task], result.removedId);
            setFinished(isDone ? result.task : undefined);
        });

    const onSetSubtaskDone = (task: TeamTask, subtaskId: string, isDone: boolean) =>
        save(async () => {
            applyTasks([(await setSubtaskDone(task.id, subtaskId, isDone)).data]);
        });

    const onSaveProject = (fields: TeamProjectFields, existing?: TeamProject) =>
        save(async () => {
            const { data: saved } = await (existing
                ? updateTeamProject(existing.id, fields)
                : createTeamProject(fields));
            setData({
                ...data,
                projects: [...projects.filter((p) => p.id !== saved.id), saved].sort((a, b) =>
                    a.name.localeCompare(b.name),
                ),
            });
            setView({ kind: 'project', id: saved.id });
            setDialog(undefined);
        });

    const onDeleteProject = (existing: TeamProject) =>
        save(async () => {
            await deleteTeamProject(existing.id);
            setData({ ...data, projects: projects.filter((p) => p.id !== existing.id) });
            setView({ kind: 'all' });
            setDialog(undefined);
        });

    const rows = (list: TeamTask[]) =>
        list.map((task) => {
            const place = placeOf(task, projects);
            return (
                <TaskRow
                    key={task.id}
                    task={task}
                    place={project ? undefined : place}
                    today={today}
                    disabled={saving || !canFinishTask(me, task, place.project)}
                    onSetDone={(isDone) => void onSetDone(task, isDone)}
                    onSetSubtaskDone={(id, isDone) => void onSetSubtaskDone(task, id, isDone)}
                    onOpen={() => openDialog({ kind: 'task', task, initial: task })}
                />
            );
        });

    if (members.length === 0) {
        return (
            <Container maxWidth='sm' sx={{ py: 8, textAlign: 'center' }}>
                <Typography variant='h4' component='h1' sx={{ mb: 1 }}>
                    Tasks
                </Typography>
                <Typography sx={{ mb: 3, color: 'text.secondary' }}>
                    First, add the people on your team.
                </Typography>
                <Button variant='contained' onClick={() => openDialog({ kind: 'team' })}>
                    Add your team
                </Button>
                {renderDialog()}
            </Container>
        );
    }

    const personTasks = view.kind === 'person' ? groupForPerson(shown) : undefined;
    const managed = view.kind === 'person' ? projects.filter((p) => p.owner === view.id) : [];
    const groups = project || personTasks ? [] : groupTasks(shown, today);
    const runsProject = !!project && canRunProject(me, project);

    return (
        <Container maxWidth='lg' sx={{ py: { xs: 3, md: 5 } }}>
            <Stack direction='row' sx={{ alignItems: 'center', gap: 1, mb: 3 }}>
                <Typography variant='h4' component='h1' sx={{ flexGrow: 1 }}>
                    Tasks
                </Typography>
                {isManager && (
                    <Button
                        color='inherit'
                        startIcon={<Group />}
                        onClick={() => openDialog({ kind: 'team' })}
                    >
                        Team
                    </Button>
                )}
                <Button variant='contained' startIcon={<Add />} onClick={() => onNewTask()}>
                    New task
                </Button>
            </Stack>

            {error && !dialog && (
                <Alert severity='error' onClose={() => setError('')} sx={{ mb: 2 }}>
                    {error}
                </Alert>
            )}

            <Stack direction={{ xs: 'column', md: 'row' }} sx={{ gap: { xs: 2, md: 4 } }}>
                <ProjectNav
                    view={view}
                    projects={projects}
                    members={members}
                    tasks={tasks}
                    username={me.username}
                    onAddProject={isManager ? onNewProject : undefined}
                />

                <Box component='main' sx={{ flexGrow: 1, minWidth: 0 }}>
                    {project ? (
                        <>
                            <Stack
                                direction='row'
                                sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1.5, mb: 2 }}
                            >
                                <ProjectDot color={project.color} size={14} />
                                <Typography
                                    variant='h5'
                                    component='h2'
                                    sx={{ overflowWrap: 'anywhere' }}
                                >
                                    {project.name}
                                </Typography>
                                <Stack
                                    direction='row'
                                    sx={{ alignItems: 'center', gap: 1, flexGrow: 1 }}
                                >
                                    <Avatar
                                        username={project.owner}
                                        displayName={project.ownerName}
                                        size={26}
                                    />
                                    <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                                        {project.ownerName} is in charge
                                    </Typography>
                                </Stack>
                                {runsProject && (
                                    <Button
                                        size='small'
                                        startIcon={<Edit />}
                                        onClick={onEditProject}
                                    >
                                        Edit project
                                    </Button>
                                )}
                            </Stack>
                            <Box
                                sx={{
                                    display: 'grid',
                                    columnGap: 3,
                                    gridTemplateColumns: {
                                        xs: 'minmax(0, 1fr)',
                                        lg: 'minmax(0, 1fr) 340px',
                                    },
                                }}
                            >
                                {/* Above the tasks on small screens and beside them on large ones. */}
                                <Box sx={{ order: { lg: 1 } }}>
                                    {(project.details || runsProject) && (
                                        <Section
                                            name='Details'
                                            action={
                                                runsProject &&
                                                project.details && (
                                                    <Button size='small' onClick={onEditProject}>
                                                        Edit
                                                    </Button>
                                                )
                                            }
                                        >
                                            {project.details ? (
                                                <Box sx={{ p: 2 }}>
                                                    <LinkedText text={project.details} />
                                                </Box>
                                            ) : (
                                                <Button
                                                    fullWidth
                                                    startIcon={<Add />}
                                                    onClick={onEditProject}
                                                    sx={{ py: 1.5, textTransform: 'none' }}
                                                >
                                                    Add details or a vision
                                                </Button>
                                            )}
                                        </Section>
                                    )}
                                    <ProjectUpdates key={project.id} project={project} me={me} />
                                </Box>
                                <div>
                                    {groupByThread(project, shown).map(
                                        ({ thread, tasks: list }) => (
                                            <Section
                                                key={thread?.id ?? ''}
                                                name={
                                                    thread?.name ??
                                                    (project.threads.length ? 'General' : 'Tasks')
                                                }
                                                count={list.length}
                                            >
                                                {rows(list)}
                                                <Button
                                                    color='inherit'
                                                    startIcon={<Add />}
                                                    onClick={() => onNewTask(thread?.id)}
                                                    sx={{
                                                        width: 1,
                                                        px: 2,
                                                        py: 1,
                                                        justifyContent: 'flex-start',
                                                        color: 'text.secondary',
                                                        textTransform: 'none',
                                                        ...(list.length > 0 && {
                                                            borderTop: 1,
                                                            borderColor: 'divider',
                                                            borderRadius: 0,
                                                        }),
                                                    }}
                                                    aria-label={
                                                        thread
                                                            ? `Add task to ${thread.name}`
                                                            : 'Add task'
                                                    }
                                                >
                                                    Add task
                                                </Button>
                                            </Section>
                                        ),
                                    )}
                                    {runsProject && (
                                        <Button
                                            startIcon={<Add />}
                                            onClick={() =>
                                                openDialog({
                                                    kind: 'project',
                                                    project,
                                                    initial: project,
                                                    addThread: true,
                                                })
                                            }
                                        >
                                            New thread
                                        </Button>
                                    )}
                                </div>
                            </Box>
                        </>
                    ) : (
                        <>
                            <Stack
                                direction='row'
                                sx={{ alignItems: 'center', gap: 1.5, mb: 2, minHeight: 40 }}
                            >
                                {view.kind === 'person' && view.id !== me.username && (
                                    <Avatar
                                        username={view.id}
                                        displayName={viewTitle()}
                                        size={34}
                                    />
                                )}
                                <Typography
                                    variant='h5'
                                    component='h2'
                                    sx={{ overflowWrap: 'anywhere' }}
                                >
                                    {viewTitle()}
                                </Typography>
                            </Stack>
                            {personTasks && (
                                <>
                                    {personTasks.urgent.length > 0 && (
                                        <Section
                                            name='Urgent'
                                            count={personTasks.urgent.length}
                                            alert
                                        >
                                            {rows(personTasks.urgent)}
                                        </Section>
                                    )}
                                    <Section
                                        name='Current tasks'
                                        count={personTasks.current.length}
                                        empty='Nothing to do right now.'
                                    >
                                        {rows(personTasks.current)}
                                    </Section>
                                    <Section
                                        name='Recurring tasks'
                                        count={personTasks.recurring.length}
                                        empty='No recurring tasks.'
                                    >
                                        {rows(personTasks.recurring)}
                                    </Section>
                                    {managed.length > 0 && (
                                        <Section
                                            name={
                                                view.kind === 'person' && view.id === me.username
                                                    ? 'Projects I manage'
                                                    : 'Projects they manage'
                                            }
                                            count={managed.length}
                                        >
                                            <ManagedProjects
                                                projects={managed}
                                                tasks={tasks}
                                                today={today}
                                            />
                                        </Section>
                                    )}
                                </>
                            )}
                            {!personTasks && groups.length === 0 && (
                                <Paper variant='outlined' sx={{ p: 5, textAlign: 'center' }}>
                                    <Typography sx={{ color: 'text.secondary' }}>
                                        Nothing to do.
                                    </Typography>
                                </Paper>
                            )}
                            {groups.map((group) => (
                                <Section
                                    key={group.name}
                                    name={group.name}
                                    count={group.tasks.length}
                                    alert={group.name === 'Urgent' || group.name === 'Overdue'}
                                >
                                    {rows(group.tasks)}
                                </Section>
                            ))}
                        </>
                    )}

                    {done.length > 0 && (
                        <Box sx={{ mt: 2 }}>
                            <Button
                                size='small'
                                color='inherit'
                                onClick={() => setShowFinished(!showFinished)}
                                sx={{ mb: 1, color: 'text.secondary' }}
                            >
                                {showFinished ? 'Hide finished' : `Show finished (${done.length})`}
                            </Button>
                            {showFinished && (
                                <Section name='Finished' count={done.length}>
                                    {rows(done)}
                                </Section>
                            )}
                        </Box>
                    )}
                </Box>
            </Stack>

            {renderDialog()}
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

    function viewTitle(): string {
        switch (view.kind) {
            case 'person':
                return view.id === me.username
                    ? 'My tasks'
                    : (members.find((m) => m.id === view.id)?.displayName ?? view.id);
            case 'tag':
                return `#${view.id}`;
            default:
                return 'All tasks';
        }
    }

    function renderDialog() {
        if (!data || !dialog) {
            return null;
        }
        const shared = { me, members, saving, error, onClose: () => openDialog(undefined) };
        switch (dialog.kind) {
            case 'task': {
                const { initial } = dialog;
                // The latest version, as its subtasks can be ticked while it is open.
                const task =
                    dialog.task && (tasks.find((t) => t.id === dialog.task?.id) ?? dialog.task);
                return (
                    <TaskDialog
                        {...shared}
                        task={task}
                        initial={initial}
                        projects={projects}
                        tags={countTags(tasks).map(({ tag }) => tag)}
                        onSetSubtaskDone={(id, isDone) =>
                            task && void onSetSubtaskDone(task, id, isDone)
                        }
                        onSave={(fields) => void onSaveTask(fields, task)}
                        onDelete={() => task && void onDeleteTask(task)}
                    />
                );
            }
            case 'project': {
                const { project: existing, initial, addThread } = dialog;
                return (
                    <ProjectDialog
                        {...shared}
                        project={existing}
                        initial={initial}
                        addThread={addThread}
                        onSave={(fields) => void onSaveProject(fields, existing)}
                        onDelete={() => existing && void onDeleteProject(existing)}
                    />
                );
            }
            case 'team':
                return (
                    <TeamDialog
                        {...shared}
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
                            })
                        }
                        onRemove={(member) =>
                            void save(async () => {
                                await removeTeamMember(member.id);
                                setData({
                                    ...data,
                                    members: members.filter((m) => m.id !== member.id),
                                });
                            })
                        }
                    />
                );
        }
    }
}
