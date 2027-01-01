import { Link } from '@/components/navigation/Link';
import Avatar from '@/profile/Avatar';
import { ProjectUpdate, TeamProject } from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { Close } from '@mui/icons-material';
import { Box, IconButton, Stack, Typography } from '@mui/material';
import { AttentionLabel } from './AttentionLabel';
import { LinkedText } from './LinkedText';
import { ProjectDot } from './projectColors';
import { viewHref } from './taskView';

const timeFormat = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
});

/** One update: who posted it, when and what. */
export function UpdateRow({
    update,
    project,
    disabled,
    onDelete,
}: {
    update: ProjectUpdate;
    /** The project to link to, or undefined where the page already shows that. */
    project?: TeamProject;
    disabled?: boolean;
    /** Deletes the update, for those who can. */
    onDelete?: () => void;
}) {
    return (
        <Stack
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
                <Stack
                    direction='row'
                    sx={{ alignItems: 'center', columnGap: 1, rowGap: 0.25, flexWrap: 'wrap' }}
                >
                    <Typography variant='body2' sx={{ fontWeight: 600 }}>
                        {update.authorName}
                    </Typography>
                    <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                        {timeFormat.format(new Date(update.createdAt))}
                    </Typography>
                    {update.important && <AttentionLabel text='Important' />}
                </Stack>
                <LinkedText text={update.text} />
                {project && (
                    <Link
                        href={`${viewHref({ kind: 'project', id: project.id })}&part=updates`}
                        color='text.secondary'
                        underline='hover'
                        variant='body2'
                        sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, mt: 0.75 }}
                    >
                        <ProjectDot color={project.color} size={8} />
                        {project.name}
                    </Link>
                )}
            </Box>
            {onDelete && (
                <IconButton
                    size='small'
                    aria-label={`Delete update by ${update.authorName}`}
                    disabled={disabled}
                    onClick={() => window.confirm('Delete this update?') && onDelete()}
                    sx={{ alignSelf: 'flex-start', color: 'text.secondary' }}
                >
                    <Close sx={{ fontSize: 16 }} />
                </IconButton>
            )}
        </Stack>
    );
}
