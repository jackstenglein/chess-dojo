import { Link } from '@/components/navigation/Link';
import { DashboardOutlined, FolderOutlined, GroupsOutlined, TaskAlt } from '@mui/icons-material';
import { BottomNavigation, BottomNavigationAction, Paper, Tab, Tabs } from '@mui/material';
import { ReactNode } from 'react';
import { TaskView, viewHref } from './taskView';

/** How much room the tabs take up at the bottom of the screen on phones. */
export const PHONE_TABS_HEIGHT = 64;

/** The main views as tabs: at the top, or on phones at the bottom, within reach of a thumb. */
export function ViewTabs({
    view,
    username,
    isPhone,
}: {
    view: TaskView;
    username: string;
    isPhone: boolean;
}) {
    const tabs: { label: string; icon: ReactNode; to: TaskView }[] = [
        { label: 'Dashboard', icon: <DashboardOutlined />, to: { kind: 'dashboard' } },
        { label: 'Tasks', icon: <TaskAlt />, to: { kind: 'person', id: username } },
        { label: 'Projects', icon: <FolderOutlined />, to: { kind: 'projects' } },
        { label: 'People', icon: <GroupsOutlined />, to: { kind: 'people' } },
    ];
    const selected = tabs.findIndex((t) => t.label === tabOf(view, username));

    if (!isPhone) {
        return (
            <Tabs component='nav' aria-label='Views' value={selected} sx={{ flexGrow: 1 }}>
                {tabs.map(({ label, to }, i) => (
                    <Tab
                        key={label}
                        component={Link}
                        href={viewHref(to)}
                        label={label}
                        role='link'
                        aria-current={i === selected ? 'page' : undefined}
                        sx={{ textTransform: 'none', fontSize: '1rem' }}
                    />
                ))}
            </Tabs>
        );
    }

    return (
        <Paper
            component='nav'
            aria-label='Views'
            square
            elevation={0}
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
                value={selected}
                sx={{ height: PHONE_TABS_HEIGHT, bgcolor: 'transparent' }}
            >
                {tabs.map(({ label, icon, to }, i) => (
                    <BottomNavigationAction
                        key={label}
                        component={Link}
                        href={viewHref(to)}
                        label={label}
                        icon={icon}
                        aria-current={i === selected ? 'page' : undefined}
                        sx={{ minWidth: 0, textDecoration: 'none' }}
                    />
                ))}
            </BottomNavigation>
        </Paper>
    );
}

/** Returns the label of the tab that a view belongs to. */
function tabOf(view: TaskView, username: string): string {
    switch (view.kind) {
        case 'dashboard':
            return 'Dashboard';
        case 'projects':
        case 'project':
            return 'Projects';
        case 'people':
            return 'People';
        case 'person':
            return view.id === username ? 'Tasks' : 'People';
        default:
            return 'Tasks';
    }
}
