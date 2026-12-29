import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProfileAdminTab } from './ProfileAdminTab';

const api = vi.hoisted(() => ({
    getAdminUser: vi.fn(),
    putAdminRoles: vi.fn(),
    putAdminComplimentary: vi.fn(),
    deleteAdminComplimentary: vi.fn(),
}));
vi.mock('@/api/userApi', () => api);
vi.mock('@/loading/LoadingPage', () => ({ default: () => <div>loading</div> }));
vi.mock('@mui/x-date-pickers-pro', () => ({ DatePicker: () => null }));

async function show(user: object) {
    api.getAdminUser.mockResolvedValue({ data: { user, adminHints: { billingPath: 'none' } } });
    render(<ProfileAdminTab profileUsername='mahe' />);
    fireEvent.click(screen.getByRole('button', { name: 'Show details' }));
    await screen.findByText('Admin role');
}

describe('ProfileAdminTab admin role', () => {
    beforeEach(() => vi.clearAllMocks());
    afterEach(cleanup);

    it('makes a member a junior admin and takes the role back', async () => {
        api.putAdminRoles.mockImplementation((username: string, roles: object) =>
            Promise.resolve({ data: { username, isAdmin: false, ...roles } }),
        );
        await show({ username: 'mahe', isAdmin: false });
        const toggle = () => screen.getByRole<HTMLInputElement>('switch', { name: 'Junior admin' });
        expect(toggle().checked).toBe(false);

        fireEvent.click(toggle());
        await waitFor(() => expect(toggle().checked).toBe(true));
        expect(api.putAdminRoles).toHaveBeenLastCalledWith('mahe', { isJuniorAdmin: true });

        fireEvent.click(toggle());
        await waitFor(() => expect(toggle().checked).toBe(false));
        expect(api.putAdminRoles).toHaveBeenLastCalledWith('mahe', { isJuniorAdmin: false });
    });

    it('stays off when saving fails', async () => {
        api.putAdminRoles.mockRejectedValue(new Error('no'));
        await show({ username: 'mahe', isAdmin: false });
        fireEvent.click(screen.getByRole('switch', { name: 'Junior admin' }));
        await waitFor(() => expect(api.putAdminRoles).toHaveBeenCalled());
        expect(screen.getByRole<HTMLInputElement>('switch').checked).toBe(false);
    });

    it('has no switch for full admins', async () => {
        await show({ username: 'jack', isAdmin: true });
        expect(screen.queryByRole('switch')).toBeNull();
    });
});
