import { renderWithIntl } from '@/i18n/intl.test';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ProfileButton from './ProfileButton';

const auth = vi.hoisted(() => ({ user: { isAdmin: false, isCoach: false } }));
vi.mock('@/auth/Auth', () => ({ useAuth: () => auth }));
vi.mock('@/api/Api', () => ({ useApi: () => ({}) }));
vi.mock('@/api/cache/Cache', () => ({ useCache: () => ({}) }));

function openMenu(user: typeof auth.user) {
    auth.user = user;
    renderWithIntl(<ProfileButton />);
    fireEvent.click(screen.getByTestId('navbar-profile-button'));
}

describe('ProfileButton', () => {
    afterEach(cleanup);

    it('links to Admin directly below Coach Portal for a coach who is an admin', () => {
        openMenu({ isAdmin: true, isCoach: true });
        const admin = screen.getByRole('menuitem', { name: 'Admin Portal' });
        expect(admin).toHaveAttribute('href', '/admin');
        expect(screen.getByRole('menuitem', { name: 'Coach Portal' }).nextElementSibling).toBe(
            admin,
        );
    });

    it('shows Admin to an admin who is not a coach', () => {
        openMenu({ isAdmin: true, isCoach: false });
        expect(screen.getByRole('menuitem', { name: 'Admin Portal' })).toHaveAttribute(
            'href',
            '/admin',
        );
    });

    it.each([false, true])('hides Admin from a non-admin with isCoach=%s', (isCoach) => {
        openMenu({ isAdmin: false, isCoach });
        expect(screen.getByRole('menu')).toBeVisible();
        expect(screen.queryByRole('menuitem', { name: 'Admin Portal' })).toBeNull();
    });
});
