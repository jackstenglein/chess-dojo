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
import { PROJECT_COLOR_CODES, ProjectIcon } from './projectColors';
import { ProjectUpdates } from './ProjectUpdates';
import { Section } from './Section';
import { groupByThread } from './taskGroups';
import { useIsPhone } from './useIsPhone';

/** What phones show one at a time. */
export type ProjectPart = 'tasks' | 'updates' | 'details';

/**
 * One project: its tasks, updates and details. Phones show one of these at a time. Give it
 * the id of the project as its key, so it starts over for another project.
 */
export function ProjectPage({
    project,
    tasks,
    me,
    rows,
    onNewTask,
    onEdit,
    onAddThread,
    initialPart,
}: {
    project: TeamProject;
    /** The tasks in the project. */
    tasks: TeamTask[];
    me: TeamCaller;
    /** Shows tasks as rows. */
    rows: (tasks: TeamTask[]) => ReactNode;
    onNewTask: (threadId?: string) => void;
    onEdit: () => void;
    onAddThread: () => void;
    /** What phones show first. */
    initialPart: ProjectPart;
}) {
    const isPhone = useIsPhone();
    const [part, setPart] = useState(initialPart);
    const canEdit = canRunProject(me, project);
    // Hidden instead of left out, so an update that is being written is not lost.
    const show = (p: ProjectPart) => ({ display: isPhone && p !== part ? 'none' : 'block' });

    return (
        <>
            <Stack direction='row' sx={{ alignItems: 'center', gap: 1.5, mb: { xs: 1, md: 3 } }}>
                <ProjectIcon color={project.color} />
                <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                    <Typography
                        variant='h5'
                        component='h1'
                        sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}
                    >
                        {project.name}
                    </Typography>
                    <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                        {project.ownerName} is in charge
                    </Typography>
                </Box>
                {canEdit && (
                    <IconButton aria-label='Edit project' onClick={onEdit}>
                        <Edit fontSize='small' />
                    </IconButton>
                )}
            </Stack>
            {isPhone && (
                <Tabs
                    value={part}
                    onChange={(_, next: ProjectPart) => setPart(next)}
                    variant='fullWidth'
                    textColor='inherit'
                    sx={{ mb: 2.5, borderBottom: 1, borderColor: 'divider' }}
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
            <Box
                sx={{
                    display: 'grid',
                    columnGap: 3,
                    gridTemplateColumns: {
                        xs: 'minmax(0, 1fr)',
                        md: 'minmax(0, 1fr) 320px',
                    },
                }}
            >
                <Box sx={{ order: { md: 1 } }}>
                    <Box sx={show('details')}>
                        {(project.details || canEdit || isPhone) && (
                            <Section name='Details' hideName={isPhone}>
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
                            isEmpty={list.length === 0}
                            empty='No tasks.'
                            action={
                                <IconButton
                                    size='small'
                                    aria-label={thread ? `Add task to ${thread.name}` : 'Add task'}
                                    onClick={() => onNewTask(thread?.id)}
                                    sx={{ color: 'text.secondary' }}
                                >
                                    <Add fontSize='small' />
                                </IconButton>
                            }
                        >
                            {rows(list)}
                        </Section>
                    ))}
                    {canEdit && (
                        <Button
                            size='small'
                            startIcon={<Add />}
                            onClick={onAddThread}
                            sx={{ textTransform: 'none' }}
                        >
                            New thread
                        </Button>
                    )}
                </Box>
            </Box>
        </>
    );
}

const tabStyle = { textTransform: 'none', fontSize: '1rem', fontWeight: 600 };
