import { Link } from '@/components/navigation/Link';
import { TeamProject, TeamTask } from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { ChevronRight } from '@mui/icons-material';
import { Box, ButtonBase, Typography } from '@mui/material';
import { ProjectDot } from './projectColors';
import { viewHref } from './taskView';

/** The projects someone is in charge of, each linking to its page. */
export function ManagedProjects({
    projects,
    tasks,
    today,
}: {
    projects: TeamProject[];
    tasks: TeamTask[];
    today: string;
}) {
    return projects.map((project) => {
        const open = tasks.filter((t) => t.status === 'open' && t.projectId === project.id);
        const late = open.filter((t) => t.dueDate && t.dueDate < today).length;
        return (
            <ButtonBase
                key={project.id}
                component={Link}
                href={viewHref({ kind: 'project', id: project.id })}
                sx={{
                    width: 1,
                    gap: 1.5,
                    px: 2,
                    py: 1.5,
                    color: 'text.primary',
                    textDecoration: 'none',
                    textAlign: 'left',
                    '&:not(:last-of-type)': { borderBottom: 1, borderColor: 'divider' },
                    '&:hover': { bgcolor: 'action.hover' },
                }}
            >
                <ProjectDot color={project.color} size={12} />
                <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                    <Typography sx={{ overflowWrap: 'anywhere' }}>{project.name}</Typography>
                    <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                        {open.length} open
                        {late > 0 && (
                            <Box component='span' sx={{ color: 'error.main', fontWeight: 600 }}>
                                {' '}
                                · {late} overdue
                            </Box>
                        )}
                    </Typography>
                </Box>
                <ChevronRight sx={{ color: 'text.secondary' }} />
            </ButtonBase>
        );
    });
}
