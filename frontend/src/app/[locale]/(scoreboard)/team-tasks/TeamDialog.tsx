import { useMemberSearch } from '@/hooks/useMemberSearch';
import Avatar from '@/profile/Avatar';
import {
    TEAM_ROLES,
    TeamMember,
    TeamRole,
} from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { Close } from '@mui/icons-material';
import {
    Alert,
    Autocomplete,
    Button,
    DialogActions,
    DialogContent,
    DialogTitle,
    IconButton,
    MenuItem,
    Stack,
    TextField,
    Typography,
} from '@mui/material';
import { useState } from 'react';
import { FormDialog } from './FormDialog';

const ROLE_NAMES: Record<TeamRole, string> = { manager: 'Manager', member: 'Member' };

/** Lets managers add people to the team, pick their roles and remove them. */
export function TeamDialog({
    members,
    saving,
    error,
    onSet,
    onRemove,
    onClose,
}: {
    members: TeamMember[];
    saving: boolean;
    /** What went wrong with the last change, shown here as the dialog covers the page. */
    error: string;
    onSet: (username: string, role: TeamRole) => void;
    onRemove: (member: TeamMember) => void;
    onClose: () => void;
}) {
    const [query, setQuery] = useState('');
    const options = useMemberSearch(query);
    const onTeam = new Set(members.map((m) => m.id));

    return (
        <FormDialog open onClose={onClose}>
            <DialogTitle>Team</DialogTitle>
            <DialogContent>
                <Typography variant='body2' sx={{ color: 'text.secondary', mb: 2 }}>
                    Managers give out tasks, add projects and can change everything. Members see all
                    tasks, tick off their own, add tasks for themselves and run the projects they
                    are in charge of.
                </Typography>
                <Autocomplete
                    value={null}
                    inputValue={query}
                    onInputChange={(_, value, reason) =>
                        setQuery(reason === 'selectOption' ? '' : value)
                    }
                    onChange={(_, user) => user && onSet(user.username, 'member')}
                    options={options}
                    // The search already matched the members, also by their other usernames.
                    filterOptions={(o) => o}
                    getOptionLabel={(o) => o.displayName || o.username}
                    getOptionKey={(o) => o.username}
                    getOptionDisabled={(o) => onTeam.has(o.username)}
                    noOptionsText={query.trim() ? 'Nobody found' : 'Type a name'}
                    disabled={saving}
                    renderInput={(params) => (
                        <TextField {...params} size='small' placeholder='Add someone by name' />
                    )}
                    sx={{ mb: 2 }}
                />
                {error && (
                    <Alert severity='error' sx={{ mb: 2 }}>
                        {error}
                    </Alert>
                )}
                <Stack spacing={1}>
                    {members.map((member) => (
                        <Stack
                            key={member.id}
                            direction='row'
                            spacing={1.5}
                            sx={{ alignItems: 'center' }}
                        >
                            <Avatar
                                username={member.id}
                                displayName={member.displayName}
                                size={32}
                            />
                            <Typography noWrap sx={{ flexGrow: 1 }}>
                                {member.displayName}
                            </Typography>
                            <TextField
                                select
                                size='small'
                                value={member.role}
                                disabled={saving}
                                onChange={(e) => onSet(member.id, e.target.value as TeamRole)}
                                slotProps={{
                                    htmlInput: { 'aria-label': `Role of ${member.displayName}` },
                                }}
                                sx={{ width: 125, flexShrink: 0 }}
                            >
                                {TEAM_ROLES.map((role) => (
                                    <MenuItem key={role} value={role}>
                                        {ROLE_NAMES[role]}
                                    </MenuItem>
                                ))}
                            </TextField>
                            <IconButton
                                aria-label={`Remove ${member.displayName}`}
                                disabled={saving}
                                onClick={() => onRemove(member)}
                            >
                                <Close />
                            </IconButton>
                        </Stack>
                    ))}
                </Stack>
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose}>Done</Button>
            </DialogActions>
        </FormDialog>
    );
}
