import {
    TASK_REPEAT_LABELS,
    TASK_REPEATS,
    TaskRepeat,
    TeamCaller,
    TeamMember,
    TeamTaskFields,
    teamToday,
} from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { MenuItem, Stack, TextField } from '@mui/material';

/** Picks who does a task, when it is due and how often it repeats. */
export function TaskFields({
    fields,
    onChange,
    me,
    members,
}: {
    fields: TeamTaskFields;
    onChange: (fields: TeamTaskFields) => void;
    me: TeamCaller;
    members: TeamMember[];
}) {
    return (
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ flexGrow: 1 }}>
            {me.role === 'manager' && (
                <TextField
                    select
                    fullWidth
                    size='small'
                    label='Who'
                    value={fields.assignee}
                    onChange={(e) => onChange({ ...fields, assignee: e.target.value })}
                >
                    {members.map((m) => (
                        <MenuItem key={m.id} value={m.id}>
                            {m.id === me.username ? 'Me' : m.displayName}
                        </MenuItem>
                    ))}
                </TextField>
            )}
            <TextField
                type='date'
                fullWidth
                size='small'
                label='Due'
                value={fields.dueDate}
                onChange={(e) =>
                    onChange({
                        ...fields,
                        dueDate: e.target.value,
                        // Without a due date there is nothing to repeat from.
                        repeat: e.target.value ? fields.repeat : 'none',
                    })
                }
                slotProps={{ inputLabel: { shrink: true } }}
            />
            <TextField
                select
                fullWidth
                size='small'
                label='Repeat'
                value={fields.repeat}
                onChange={(e) => {
                    const repeat = e.target.value as TaskRepeat;
                    onChange({
                        ...fields,
                        repeat,
                        dueDate: fields.dueDate || (repeat === 'none' ? '' : teamToday()),
                    });
                }}
            >
                {TASK_REPEATS.map((repeat) => (
                    <MenuItem key={repeat} value={repeat}>
                        {TASK_REPEAT_LABELS[repeat]}
                    </MenuItem>
                ))}
            </TextField>
        </Stack>
    );
}
