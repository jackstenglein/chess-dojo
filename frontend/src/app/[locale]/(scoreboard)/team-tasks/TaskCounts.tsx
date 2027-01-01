import { TeamTask } from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { Stack, Typography } from '@mui/material';

/** How many of the tasks are open, overdue and due today. */
export function TaskCounts({ tasks, today }: { tasks: TeamTask[]; today: string }) {
    const open = tasks.filter((t) => t.status === 'open');
    const late = open.filter((t) => t.dueDate && t.dueDate < today).length;
    const dueToday = open.filter((t) => t.dueDate === today).length;
    return (
        <Stack direction='row' sx={{ flexWrap: 'wrap', columnGap: 1.25, color: 'text.secondary' }}>
            <Typography variant='body2'>
                {open.length ? `${open.length} open` : 'Nothing open'}
            </Typography>
            {late > 0 && (
                <Typography variant='body2' sx={{ color: 'error.main', fontWeight: 600 }}>
                    {late} overdue
                </Typography>
            )}
            {dueToday > 0 && (
                <Typography variant='body2' sx={{ color: 'success.main', fontWeight: 600 }}>
                    {dueToday} today
                </Typography>
            )}
        </Stack>
    );
}
