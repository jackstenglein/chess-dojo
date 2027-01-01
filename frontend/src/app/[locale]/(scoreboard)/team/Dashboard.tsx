import { listTeamUpdates } from '@/api/teamTaskApi';
import { Link } from '@/components/navigation/Link';
import {
    ProjectUpdate,
    TeamCaller,
    TeamProject,
    TeamTask,
} from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { Alert, Box, Button } from '@mui/material';
import { ReactNode, useEffect, useState } from 'react';
import { errorMessage } from './errorMessage';
import { ProjectCards } from './ProjectCards';
import { Section } from './Section';
import { importantFirst, openTasks } from './taskGroups';
import { viewHref } from './taskView';
import { UpdateRow } from './UpdateRow';

/** How much is shown. The rest is on the pages of people and projects. */
const SHOWN_TASKS = 4;
const SHOWN_UPDATES = 3;

/** Where everyone starts: the projects, what they have to do and what is new. */
export function Dashboard({
    me,
    projects,
    tasks,
    today,
    rows,
    onAddProject,
}: {
    me: TeamCaller;
    projects: TeamProject[];
    tasks: TeamTask[];
    today: string;
    /** Shows tasks as rows. */
    rows: (tasks: TeamTask[]) => ReactNode;
    /** Opens the form for a new project, for those who can add one. */
    onAddProject?: () => void;
}) {
    const [updates, setUpdates] = useState<ProjectUpdate[]>();
    const [error, setError] = useState('');

    useEffect(() => {
        listTeamUpdates()
            .then(({ data }) => setUpdates(importantFirst(data.updates, new Date())))
            .catch((err: unknown) => setError(errorMessage(err)));
    }, []);

    const mine = openTasks(tasks.filter((t) => t.assignee === me.username));

    return (
        <>
            {(projects.length > 0 || onAddProject) && (
                <Section name='Projects' plain>
                    <ProjectCards
                        projects={projects}
                        tasks={tasks}
                        today={today}
                        onAdd={projects.length === 0 ? onAddProject : undefined}
                        inRow
                    />
                </Section>
            )}
            <Box
                sx={{
                    display: 'grid',
                    columnGap: 3,
                    alignItems: 'start',
                    gridTemplateColumns: {
                        xs: 'minmax(0, 1fr)',
                        md: 'repeat(2, minmax(0, 1fr))',
                    },
                }}
            >
                <Section
                    name='My tasks'
                    isEmpty={mine.length === 0}
                    empty='Nothing to do right now.'
                    action={
                        mine.length > SHOWN_TASKS && (
                            <Button
                                component={Link}
                                href={viewHref({ kind: 'person', id: me.username })}
                                size='small'
                                sx={{ textTransform: 'none' }}
                            >
                                See all {mine.length}
                            </Button>
                        )
                    }
                >
                    {rows(mine.slice(0, SHOWN_TASKS))}
                </Section>
                {error ? (
                    <Alert severity='error'>{error}</Alert>
                ) : (
                    <Section
                        name='Updates'
                        isEmpty={updates?.length === 0}
                        empty='No updates yet. Post one on a project.'
                    >
                        {updates?.slice(0, SHOWN_UPDATES).map((update) => (
                            <UpdateRow
                                key={update.id}
                                update={update}
                                project={projects.find((p) => p.id === update.projectId)}
                            />
                        ))}
                    </Section>
                )}
            </Box>
        </>
    );
}
