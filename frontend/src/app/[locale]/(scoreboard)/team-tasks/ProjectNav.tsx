import { Link } from '@/components/navigation/Link';
import Avatar from '@/profile/Avatar';
import {
    TeamMember,
    TeamProject,
    TeamTask,
} from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { Add, FormatListBulleted, Person, Tag } from '@mui/icons-material';
import { Box, ButtonBase, Stack, Typography } from '@mui/material';
import { ReactNode } from 'react';
import { ProjectDot } from './projectColors';
import { countTags } from './taskGroups';
import { TaskView, viewHref } from './taskView';

/** One choice: a view to go to. */
interface NavLink {
    view: TaskView;
    icon: ReactNode;
    label: string;
    /** A second line. */
    detail?: string;
    count: number;
}

/** Links to every view, in a list beside the tasks. Phones have tabs instead. */
export function ProjectNav({
    view,
    projects,
    members,
    tasks,
    username,
    onAddProject,
}: {
    view: TaskView;
    projects: TeamProject[];
    members: TeamMember[];
    tasks: TeamTask[];
    username: string;
    /** Opens the form for a new project, for those who can add one. */
    onAddProject?: () => void;
}) {
    const open = tasks.filter((t) => t.status === 'open');
    const isSelected = (other: TaskView) => viewHref(view) === viewHref(other);
    const assigned = (id: string) => open.filter((t) => t.assignee === id).length;

    const main: NavLink[] = [
        {
            view: { kind: 'person', id: username },
            icon: <Person fontSize='small' />,
            label: 'My tasks',
            count: assigned(username),
        },
        {
            view: { kind: 'all' },
            icon: <FormatListBulleted fontSize='small' />,
            label: 'All tasks',
            count: open.length,
        },
    ];
    const groups: { name: string; view?: TaskView; links: NavLink[]; onAdd?: () => void }[] = [
        {
            name: 'Projects',
            view: { kind: 'projects' },
            links: projects.map((p) => ({
                view: { kind: 'project', id: p.id },
                icon: <ProjectDot color={p.color} />,
                label: p.name,
                detail: p.ownerName,
                count: open.filter((t) => t.projectId === p.id).length,
            })),
            onAdd: onAddProject,
        },
        {
            name: 'People',
            view: { kind: 'people' },
            links: members
                .filter((m) => m.id !== username)
                .map((m) => ({
                    view: { kind: 'person', id: m.id },
                    icon: <Avatar username={m.id} displayName={m.displayName} size={22} />,
                    label: m.displayName,
                    count: assigned(m.id),
                })),
        },
        {
            name: 'Tags',
            links: countTags(tasks).map(({ tag, count }) => ({
                view: { kind: 'tag', id: tag },
                icon: <Tag sx={{ fontSize: 18 }} />,
                label: tag,
                count,
            })),
        },
    ];
    const shown = groups.filter((g) => g.links.length > 0 || g.onAdd);

    return (
        <Stack
            component='nav'
            aria-label='Task lists'
            sx={{ gap: 0.25, width: 250, flexShrink: 0 }}
        >
            {main.map((link) => (
                <NavItem key={link.label} {...link} selected={isSelected(link.view)} />
            ))}
            {shown.map(({ name, view: list, links, onAdd }) => (
                <Stack key={name} sx={{ gap: 0.25 }}>
                    <Typography
                        variant='overline'
                        component='h2'
                        sx={{ mt: 2, px: 1.5, color: 'text.secondary' }}
                    >
                        {list ? (
                            <Link href={viewHref(list)} color='inherit' underline='hover'>
                                {name}
                            </Link>
                        ) : (
                            name
                        )}
                    </Typography>
                    {links.map((link) => (
                        <NavItem
                            key={viewHref(link.view)}
                            {...link}
                            selected={isSelected(link.view)}
                        />
                    ))}
                    {onAdd && (
                        <ButtonBase onClick={onAdd} sx={itemStyle}>
                            <NavIcon>
                                <Add fontSize='small' />
                            </NavIcon>
                            <Typography>New project</Typography>
                        </ButtonBase>
                    )}
                </Stack>
            ))}
        </Stack>
    );
}

const itemStyle = {
    gap: 1.5,
    px: 1.5,
    py: 1,
    minHeight: 40,
    borderRadius: 2,
    color: 'text.primary',
    textDecoration: 'none',
    justifyContent: 'flex-start',
    textAlign: 'left',
    '&:hover': { bgcolor: 'action.hover' },
};

/** Lines up icons of different sizes. */
function NavIcon({ children }: { children: ReactNode }) {
    return (
        <Box
            sx={{
                width: 22,
                flexShrink: 0,
                display: 'flex',
                justifyContent: 'center',
                color: 'text.secondary',
            }}
        >
            {children}
        </Box>
    );
}

/** One link in the list beside the tasks. */
function NavItem({ view, icon, label, detail, count, selected }: NavLink & { selected: boolean }) {
    return (
        <ButtonBase
            component={Link}
            href={viewHref(view)}
            aria-current={selected ? 'page' : undefined}
            sx={{
                ...itemStyle,
                ...(selected && {
                    bgcolor: 'action.selected',
                    '&:hover': { bgcolor: 'action.selected' },
                }),
            }}
        >
            <NavIcon>{icon}</NavIcon>
            <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                <Typography noWrap sx={{ fontWeight: selected ? 600 : undefined }}>
                    {label}
                </Typography>
                {detail && (
                    <Typography
                        variant='caption'
                        noWrap
                        sx={{ display: 'block', color: 'text.secondary', lineHeight: 1.3 }}
                    >
                        {detail}
                    </Typography>
                )}
            </Box>
            {count > 0 && (
                <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                    {count}
                </Typography>
            )}
        </ButtonBase>
    );
}
