import { createProjectUpdate, deleteProjectUpdate, listProjectUpdates } from '@/api/teamTaskApi';
import Avatar from '@/profile/Avatar';
import {
    canDeleteUpdate,
    MAX_UPDATE_LENGTH,
    ProjectUpdate,
    TeamCaller,
    TeamProject,
} from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { Close } from '@mui/icons-material';
import { Alert, Box, Button, IconButton, Stack, TextField, Typography } from '@mui/material';
import { SyntheticEvent, useEffect, useState } from 'react';
import { errorMessage } from './errorMessage';
import { LinkedText } from './LinkedText';
import { Section } from './Section';

/** How many updates are shown at first. */
const SHOWN = 5;

const timeFormat = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
});

/**
 * The updates on a project and a box to post one, for anyone on the team. Give it the id of
 * the project as its key, so it starts over for another project.
 */
export function ProjectUpdates({ project, me }: { project: TeamProject; me: TeamCaller }) {
    const [updates, setUpdates] = useState<ProjectUpdate[]>();
    const [text, setText] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [showAll, setShowAll] = useState(false);

    useEffect(() => {
        listProjectUpdates(project.id)
            .then(({ data }) => setUpdates(data.updates))
            .catch((err: unknown) => setError(errorMessage(err)));
    }, [project.id]);

    const save = async (run: () => Promise<void>) => {
        setSaving(true);
        setError('');
        try {
            await run();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setSaving(false);
        }
    };

    const onPost = (e: SyntheticEvent) => {
        e.preventDefault();
        if (!text.trim() || saving) {
            return;
        }
        void save(async () => {
            const { data: update } = await createProjectUpdate(project.id, text);
            setUpdates((prev) => [update, ...(prev ?? [])]);
            setText('');
        });
    };

    const onDelete = (update: ProjectUpdate) =>
        save(async () => {
            await deleteProjectUpdate(project.id, update.id);
            setUpdates((prev) => prev?.filter((u) => u.id !== update.id));
        });

    const shown = showAll ? updates : updates?.slice(0, SHOWN);

    return (
        <Section name='Updates' count={updates?.length} empty='No updates yet.'>
            <Box
                component='form'
                onSubmit={onPost}
                sx={{ p: 2, borderBottom: 1, borderColor: 'divider' }}
            >
                <TextField
                    fullWidth
                    multiline
                    maxRows={10}
                    size='small'
                    placeholder='Share an update'
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    slotProps={{
                        htmlInput: {
                            maxLength: MAX_UPDATE_LENGTH,
                            'aria-label': 'Share an update',
                        },
                    }}
                />
                {text.trim() && (
                    <Stack direction='row' sx={{ justifyContent: 'flex-end', mt: 1 }}>
                        <Button type='submit' size='small' variant='contained' disabled={saving}>
                            Post
                        </Button>
                    </Stack>
                )}
                {error && (
                    <Alert severity='error' sx={{ mt: 1 }}>
                        {error}
                    </Alert>
                )}
            </Box>
            {shown?.map((update) => (
                <Stack
                    key={update.id}
                    component='article'
                    direction='row'
                    sx={{
                        gap: 1.5,
                        p: 2,
                        '&:not(:last-of-type)': { borderBottom: 1, borderColor: 'divider' },
                    }}
                >
                    <Avatar username={update.author} displayName={update.authorName} size={28} />
                    <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                        <Stack direction='row' sx={{ columnGap: 1, flexWrap: 'wrap' }}>
                            <Typography variant='body2' sx={{ fontWeight: 600 }}>
                                {update.authorName}
                            </Typography>
                            <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                                {timeFormat.format(new Date(update.createdAt))}
                            </Typography>
                        </Stack>
                        <LinkedText text={update.text} />
                    </Box>
                    {canDeleteUpdate(me, update, project) && (
                        <IconButton
                            size='small'
                            aria-label={`Delete update by ${update.authorName}`}
                            disabled={saving}
                            onClick={() =>
                                window.confirm('Delete this update?') && void onDelete(update)
                            }
                            sx={{ alignSelf: 'flex-start', color: 'text.secondary' }}
                        >
                            <Close sx={{ fontSize: 16 }} />
                        </IconButton>
                    )}
                </Stack>
            ))}
            {updates && updates.length > SHOWN && !showAll && (
                <Button fullWidth size='small' onClick={() => setShowAll(true)}>
                    Show older ({updates.length - SHOWN})
                </Button>
            )}
        </Section>
    );
}
