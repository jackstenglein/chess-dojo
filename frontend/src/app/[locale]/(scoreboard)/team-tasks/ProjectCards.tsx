import { Link } from '@/components/navigation/Link';
import { TeamProject, TeamTask } from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { Add } from '@mui/icons-material';
import { Box, ButtonBase, Stack, Typography } from '@mui/material';
import { PROJECT_COLOR_CODES, ProjectIcon, projectTint } from './projectColors';
import { TaskCounts } from './TaskCounts';
import { viewHref } from './taskView';

/** Projects as cards in their own color, each linking to its page. */
export function ProjectCards({
    projects,
    tasks,
    today,
    onAdd,
    inRow,
}: {
    projects: TeamProject[];
    tasks: TeamTask[];
    today: string;
    /** Opens the form for a new project, for those who can add one. */
    onAdd?: () => void;
    /** Whether to show them in one row to swipe through on phones. */
    inRow?: boolean;
}) {
    return (
        <Box
            sx={{
                display: 'grid',
                gap: 1.5,
                gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' },
                ...(inRow && {
                    gridTemplateColumns: { md: 'repeat(2, minmax(0, 1fr))' },
                    gridAutoFlow: { xs: 'column', md: 'row' },
                    gridAutoColumns: { xs: 'min(78%, 300px)', md: 'auto' },
                    // Lets the next card show at the edge of the screen.
                    mx: { xs: -2, sm: -3, md: 0 },
                    px: { xs: 2, sm: 3, md: 0 },
                    scrollPaddingInline: { xs: '16px', sm: '24px' },
                    overflowX: { xs: 'auto', md: 'visible' },
                    scrollSnapType: { xs: 'x mandatory', md: 'none' },
                    scrollbarWidth: 'none',
                    '&::-webkit-scrollbar': { display: 'none' },
                    '& > *': { scrollSnapAlign: 'start' },
                }),
            }}
        >
            {projects.map((project) => {
                const own = tasks.filter((t) => t.projectId === project.id);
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
                            <ProjectIcon color={project.color} />
                            <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                                <Typography
                                    sx={{
                                        fontWeight: 600,
                                        lineHeight: 1.3,
                                        overflowWrap: 'anywhere',
                                    }}
                                >
                                    {project.name}
                                </Typography>
                                <TaskCounts tasks={own} today={today} name={project.ownerName} />
                            </Box>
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
