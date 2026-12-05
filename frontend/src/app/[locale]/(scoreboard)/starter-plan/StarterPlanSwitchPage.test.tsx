import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import messages from '~/messages/en.json';
import { StarterPlanSwitchPage } from './StarterPlanSwitchPage';

const mocks = vi.hoisted(() => ({
    status: 'Authenticated',
    user: undefined as Record<string, unknown> | undefined,
    apiUpdateUser: vi.fn((update: Record<string, unknown>) => Promise.resolve({ data: update })),
    authUpdateUser: vi.fn(),
    replace: vi.fn(),
}));

vi.mock('@/auth/Auth', () => ({
    AuthStatus: {
        Loading: 'Loading',
        Authenticated: 'Authenticated',
        Unauthenticated: 'Unauthenticated',
    },
    useAuth: () => ({ status: mocks.status, user: mocks.user, updateUser: mocks.authUpdateUser }),
}));
vi.mock('@/api/Api', () => ({ useApi: () => ({ updateUser: mocks.apiUpdateUser }) }));
vi.mock('@/hooks/useRouter', () => ({ useRouter: () => ({ replace: mocks.replace }) }));
vi.mock('@/loading/LoadingPage', () => ({ default: () => <div>loading</div> }));

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

function renderPage() {
    return render(
        <NextIntlClientProvider
            locale='en'
            messages={{ starterPlanSwitch: messages.starterPlanSwitch }}
        >
            <StarterPlanSwitchPage />
        </NextIntlClientProvider>,
    );
}

const existingMember = {
    createdAt: '2020-01-01T00:00:00Z',
    progress: { task: { count: 5 } },
    tutorials: {
        SomeTutorial: true,
        StarterPlan: true,
        'starter:abc:10:1700000000000': true,
    },
};

describe('StarterPlanSwitchPage', () => {
    it('switches the member on Yes, keeping all their progress', async () => {
        mocks.status = 'Authenticated';
        mocks.user = existingMember;
        renderPage();
        expect(screen.getByText('Switch to the Starter Plan?')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Yes, switch' }));

        const expected = {
            tutorials: {
                SomeTutorial: true,
                'starter:abc:10:1700000000000': true,
                StarterPlanStarted: true,
            },
        };
        await waitFor(() => expect(mocks.apiUpdateUser).toHaveBeenCalledWith(expected));
        // Only tutorials are sent: real task progress is never touched.
        expect(Object.keys(mocks.apiUpdateUser.mock.calls[0][0])).toEqual(['tutorials']);
        expect(mocks.authUpdateUser).toHaveBeenCalledWith(expected);
        await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith('/profile?view=progress'));
    });

    it('changes nothing on Not now', () => {
        mocks.status = 'Authenticated';
        mocks.user = existingMember;
        renderPage();
        fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
        expect(mocks.apiUpdateUser).not.toHaveBeenCalled();
        expect(mocks.replace).toHaveBeenCalledWith('/profile');
    });

    it('sends members already on the Starter Plan straight to it', () => {
        mocks.status = 'Authenticated';
        mocks.user = { createdAt: '2020-01-01T00:00:00Z', tutorials: { StarterPlanStarted: true } };
        renderPage();
        expect(screen.queryByText('Switch to the Starter Plan?')).toBeNull();
        expect(mocks.replace).toHaveBeenCalledWith('/profile?view=progress');
    });

    it('asks signed-out visitors to sign in and come back', () => {
        mocks.status = 'Unauthenticated';
        mocks.user = undefined;
        renderPage();
        expect(mocks.replace).toHaveBeenCalledWith('/signin?redirectUri=%2Fstarter-plan');
    });
});
