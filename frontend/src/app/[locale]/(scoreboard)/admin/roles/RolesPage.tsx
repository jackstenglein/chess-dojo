'use client';

import { RequestSnackbar, useRequest } from '@/api/Request';
import { GrantableRole, listAdminRoles, putAdminRoles, UserRoles } from '@/api/userApi';
import { Link } from '@/components/navigation/Link';
import { useMemberSearch } from '@/hooks/useMemberSearch';
import LoadingPage from '@/loading/LoadingPage';
import Avatar from '@/profile/Avatar';
import { User } from '@jackstenglein/chess-dojo-common/src/database/user';
import { ArrowBack, Close, ExpandMore } from '@mui/icons-material';
import {
    Accordion,
    AccordionDetails,
    AccordionSummary,
    Autocomplete,
    Box,
    Button,
    Container,
    IconButton,
    Stack,
    TextField,
    Typography,
} from '@mui/material';
import { useEffect, useState } from 'react';
import { ClassCoaches } from './ClassCoaches';
import { ADMIN_ROLE, GRANTABLE_ROLES, membersWithRole } from './roles';

/** Lets admins see who has which role, and grant and remove roles. */
export function RolesPage() {
    const request = useRequest<UserRoles[]>();
    const saveRequest = useRequest<string>();

    useEffect(() => {
        if (request.isSent()) {
            return;
        }
        request.onStart();
        listAdminRoles()
            .then((resp) => request.onSuccess(resp.data.users))
            .catch((err: unknown) => request.onFailure(err));
    }, [request]);

    const users = request.data;

    const onChange = async (
        member: UserRoles,
        role: (typeof GRANTABLE_ROLES)[number],
        has: boolean,
    ) => {
        const name = member.displayName || member.username;
        if (!has && !window.confirm(`Remove the ${role.name} role from ${name}?`)) {
            return;
        }
        saveRequest.onStart();
        try {
            await putAdminRoles(member.username, { [role.key]: has });
            request.onSuccess([
                ...(users ?? []).filter((u) => u.username !== member.username),
                { ...member, [role.key]: has },
            ]);
            saveRequest.onSuccess(
                has ? `${name} is now a ${role.name}` : `${name} is no longer a ${role.name}`,
            );
        } catch (err) {
            saveRequest.onFailure(err);
        }
    };

    if (!users && !request.isFailure()) {
        return <LoadingPage />;
    }

    return (
        <Container maxWidth='md' sx={{ py: 5 }}>
            <RequestSnackbar request={request} />
            <RequestSnackbar request={saveRequest} showSuccess />

            <Button component={Link} href='/admin' startIcon={<ArrowBack />} sx={{ mb: 1 }}>
                Admin tools
            </Button>
            <Typography variant='h4' component='h1'>
                Roles
            </Typography>
            <Typography sx={{ color: 'text.secondary', mb: 3 }}>
                Open a role to see who has it and to add someone. Members see the change after they
                reload the site.
            </Typography>

            {users && (
                <>
                    {[ADMIN_ROLE, ...GRANTABLE_ROLES].map((role) => (
                        <RoleSection
                            key={role.key}
                            role={role}
                            members={membersWithRole(users, role.key)}
                            saving={saveRequest.isLoading()}
                            onChange={
                                role.key === 'isAdmin'
                                    ? undefined
                                    : (username, has) => onChange(username, role, has)
                            }
                            withRoles={(user) =>
                                users.find((u) => u.username === user.username) ?? toUserRoles(user)
                            }
                        />
                    ))}
                    <ClassCoaches />
                </>
            )}
        </Container>
    );
}

/** Returns a member who has no roles yet. */
function toUserRoles({ username, displayName, dojoCohort }: User): UserRoles {
    const none = Object.fromEntries(GRANTABLE_ROLES.map((r) => [r.key, false]));
    return {
        username,
        displayName,
        dojoCohort,
        isAdmin: false,
        ...(none as Record<GrantableRole, boolean>),
    };
}

