import { GrantableRole, UserRoles } from '@/api/userApi';

interface Role {
    name: string;
    /** The color of the role's dot. */
    color: string;
    /** What members with the role can do. */
    description: string;
}

/** Full admins are listed, but the site cannot make or remove them. */
export const ADMIN_ROLE: Role & { key: 'isAdmin' } = {
    key: 'isAdmin',
    name: 'Admin',
    color: '#e53935',
    description:
        'Can do everything, including changing roles. For safety, full admins can only be added or removed in the database.',
};

/** The roles that can be granted on the site. */
export const GRANTABLE_ROLES: (Role & { key: GrantableRole })[] = [
    {
        key: 'isJuniorAdmin',
        name: 'Junior admin',
        color: '#fb8c00',
        description:
            "Can manage banners and What's New cards, and see the landing pages page, which includes sign-up emails.",
    },
    {
        key: 'isCalendarAdmin',
        name: 'Calendar admin',
        color: '#1e88e5',
        description: 'Can create, edit and delete Dojo events and live classes on the calendar.',
    },
    {
        key: 'isTournamentAdmin',
        name: 'Tournament admin',
        color: '#8e24aa',
        description:
            'Can run the Open Classical and round robins: pairings, results, withdrawals and bans.',
    },
    {
        key: 'isCoach',
        name: 'Coach',
        color: '#43a047',
        description:
            "Has the coach badge and the coach portal, can sell courses and coaching sessions, and can see members' puzzle stats. To let someone post a class's homework, use Class coaches below.",
    },
    {
        key: 'isBetaTester',
        name: 'Beta tester',
        color: '#00acc1',
        description: 'Has the beta tester badge on their profile. No extra access.',
    },
];

/** Returns the members with the role, by name. */
export function membersWithRole(users: UserRoles[], role: keyof UserRoles): UserRoles[] {
    return users
        .filter((user) => user[role])
        .sort((a, b) => a.displayName.localeCompare(b.displayName));
}
