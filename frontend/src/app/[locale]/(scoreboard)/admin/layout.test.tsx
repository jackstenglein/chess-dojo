import { AuthStatus } from '@/auth/Auth';
import { renderWithIntl } from '@/i18n/intl.test';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminLayout from './layout';
import Page from './page';

const mocks = vi.hoisted(() => ({ auth: {}, pathname: '', replace: vi.fn() }));
vi.mock('@/auth/Auth', () => ({
    AuthStatus: { Loading: 'Loading', Authenticated: 'Authenticated' },
    useAuth: () => mocks.auth,
}));
vi.mock('@/hooks/useRouter', () => ({ useRouter: () => ({ replace: mocks.replace }) }));
vi.mock('@/i18n/navigation', () => ({ usePathname: () => mocks.pathname }));
vi.mock('@/loading/LoadingPage', () => ({ default: () => <div>loading</div> }));
vi.mock('@/components/navigation/Link', () => ({
    Link: ({ href, children }: { href: string; children: string }) => <a href={href}>{children}</a>,
}));

const ADMIN = { isAdmin: true };
const JUNIOR = { isAdmin: false, isJuniorAdmin: true };

function open(user: object | undefined, pathname: string) {
    mocks.auth = { status: AuthStatus.Authenticated, user };
    mocks.pathname = pathname;
    render(<AdminLayout>page</AdminLayout>);
    return screen.queryByText('page') !== null;
}

describe('admin pages', () => {
    beforeEach(() => mocks.replace.mockReset());
    afterEach(cleanup);

    it.each(['/admin', '/admin/banners', '/admin/whats-new', '/admin/landing-pages'])(
        'opens %s to junior admins',
        (pathname) => {
            expect(open(JUNIOR, pathname)).toBe(true);
            expect(mocks.replace).not.toHaveBeenCalled();
        },
    );

    it.each([
        '/admin/stats',
        '/admin/roles',
        '/admin/game-review',
        '/admin/blog/new',
        '/admin/courses',
        '/admin/courses/study',
        '/admin/some-new-page',
        '/admin/banners-old',
    ])('sends junior admins from %s to their list of tools', (pathname) => {
        expect(open(JUNIOR, pathname)).toBe(false);
        expect(mocks.replace).toHaveBeenCalledWith('/admin');
    });

    it('opens every page to admins', () => {
        expect(open(ADMIN, '/admin/stats')).toBe(true);
    });

    it.each([{ isAdmin: false }, undefined])('sends %j to their profile', (user) => {
        expect(open(user, '/admin/banners')).toBe(false);
        expect(mocks.replace).toHaveBeenCalledWith('/profile');
    });

    it('lists only the tools the user can open', () => {
        mocks.auth = { user: JUNIOR };
        renderWithIntl(<Page />);
        expect(screen.getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual([
            '/admin/landing-pages',
            '/admin/whats-new',
            '/admin/banners',
        ]);
        cleanup();
        mocks.auth = { user: ADMIN };
        renderWithIntl(<Page />);
        const courses = screen.getByRole('link', { name: 'Courses' });
        const reader = screen.getByRole('link', { name: 'Courses for Reader' });
        expect(reader).toHaveAttribute('href', '/admin/courses/study');
        const links = screen.getAllByRole('link');
        expect(links).toHaveLength(9);
        expect(links[links.indexOf(courses) + 1]).toBe(reader);
    });
});
