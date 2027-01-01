import { Subtask } from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { Checkbox, FormControlLabel, Stack } from '@mui/material';

/** The steps of a task, which can be ticked. */
export function Subtasks({
    subtasks,
    disabled,
    onSetDone,
}: {
    subtasks: Subtask[];
    disabled: boolean;
    onSetDone: (subtaskId: string, done: boolean) => void;
}) {
    return (
        <Stack>
            {subtasks.map(({ id, title, done }) => (
                <FormControlLabel
                    key={id}
                    label={title}
                    disabled={disabled}
                    control={
                        <Checkbox
                            size='small'
                            color='success'
                            checked={done}
                            onChange={(e) => onSetDone(id, e.target.checked)}
                            sx={{ py: 0.5 }}
                        />
                    }
                    slotProps={{
                        typography: {
                            variant: 'body2',
                            sx: {
                                overflowWrap: 'anywhere',
                                ...(done && {
                                    textDecoration: 'line-through',
                                    color: 'text.secondary',
                                }),
                            },
                        },
                    }}
                />
            ))}
        </Stack>
    );
}
