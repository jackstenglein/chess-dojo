import { Link } from '@/components/navigation/Link';
import Avatar from '@/profile/Avatar';
import { TeamProject, TeamTask } from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { Add, ChevronRight, Folder } from '@mui/icons-material';
import { Box, ButtonBase, Stack, Typography } from '@mui/material';
import { PROJECT_COLOR_CODES, projectTint } from './projectColors';
import { TaskCounts } from './TaskCounts';
import { nextTask } from './taskGroups';
import { viewHref } from './taskView';

/** Projects as cards in their own color, each linking to its page. */
export function ProjectCards({
    projects,
    tasks,
    today,
    onAdd,
}: {
    projects: TeamProject[];
    tasks: TeamTask[];
    today: string;
    /** Opens the form for a new project, for those who can add one. */
    onAdd?: () => void;
}) {
    return (
        <Box
            sx={{
                display: 'grid',
                gap: 1.5,
                gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' },
            }}
        >
            {projects.map((project) => {
                const own = tasks.filter((t) => t.projectId === project.id);
                const next = nextTask(own);
                return (
                    <ButtonBase
                        key={project.id}
                        component={Link}
                        href={viewHref({ kind: 'project', id: project.id })}
                        sx={{
                            ...cardStyle,
                            background: projectTint(project.color),
                            borderColor: 'divider',
                            '&:hover': { borderColor: PROJECT_COLOR_CODES[project.color] },
                        }}
                    >
                        <Stack direction='row' sx={{ alignItems: 'center', gap: 1.5 }}>
                            <Box
                                sx={{
                                    display: 'grid',
                                    placeItems: 'center',
                                    flexShrink: 0,
                                    width: 44,
                                    height: 44,
                                    borderRadius: 2.5,
                                    color: '#fff',
                                    bgcolor: PROJECT_COLOR_CODES[project.color],
                                }}
                            >
                                <Folder />
                            </Box>
                            <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                                <Typography
                                    sx={{
                                        fontSize: '1.1rem',
                                        fontWeight: 600,
                                        lineHeight: 1.3,
                                        overflowWrap: 'anywhere',
                                    }}
                                >
                                    {project.name}
                                </Typography>
                                <TaskCounts tasks={own} today={today} />
                            </Box>
                            <ChevronRight sx={{ color: 'text.secondary' }} />
                        </Stack>
                        <Stack direction='row' sx={{ alignItems: 'center', gap: 1, mt: 1.5 }}>
                            <Avatar
                                username={project.owner}
                                displayName={project.ownerName}
                                size={24}
                            />
                            <Typography variant='body2' noWrap sx={{ color: 'text.secondary' }}>
                                {project.ownerName}
                                {next && ` · Next: ${next.title}`}
                            </Typography>
                        </Stack>
                    </ButtonBase>
                );
            })}
            {onAdd && (
                <ButtonBase
                    onClick={onAdd}
                    sx={{
                        ...cardStyle,
                        display: 'flex',
                        gap: 1,
                        minHeight: 64,
                        color: 'text.secondary',
                        borderStyle: 'dashed',
                        borderColor: 'divider',
                        '&:hover': { bgcolor: 'action.hover' },
                    }}
                >
                    <Add />
                    New project
                </ButtonBase>
            )}
        </Box>
    );
}

const cardStyle = {
    display: 'block',
    p: 2,
    border: 1,
    borderRadius: 3,
    color: 'text.primary',
    textAlign: 'left',
    textDecoration: 'none',
    font: 'inherit',
};
