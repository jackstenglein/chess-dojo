import { Link } from '@/components/navigation/Link';
import { FolderOutlined, FormatListBulleted, GroupsOutlined, Person } from '@mui/icons-material';
import { BottomNavigation, BottomNavigationAction, Paper } from '@mui/material';
import { ReactNode } from 'react';
import { TaskView, viewHref } from './taskView';

/** How much room the tabs take up at the bottom of the screen. */
export const PHONE_TABS_HEIGHT = 64;

/** The main views as tabs at the bottom of the screen, within reach of a thumb. */
export function PhoneTabs({ view, username }: { view: TaskView; username: string }) {
    const tabs: { label: string; icon: ReactNode; to: TaskView; selected: boolean }[] = [
        {
            label: 'My tasks',
            icon: <Person />,
            to: { kind: 'person', id: username },
            selected: view.kind === 'person' && view.id === username,
        },
        {
            label: 'All tasks',
            icon: <FormatListBulleted />,
            to: { kind: 'all' },
            selected: view.kind === 'all' || view.kind === 'tag',
        },
        {
            label: 'Projects',
            icon: <FolderOutlined />,
            to: { kind: 'projects' },
            selected: view.kind === 'projects' || view.kind === 'project',
        },
        {
            label: 'People',
            icon: <GroupsOutlined />,
            to: { kind: 'people' },
            selected: view.kind === 'people' || (view.kind === 'person' && view.id !== username),
        },
    ];

    return (
        <Paper
            component='nav'
            aria-label='Task lists'
            square
            elevation={8}
            sx={{
                position: 'fixed',
                bottom: 0,
                left: 0,
                right: 0,
                zIndex: 'appBar',
                borderTop: 1,
                borderColor: 'divider',
                pb: 'env(safe-area-inset-bottom)',
            }}
        >
            <BottomNavigation
                showLabels
                value={tabs.findIndex((t) => t.selected)}
                sx={{ height: PHONE_TABS_HEIGHT, bgcolor: 'transparent' }}
            >
                {tabs.map(({ label, icon, to, selected }) => (
                    <BottomNavigationAction
                        key={label}
                        component={Link}
                        href={viewHref(to)}
                        label={label}
                        icon={icon}
                        aria-current={selected ? 'page' : undefined}
                        sx={{ minWidth: 0, textDecoration: 'none' }}
                    />
                ))}
            </BottomNavigation>
        </Paper>
    );
}
