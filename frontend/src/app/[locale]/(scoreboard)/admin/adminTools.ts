import { isSiteContentAdmin } from '@jackstenglein/chess-dojo-common/src/database/user';
import { TEAM_TASKS_PATH } from '@jackstenglein/chess-dojo-common/src/teamTasks/api';

/** The tools listed on /admin. Those marked juniorAdmin are open to junior admins too. */
export const ADMIN_TOOLS: { href: string; label: string; juniorAdmin?: boolean }[] = [
    { href: TEAM_TASKS_PATH, label: 'Team' },
    { href: '/admin/stats', label: 'Site Stats' },
    { href: '/admin/roles', label: 'Roles' },
    { href: '/admin/landing-pages', label: 'Landing pages', juniorAdmin: true },
    { href: '/admin/whats-new', label: "What's New cards", juniorAdmin: true },
    { href: '/admin/banners', label: 'Banners', juniorAdmin: true },
    { href: '/admin/game-review', label: 'Update Sensei Review Groups' },
    { href: '/admin/blog', label: 'Blog posts' },
    { href: '/admin/courses', label: 'Courses' },
];

type AdminUser = Parameters<typeof isSiteContentAdmin>[0];

/** Returns the tools the user can open. */
export function adminToolsFor(user: AdminUser) {
    if (user?.isAdmin) {
        return ADMIN_TOOLS;
    }
    return isSiteContentAdmin(user) ? ADMIN_TOOLS.filter((tool) => tool.juniorAdmin) : [];
}

/**
 * Returns whether the user can open the given page under /admin. Junior admins get the
 * list of tools and their own tools; any other page, new ones included, needs an admin.
 * @param pathname The path of the page, without the locale.
 */
export function canOpenAdminPage(user: AdminUser, pathname: string): boolean {
    if (user?.isAdmin) {
        return true;
    }
    const path = pathname.replace(/\/+$/, '');
    return (
        isSiteContentAdmin(user) &&
        (path === '/admin' ||
            adminToolsFor(user).some(({ href }) => path === href || path.startsWith(`${href}/`)))
    );
}
