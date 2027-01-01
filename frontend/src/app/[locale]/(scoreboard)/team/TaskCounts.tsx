import { TeamTask } from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { Box, Typography } from '@mui/material';

/** How many of the tasks are open and overdue, after who they are for if that is given. */
export function TaskCounts({
    tasks,
    today,
    name,
}: {
    tasks: TeamTask[];
    today: string;
    name?: string;
}) {
    const open = tasks.filter((t) => t.status === 'open');
    const late = open.filter((t) => t.dueDate && t.dueDate < today).length;
    return (
        <Typography variant='body2' noWrap sx={{ color: 'text.secondary' }}>
            {name && `${name} · `}
            {open.length} open
            {late > 0 && (
                <>
                    {' · '}
                    <Box component='span' sx={{ color: 'error.main' }}>
                        {late} overdue
                    </Box>
                </>
            )}
        </Typography>
    );
}
