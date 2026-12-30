import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import { LiveClass } from '@jackstenglein/chess-dojo-common/src/liveClasses/api';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LiveClassCoaches } from './LiveClassCoaches';

const mocks = vi.hoisted(() => ({
    user: undefined as object | undefined,
    save: vi.fn(),
    search: vi.fn(),
}));

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('@/auth/Auth', () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock('@/api/liveClassesApi', () => ({ setLiveClassCoaches: mocks.save }));
vi.mock('@/api/userApi', () => ({ searchUsers: mocks.search }));

const first = { username: 'u1', displayName: 'First Coach' };
const second = { username: 'u2', displayName: 'Second Coach' };
const liveClass = {
    id: 'class-1',
    type: SubscriptionTier.Lecture,
    name: 'Calculation',
    recordings: [],
    coaches: [first],
} as unknown as LiveClass;

describe('LiveClassCoaches', () => {
    beforeEach(() => vi.clearAllMocks());
    afterEach(cleanup);

    it('is hidden from coaches', () => {
        mocks.user = { username: 'u1', isCoach: true };
        render(<LiveClassCoaches liveClass={liveClass} />);
        expect(screen.queryByRole('button')).toBeNull();
    });

    it('lets admins search for a member and add them', async () => {
        mocks.user = { username: 'admin', isAdmin: true };
        mocks.search.mockResolvedValue([second]);
        mocks.save.mockResolvedValue({ data: { coaches: [first, second] } });
        render(<LiveClassCoaches liveClass={liveClass} />);
        fireEvent.click(screen.getByText('coaches'));
        screen.getByText('First Coach');

        screen.getByRole('combobox').focus();
        fireEvent.change(screen.getByRole('combobox'), { target: { value: 'sec' } });
        fireEvent.click(await screen.findByText('Second Coach'));
        fireEvent.click(screen.getByText('save'));
        await waitFor(() =>
            expect(mocks.save).toHaveBeenCalledWith({
                classId: 'class-1',
                coaches: [first, second],
            }),
        );
        expect(mocks.search).toHaveBeenCalledWith('sec', ['all']);
    });
});
