import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RolesPage } from './RolesPage';

const mocks = vi.hoisted(() => ({ list: vi.fn(), put: vi.fn(), search: vi.fn() }));

vi.mock('@/api/userApi', () => ({
    listAdminRoles: mocks.list,
    putAdminRoles: mocks.put,
    searchUsers: mocks.search,
}));
vi.mock('@/components/navigation/Link', () => ({
    Link: (props: ComponentProps<'a'>) => <a {...props} />,
}));
vi.mock('@/profile/Avatar', () => ({ default: () => null }));
vi.mock('./ClassCoaches', () => ({ ClassCoaches: () => null }));

const users = [
    { username: 'boss', displayName: 'Boss', isAdmin: true },
    { username: 'ann', displayName: 'Ann', isCoach: true, isBetaTester: true },
];

/** Opens the section of a role and returns the queries for it. */
async function open(role: string) {
    const section = await screen.findByTestId(`role-${role}`);
    fireEvent.click(within(section).getAllByRole('button')[0]);
    return within(section);
}

describe('RolesPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.list.mockResolvedValue({ data: { users } });
        mocks.put.mockResolvedValue({ data: {} });
        render(<RolesPage />);
    });
    afterEach(() => {
        cleanup();
        vi.unstubAllGlobals();
    });

    it('does not let full admins be added or removed', async () => {
        const section = await open('isAdmin');
        section.getByText('Boss');
        expect(section.queryByRole('combobox')).toBeNull();
        expect(section.queryByLabelText(/Remove/)).toBeNull();
    });

    it('grants a role to a member found by name', async () => {
        mocks.search.mockResolvedValue([{ username: 'bob', displayName: 'Bob' }]);
        const section = await open('isTournamentAdmin');
        section.getByText('Nobody has this role.');
        section.getByRole('combobox').focus();
        fireEvent.change(section.getByRole('combobox'), { target: { value: 'bo' } });
        fireEvent.click(await screen.findByRole('option', { name: 'Bob' }));
        await section.findByRole('link', { name: 'Bob' });
        expect(mocks.put.mock.calls).toEqual([['bob', { isTournamentAdmin: true }]]);
    });

    it('removes only the role that was picked, after a confirmation', async () => {
        const confirm = vi.fn().mockReturnValueOnce(false);
        vi.stubGlobal('confirm', confirm);
        const section = await open('isCoach');
        fireEvent.click(section.getByLabelText('Remove Coach from Ann'));
        expect(mocks.put).not.toHaveBeenCalled();

        confirm.mockReturnValueOnce(true);
        fireEvent.click(section.getByLabelText('Remove Coach from Ann'));
        await waitFor(() => section.getByText('Nobody has this role.'));
        expect(mocks.put.mock.calls).toEqual([['ann', { isCoach: false }]]);
        (await open('isBetaTester')).getByText('Ann');
    });

    it('keeps the list when saving fails', async () => {
        mocks.put.mockRejectedValue(new Error('no'));
        vi.stubGlobal('confirm', () => true);
        const section = await open('isCoach');
        fireEvent.click(section.getByLabelText('Remove Coach from Ann'));
        await waitFor(() => expect(mocks.put).toHaveBeenCalled());
        section.getByText('Ann');
    });
});
