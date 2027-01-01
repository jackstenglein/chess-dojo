import {
    MAX_THREADS,
    PROJECT_COLORS,
    TeamCaller,
    TeamMember,
    TeamProject,
    TeamProjectFields,
} from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { Add, Check, Close } from '@mui/icons-material';
import {
    Alert,
    Button,
    ButtonBase,
    DialogActions,
    DialogContent,
    DialogTitle,
    IconButton,
    MenuItem,
    Stack,
    TextField,
    Typography,
} from '@mui/material';
import { SyntheticEvent, useState } from 'react';
import { FormDialog } from './FormDialog';
import { PROJECT_COLOR_CODES } from './projectColors';

/** Adds a project or changes one: its name, color, threads and who is in charge. */
export function ProjectDialog({
    project,
    initial,
    addThread,
    me,
    members,
    saving,
    error,
    onSave,
    onDelete,
    onClose,
}: {
    /** The project to change, or undefined to add one. */
    project?: TeamProject;
    /** What the form starts with. */
    initial: TeamProjectFields;
    /** Whether to start with an empty thread to name. */
    addThread?: boolean;
    me: TeamCaller;
    members: TeamMember[];
    saving: boolean;
    /** What went wrong with the last change, shown here as the dialog covers the page. */
    error: string;
    onSave: (fields: TeamProjectFields) => void;
    onDelete: () => void;
    onClose: () => void;
}) {
    const [fields, setFields] = useState({
        name: initial.name,
        owner: initial.owner,
        color: initial.color,
        details: initial.details,
    });
    // Each row has a key of its own, as new threads have no id yet.
    const [threads, setThreads] = useState(() => [
        ...initial.threads.map((t) => ({ ...t, key: t.id })),
        ...(addThread ? [{ id: '', name: '', key: 'new' }] : []),
    ]);
    const ready = fields.name.trim() !== '' && fields.owner !== '';

    const onSubmit = (e: SyntheticEvent) => {
        e.preventDefault();
        if (ready && !saving) {
            onSave({
                ...fields,
                threads: threads
                    .filter((t) => t.name.trim() !== '')
                    .map(({ id, name }) => ({ id, name })),
            });
        }
    };

    return (
        <FormDialog open onClose={onClose} slotProps={{ paper: { component: 'form', onSubmit } }}>
            <DialogTitle>{project ? 'Edit project' : 'New project'}</DialogTitle>
            <DialogContent>
                <Stack spacing={2.5} sx={{ pt: 1 }}>
                    {error && <Alert severity='error'>{error}</Alert>}
                    <TextField
                        autoFocus={!project}
                        label='Project name'
                        value={fields.name}
                        onChange={(e) => setFields({ ...fields, name: e.target.value })}
                        slotProps={{ htmlInput: { maxLength: 100 } }}
                    />
                    <TextField
                        select
                        label='Person in charge'
                        value={fields.owner}
                        disabled={me.role !== 'manager'}
                        onChange={(e) => setFields({ ...fields, owner: e.target.value })}
                        helperText='They can add threads and give out tasks in this project.'
                    >
                        {members.map((m) => (
                            <MenuItem key={m.id} value={m.id}>
                                {m.displayName}
                                {m.id === me.username && ' (me)'}
                            </MenuItem>
                        ))}
                    </TextField>

                    <Stack direction='row' role='group' aria-label='Color' sx={{ gap: 1 }}>
                        {PROJECT_COLORS.map((color) => (
                            <ButtonBase
                                key={color}
                                aria-label={color}
                                aria-pressed={fields.color === color}
                                onClick={() => setFields({ ...fields, color })}
                                sx={{
                                    width: 30,
                                    height: 30,
                                    borderRadius: '50%',
                                    color: 'common.white',
                                    bgcolor: PROJECT_COLOR_CODES[color],
                                }}
                            >
                                {fields.color === color && <Check fontSize='small' />}
                            </ButtonBase>
                        ))}
                    </Stack>

                    <TextField
                        label='Details or vision (optional)'
                        multiline
                        minRows={3}
                        maxRows={12}
                        value={fields.details}
                        onChange={(e) => setFields({ ...fields, details: e.target.value })}
                        helperText='The goal, the plan, links: anything the team should know.'
                        slotProps={{ htmlInput: { maxLength: 10000 } }}
                    />

                    <div>
                        <Typography variant='subtitle1' component='h3' sx={{ fontWeight: 600 }}>
                            Threads
                        </Typography>
                        <Typography variant='body2' sx={{ color: 'text.secondary', mb: 1.5 }}>
                            The lines of work in this project, such as Emails or Videos.
                        </Typography>
                        <Stack spacing={1}>
                            {threads.map((thread, i) => (
                                <Stack
                                    key={thread.key}
                                    direction='row'
                                    spacing={0.5}
                                    sx={{ alignItems: 'center' }}
                                >
                                    <TextField
                                        fullWidth
                                        size='small'
                                        autoFocus={thread.key.startsWith('new')}
                                        placeholder='Thread name'
                                        value={thread.name}
                                        onChange={(e) =>
                                            setThreads(
                                                threads.map((t) =>
                                                    t.key === thread.key
                                                        ? { ...t, name: e.target.value }
                                                        : t,
                                                ),
                                            )
                                        }
                                        slotProps={{
                                            htmlInput: {
                                                maxLength: 100,
                                                'aria-label': `Thread ${i + 1}`,
                                            },
                                        }}
                                    />
                                    <IconButton
                                        aria-label={`Remove thread ${thread.name || i + 1}`}
                                        onClick={() =>
                                            setThreads(threads.filter((t) => t.key !== thread.key))
                                        }
                                    >
                                        <Close fontSize='small' />
                                    </IconButton>
                                </Stack>
                            ))}
                        </Stack>
                        {threads.length < MAX_THREADS && (
                            <Button
                                startIcon={<Add />}
                                onClick={() =>
                                    setThreads([
                                        ...threads,
                                        { id: '', name: '', key: `new-${Date.now()}` },
                                    ])
                                }
                                sx={{ mt: 0.5 }}
                            >
                                Add thread
                            </Button>
                        )}
                    </div>
                </Stack>
            </DialogContent>
            <DialogActions
                sx={{
                    px: 3,
                    pt: 1.5,
                    pb: 'max(16px, env(safe-area-inset-bottom))',
                    borderTop: { xs: 1, md: 0 },
                    borderColor: { xs: 'divider' },
                }}
            >
                {project && me.role === 'manager' && (
                    <Button
                        color='error'
                        disabled={saving}
                        onClick={() => window.confirm('Delete this project?') && onDelete()}
                        sx={{ mr: 'auto' }}
                    >
                        Delete
                    </Button>
                )}
                <Button onClick={onClose}>Cancel</Button>
                <Button type='submit' variant='contained' disabled={saving || !ready}>
                    {project ? 'Save' : 'Add project'}
                </Button>
            </DialogActions>
        </FormDialog>
    );
}
