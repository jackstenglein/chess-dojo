import { createProjectUpdate, deleteProjectUpdate, listProjectUpdates } from '@/api/teamTaskApi';
import {
    canDeleteUpdate,
    MAX_UPDATE_LENGTH,
    ProjectUpdate,
    TeamCaller,
    TeamProject,
} from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { Check } from '@mui/icons-material';
import { Alert, Box, Button, Chip, Stack, TextField } from '@mui/material';
import { SyntheticEvent, useEffect, useState } from 'react';
import { errorMessage } from './errorMessage';
import { Section } from './Section';
import { UpdateRow } from './UpdateRow';
import { useIsPhone } from './useIsPhone';

/** How many updates are shown at first. */
const SHOWN = 3;

/**
 * The updates on a project and a box to post one, for anyone on the team. Give it the id of
 * the project as its key, so it starts over for another project.
 */
export function ProjectUpdates({ project, me }: { project: TeamProject; me: TeamCaller }) {
    const [updates, setUpdates] = useState<ProjectUpdate[]>();
    const [text, setText] = useState('');
    const [important, setImportant] = useState(false);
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
            const { data: update } = await createProjectUpdate(project.id, text, important);
            setUpdates((prev) => [update, ...(prev ?? [])]);
            setText('');
            setImportant(false);
        });
    };

    const onDelete = (update: ProjectUpdate) =>
        save(async () => {
            await deleteProjectUpdate(project.id, update.id);
            setUpdates((prev) => prev?.filter((u) => u.id !== update.id));
        });

    const shown = showAll ? updates : updates?.slice(0, SHOWN);

    return (
        <Section
            name='Updates'
            hideName={useIsPhone()}
            isEmpty={updates?.length === 0}
            empty='No updates yet.'
        >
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
                    <Stack
                        direction='row'
                        sx={{ alignItems: 'center', justifyContent: 'space-between', mt: 1 }}
                    >
                        <Chip
                            label='Important'
                            icon={important ? <Check /> : undefined}
                            color={important ? 'warning' : 'default'}
                            variant={important ? 'filled' : 'outlined'}
                            aria-pressed={important}
                            onClick={() => setImportant(!important)}
                        />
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
                <UpdateRow
                    key={update.id}
                    update={update}
                    disabled={saving}
                    onDelete={
                        canDeleteUpdate(me, update, project)
                            ? () => void onDelete(update)
                            : undefined
                    }
                />
            ))}
            {updates && updates.length > SHOWN && !showAll && (
                <Button fullWidth size='small' onClick={() => setShowAll(true)}>
                    Show older ({updates.length - SHOWN})
                </Button>
            )}
        </Section>
    );
}
