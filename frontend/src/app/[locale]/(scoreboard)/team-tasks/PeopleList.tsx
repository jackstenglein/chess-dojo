import { Link } from '@/components/navigation/Link';
import Avatar from '@/profile/Avatar';
import { TeamMember, TeamTask } from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { ChevronRight } from '@mui/icons-material';
import { Box, ButtonBase, Paper, Typography } from '@mui/material';
import { TaskCounts } from './TaskCounts';
import { viewHref } from './taskView';

/** Everyone on the team with how much they have to do, each linking to their page. */
export function PeopleList({
    members,
    tasks,
    today,
    username,
}: {
    members: TeamMember[];
    tasks: TeamTask[];
    today: string;
    username: string;
}) {
    return (
        <Paper variant='outlined' sx={{ overflow: 'hidden', borderRadius: 3 }}>
            {members.map((member) => (
                <ButtonBase
                    key={member.id}
                    component={Link}
                    href={viewHref({ kind: 'person', id: member.id })}
                    sx={{
                        width: 1,
                        gap: 2,
                        px: 2,
                        py: 1.5,
                        color: 'text.primary',
                        textAlign: 'left',
                        textDecoration: 'none',
                        '&:not(:last-of-type)': { borderBottom: 1, borderColor: 'divider' },
                        '&:hover': { bgcolor: 'action.hover' },
                    }}
                >
                    <Avatar username={member.id} displayName={member.displayName} size={44} />
                    <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                        <Typography noWrap sx={{ fontWeight: 600 }}>
                            {member.displayName}
                            {member.id === username && ' (me)'}
                        </Typography>
                        <TaskCounts
                            tasks={tasks.filter((t) => t.assignee === member.id)}
                            today={today}
                        />
                    </Box>
                    <ChevronRight sx={{ color: 'text.secondary' }} />
                </ButtonBase>
            ))}
        </Paper>
    );
}
