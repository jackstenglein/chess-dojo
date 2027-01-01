import { TeamProject, TeamTask } from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { Add, FormatListBulleted, Person } from '@mui/icons-material';
import { Box, ButtonBase, Stack, Typography } from '@mui/material';
import { ReactNode } from 'react';
import { ProjectDot } from './projectColors';

/** What the page shows: the user's tasks, everyone's, or those of one project. */
export type TaskView = { kind: 'mine' | 'all' } | { kind: 'project'; id: string };

/** Picks what the page shows. A list beside the tasks, or a row above them on phones. */
export function ProjectNav({
    view,
    projects,
    tasks,
    username,
    onChange,
    onAddProject,
}: {
    view: TaskView;
    projects: TeamProject[];
    tasks: TeamTask[];
    username: string;
    onChange: (view: TaskView) => void;
    /** Opens the form for a new project, for those who can add one. */
    onAddProject?: () => void;
}) {
    const open = tasks.filter((t) => t.status === 'open');

    return (
        <Stack
            component='nav'
            aria-label='Projects'
            direction={{ xs: 'row', md: 'column' }}
            sx={{
                gap: { xs: 1, md: 0.25 },
                width: { md: 250 },
                flexShrink: 0,
                overflowX: { xs: 'auto', md: 'visible' },
                // Lets the row scroll to the edges of the screen on phones.
                mx: { xs: -2, sm: -3, md: 0 },
                px: { xs: 2, sm: 3, md: 0 },
                pb: { xs: 1, md: 0 },
            }}
        >
            <NavItem
                icon={<Person fontSize='small' />}
                label='My tasks'
                count={open.filter((t) => t.assignee === username).length}
                selected={view.kind === 'mine'}
                onClick={() => onChange({ kind: 'mine' })}
            />
            <NavItem
                icon={<FormatListBulleted fontSize='small' />}
                label='All tasks'
                count={open.length}
                selected={view.kind === 'all'}
                onClick={() => onChange({ kind: 'all' })}
            />
            <Typography
                variant='overline'
                component='h2'
                sx={{
                    display: { xs: 'none', md: 'block' },
                    mt: 2,
                    px: 1.5,
                    color: 'text.secondary',
                }}
            >
                Projects
            </Typography>
            {projects.map((project) => (
                <NavItem
                    key={project.id}
                    icon={<ProjectDot color={project.color} />}
                    label={project.name}
                    detail={project.ownerName}
                    count={open.filter((t) => t.projectId === project.id).length}
                    selected={view.kind === 'project' && view.id === project.id}
                    onClick={() => onChange({ kind: 'project', id: project.id })}
                />
            ))}
            {onAddProject && (
                <NavItem
                    icon={<Add fontSize='small' />}
                    label='New project'
                    selected={false}
                    onClick={onAddProject}
                />
            )}
        </Stack>
    );
}

/** One choice in the list. */
function NavItem({
    icon,
    label,
    detail,
    count,
    selected,
    onClick,
}: {
    icon: ReactNode;
    label: string;
    /** A second line, left out on phones. */
    detail?: string;
    count?: number;
    selected: boolean;
    onClick: () => void;
}) {
    return (
        <ButtonBase
            onClick={onClick}
            aria-current={selected ? 'page' : undefined}
            sx={{
                flexShrink: 0,
                gap: { xs: 1, md: 1.5 },
                px: 1.5,
                py: 1,
                minHeight: 40,
                borderRadius: { xs: 5, md: 2 },
                border: { xs: 1, md: 0 },
                borderColor: { xs: selected ? 'primary.main' : 'divider' },
                justifyContent: 'flex-start',
                textAlign: 'left',
                bgcolor: selected ? 'action.selected' : undefined,
                '&:hover': { bgcolor: selected ? 'action.selected' : 'action.hover' },
            }}
        >
            <Box
                sx={{
                    width: { md: 20 },
                    display: 'flex',
                    justifyContent: 'center',
                    color: selected ? 'primary.main' : 'text.secondary',
                }}
            >
                {icon}
            </Box>
            <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                <Typography noWrap sx={{ fontWeight: selected ? 600 : undefined }}>
                    {label}
                </Typography>
                {detail && (
                    <Typography
                        variant='caption'
                        noWrap
                        sx={{
                            display: { xs: 'none', md: 'block' },
                            color: 'text.secondary',
                            lineHeight: 1.3,
                        }}
                    >
                        {detail}
                    </Typography>
                )}
            </Box>
            {!!count && (
                <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                    {count}
                </Typography>
            )}
        </ButtonBase>
    );
}
