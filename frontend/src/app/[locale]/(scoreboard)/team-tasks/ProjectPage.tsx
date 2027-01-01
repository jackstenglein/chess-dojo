import Avatar from '@/profile/Avatar';
import {
    canRunProject,
    TeamCaller,
    TeamProject,
    TeamTask,
} from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { Add, Edit } from '@mui/icons-material';
import { Box, Button, IconButton, Stack, Tab, Tabs, Typography } from '@mui/material';
import { ReactNode, useState } from 'react';
import { LinkedText } from './LinkedText';
import { PROJECT_COLOR_CODES, projectTint } from './projectColors';
import { ProjectUpdates } from './ProjectUpdates';
import { Section } from './Section';
import { TaskCounts } from './TaskCounts';
import { groupByThread } from './taskGroups';
import { useIsPhone } from './useIsPhone';

type Part = 'tasks' | 'updates' | 'details';

/**
 * One project: its tasks, updates and details. Phones show one of these at a time. Give it
 * the id of the project as its key, so it starts over for another project.
 */
export function ProjectPage({
    project,
    tasks,
    today,
    me,
    rows,
    onNewTask,
    onEdit,
    onAddThread,
}: {
    project: TeamProject;
    /** The tasks in the project. */
    tasks: TeamTask[];
    today: string;
    me: TeamCaller;
    /** Shows tasks as rows. */
    rows: (tasks: TeamTask[]) => ReactNode;
    onNewTask: (threadId?: string) => void;
    onEdit: () => void;
    onAddThread: () => void;
}) {
    const isPhone = useIsPhone();
    const [part, setPart] = useState<Part>('tasks');
    const canEdit = canRunProject(me, project);
    // Hidden instead of left out, so an update that is being written is not lost.
    const show = (p: Part) => ({ display: isPhone && p !== part ? 'none' : 'block' });

    return (
        <>
            <Box
                sx={{
                    mb: { xs: 2.5, md: 3 },
                    border: 1,
                    borderColor: 'divider',
                    borderRadius: 3,
                    overflow: 'hidden',
                    background: projectTint(project.color),
                }}
            >
                <Stack direction='row' sx={{ alignItems: 'flex-start', gap: 1, p: 2, pb: 1.5 }}>
                    <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                        <Typography
                            variant='h5'
                            component='h2'
                            sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}
                        >
                            {project.name}
                        </Typography>
                        <TaskCounts tasks={tasks} today={today} />
                        <Stack direction='row' sx={{ alignItems: 'center', gap: 1, mt: 1.5 }}>
                            <Avatar
                                username={project.owner}
                                displayName={project.ownerName}
                                size={26}
                            />
                            <Typography variant='body2'>
                                {project.ownerName} is in charge
                            </Typography>
                        </Stack>
                    </Box>
                    {canEdit && (
                        <IconButton aria-label='Edit project' onClick={onEdit}>
                            <Edit />
                        </IconButton>
                    )}
                </Stack>
                {isPhone && (
                    <Tabs
                        value={part}
                        onChange={(_, next: Part) => setPart(next)}
                        variant='fullWidth'
                        textColor='inherit'
                        slotProps={{
                            indicator: {
                                sx: { height: 3, bgcolor: PROJECT_COLOR_CODES[project.color] },
                            },
                        }}
                    >
                        <Tab value='tasks' label='Tasks' sx={tabStyle} />
                        <Tab value='updates' label='Updates' sx={tabStyle} />
                        <Tab value='details' label='Details' sx={tabStyle} />
                    </Tabs>
                )}
            </Box>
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
                <Box sx={{ order: { lg: 1 } }}>
                    <Box sx={show('details')}>
                        {(project.details || canEdit || isPhone) && (
                            <Section
                                name='Details'
                                action={
                                    canEdit &&
                                    project.details && (
                                        <Button size='small' onClick={onEdit}>
                                            Edit
                                        </Button>
                                    )
                                }
                            >
                                {project.details ? (
                                    <Box sx={{ p: 2 }}>
                                        <LinkedText text={project.details} />
                                    </Box>
                                ) : !canEdit ? (
                                    <Typography sx={{ p: 2, color: 'text.secondary' }}>
                                        No details yet.
                                    </Typography>
                                ) : (
                                    <Button
                                        fullWidth
                                        startIcon={<Add />}
                                        onClick={onEdit}
                                        sx={{ py: 1.5, textTransform: 'none' }}
                                    >
                                        Add details or a vision
                                    </Button>
                                )}
                            </Section>
                        )}
                    </Box>
                    <Box sx={show('updates')}>
                        <ProjectUpdates project={project} me={me} />
                    </Box>
                </Box>
                <Box sx={show('tasks')}>
                    {groupByThread(project, tasks).map(({ thread, tasks: list }) => (
                        <Section
                            key={thread?.id ?? ''}
                            name={thread?.name ?? (project.threads.length ? 'General' : 'Tasks')}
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
                                aria-label={thread ? `Add task to ${thread.name}` : 'Add task'}
                            >
                                Add task
                            </Button>
                        </Section>
                    ))}
                    {canEdit && (
                        <Button startIcon={<Add />} onClick={onAddThread}>
                            New thread
                        </Button>
                    )}
                </Box>
            </Box>
        </>
    );
}

const tabStyle = { textTransform: 'none', fontSize: '1rem', fontWeight: 600 };
