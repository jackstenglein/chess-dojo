import {
    canEditTask,
    TASK_REPEAT_LABELS,
    TeamCaller,
    TeamMember,
    TeamTask,
    TeamTaskFields,
    teamToday,
} from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import {
    Alert,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Stack,
    TextField,
    Typography,
} from '@mui/material';
import { useState } from 'react';
import { TaskFields } from './TaskFields';
import { dueLabel } from './taskGroups';

/** Shows a task, and lets those who can edit it change or delete it. */
export function TaskDialog({
    task,
    me,
    members,
    saving,
    error,
    onSave,
    onDelete,
    onClose,
}: {
    task: TeamTask;
    me: TeamCaller;
    members: TeamMember[];
    saving: boolean;
    /** What went wrong with the last change, shown here as the dialog covers the page. */
    error: string;
    onSave: (fields: TeamTaskFields) => void;
    onDelete: () => void;
    onClose: () => void;
}) {
    const [fields, setFields] = useState<TeamTaskFields>({
        title: task.title,
        notes: task.notes,
        assignee: task.assignee,
        dueDate: task.dueDate,
        repeat: task.repeat,
    });

    if (task.status === 'done' || !canEditTask(me, task)) {
        return (
            <Dialog open onClose={onClose} fullWidth maxWidth='sm'>
                <DialogTitle sx={{ overflowWrap: 'anywhere' }}>{task.title}</DialogTitle>
                <DialogContent>
                    <Typography sx={{ color: 'text.secondary' }}>
                        {[
                            task.assigneeName,
                            task.dueDate && dueLabel(task.dueDate, teamToday()),
                            task.repeat !== 'none' && TASK_REPEAT_LABELS[task.repeat],
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                    </Typography>
                    {task.notes && (
                        <Typography
                            sx={{ mt: 2, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
                        >
                            {task.notes}
                        </Typography>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={onClose}>Close</Button>
                </DialogActions>
            </Dialog>
        );
    }

    return (
        <Dialog open onClose={onClose} fullWidth maxWidth='sm'>
            <DialogTitle>Edit task</DialogTitle>
            <DialogContent>
                <Stack spacing={2} sx={{ pt: 1 }}>
                    {error && <Alert severity='error'>{error}</Alert>}
                    <TextField
                        label='Task'
                        value={fields.title}
                        onChange={(e) => setFields({ ...fields, title: e.target.value })}
                        slotProps={{ htmlInput: { maxLength: 200 } }}
                    />
                    <TaskFields fields={fields} onChange={setFields} me={me} members={members} />
                    <TextField
                        label='Notes'
                        multiline
                        minRows={3}
                        value={fields.notes}
                        onChange={(e) => setFields({ ...fields, notes: e.target.value })}
                        slotProps={{ htmlInput: { maxLength: 5000 } }}
                    />
                </Stack>
            </DialogContent>
            <DialogActions>
                <Button
                    color='error'
                    disabled={saving}
                    onClick={() => window.confirm('Delete this task?') && onDelete()}
                    sx={{ mr: 'auto' }}
                >
                    Delete
                </Button>
                <Button onClick={onClose}>Cancel</Button>
                <Button
                    variant='contained'
                    disabled={saving || !fields.title.trim()}
                    onClick={() => onSave(fields)}
                >
                    Save
                </Button>
            </DialogActions>
        </Dialog>
    );
}