function RoleSection({
    role,
    members,
    saving,
    onChange,
    withRoles,
}: {
    role: { key: string; name: string; color: string; description: string };
    members: UserRoles[];
    saving: boolean;
    /** Grants or removes the role. Not given for a role that cannot be changed here. */
    onChange?: (member: UserRoles, has: boolean) => Promise<void>;
    withRoles: (user: User) => UserRoles;
}) {
    const [query, setQuery] = useState('');
    const options = useMemberSearch(query);
    const has = new Set(members.map((m) => m.username));

    return (
        <Accordion
            variant='outlined'
            disableGutters
            slotProps={{ transition: { unmountOnExit: true }, heading: { component: 'h2' } }}
            data-testid={`role-${role.key}`}
        >
            <AccordionSummary expandIcon={<ExpandMore />}>
                <Stack direction='row' spacing={1.5} sx={{ alignItems: 'center', width: 1, pr: 1 }}>
                    <Box
                        sx={{
                            width: 14,
                            height: 14,
                            borderRadius: '50%',
                            bgcolor: role.color,
                            flexShrink: 0,
                        }}
                    />
                    <Typography component='span' sx={{ flexGrow: 1, fontWeight: 600 }}>
                        {role.name}
                    </Typography>
                    <Typography sx={{ color: 'text.secondary' }}>{members.length}</Typography>
                </Stack>
            </AccordionSummary>
            <AccordionDetails>
                <Typography variant='body2' sx={{ color: 'text.secondary', mb: 2 }}>
                    {role.description}
                </Typography>

                {onChange && (
                    <Autocomplete
                        value={null}
                        inputValue={query}
                        onInputChange={(_, value, reason) =>
                            setQuery(reason === 'selectOption' ? '' : value)
                        }
                        onChange={(_, user) => user && void onChange(withRoles(user), true)}
                        options={options}
                        // The search already matched the members, also by their other usernames.
                        filterOptions={(o) => o}
                        getOptionLabel={(o) => o.displayName || o.username}
                        getOptionKey={(o) => o.username}
                        getOptionDisabled={(o) => has.has(o.username)}
                        renderOption={({ key, ...props }, o) => (
                            <li key={key} {...props}>
                                {o.displayName || o.username}
                                {o.discordUsername && (
                                    <Typography
                                        variant='body2'
                                        sx={{ color: 'text.secondary', ml: 1 }}
                                    >
                                        {o.discordUsername}
                                    </Typography>
                                )}
                            </li>
                        )}
                        noOptionsText={query.trim() ? 'No members found' : 'Type a name'}
                        disabled={saving}
                        renderInput={(params) => (
                            <TextField
                                {...params}
                                size='small'
                                label={`Add someone as ${role.name}`}
                                placeholder='Search members by name'
                            />
                        )}
                        sx={{ mb: 2 }}
                    />
                )}

                {members.length === 0 && (
                    <Typography variant='body2'>Nobody has this role.</Typography>
                )}
                <Stack spacing={1}>
                    {members.map((member) => (
                        <Stack
                            key={member.username}
                            direction='row'
                            spacing={1.5}
                            sx={{ alignItems: 'center' }}
                        >
                            <Avatar
                                username={member.username}
                                displayName={member.displayName}
                                size={32}
                            />
                            <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                                <Link href={`/profile/${member.username}`}>
                                    {member.displayName || member.username}
                                </Link>
                                <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                                    {member.dojoCohort}
                                </Typography>
                            </Box>
                            {onChange && (
                                <IconButton
                                    aria-label={`Remove ${role.name} from ${member.displayName || member.username}`}
                                    disabled={saving}
                                    onClick={() => onChange(member, false)}
                                >
                                    <Close />
                                </IconButton>
                            )}
                        </Stack>
                    ))}
                </Stack>
            </AccordionDetails>
        </Accordion>
    );
}
