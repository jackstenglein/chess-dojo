import { User } from '@/database/user';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountSignInInfo, getSignInDetails } from './AccountSignInInfo';

vi.mock('next-intl', () => ({
    useTranslations: () => {
        const messages: Record<string, string> = {
            signInTitle: 'Sign-in Method',
            signedInWithGoogle: 'Signed in with Google',
            signedInWithApple: 'Signed in with Apple',
            signedInWithEmail: 'Signed in with Email & Password',
            managedByProvider: 'Your login is managed by {provider}.',
            resetPassword: 'Reset password',
        };
        return (key: string, values?: Record<string, string>) => {
            let value = messages[key] ?? key;
            if (values) {
                for (const [k, v] of Object.entries(values)) {
                    value = value.replace(`{${k}}`, v);
                }
            }
            return value;
        };
    },
}));

vi.mock('@/components/navigation/Link', () => ({
    Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
        <a href={href}>{children}</a>
    ),
}));

function makeUser(overrides: Partial<User> = {}): User {
    return {
        username: 'dojo-user',
        ...overrides,
    } as User;
}

const mockAccessToken = {
    payload: {},
    toString: () => 'access-token',
};

describe('getSignInDetails', () => {
    it('detects Google from Cognito identities payload and extracts email', () => {
        const user = makeUser({
            username: 'linked-user',
            cognitoUser: {
                username: 'linked-user',
                tokens: {
                    accessToken: mockAccessToken,
                    idToken: {
                        payload: {
                            email: 'player@example.com',
                            identities: [{ providerName: 'Google' }],
                        },
                        toString: () => 'token',
                    },
                },
            },
        });

        expect(getSignInDetails(user)).toEqual({
            provider: 'google',
            email: 'player@example.com',
        });
    });

    it('falls back to google_ username prefix when identities are absent', () => {
        const user = makeUser({ username: 'google_1234567890' });
        expect(getSignInDetails(user)).toEqual({ provider: 'google', email: undefined });
    });

    it('detects Apple from identities or username prefix', () => {
        const user = makeUser({ username: 'signinwithapple_abc' });
        expect(getSignInDetails(user)).toEqual({ provider: 'apple', email: undefined });
    });

    it('defaults to email when no federated provider matches', () => {
        const user = makeUser({
            username: 'regular-user',
            cognitoUser: {
                username: 'regular-user',
                tokens: {
                    accessToken: mockAccessToken,
                    idToken: {
                        payload: { email: 'regular@example.com' },
                        toString: () => 'token',
                    },
                },
            },
        });
        expect(getSignInDetails(user)).toEqual({
            provider: 'email',
            email: 'regular@example.com',
        });
    });
});

describe('AccountSignInInfo', () => {
    afterEach(cleanup);

    it('shows Google badge, email, and managed-by note for Google accounts', () => {
        const user = makeUser({
            username: 'google_12345',
            cognitoUser: {
                username: 'google_12345',
                tokens: {
                    accessToken: mockAccessToken,
                    idToken: {
                        payload: { email: 'google@example.com' },
                        toString: () => 'token',
                    },
                },
            },
        });

        render(<AccountSignInInfo user={user} />);

        expect(screen.getByText('Signed in with Google')).toBeInTheDocument();
        expect(screen.getByText('google@example.com')).toBeInTheDocument();
        expect(screen.getByText('Your login is managed by Google.')).toBeInTheDocument();
        expect(screen.queryByRole('link', { name: 'Reset password' })).not.toBeInTheDocument();
    });

    it('shows Email & Password badge and Reset password link for email accounts', () => {
        const user = makeUser({
            username: 'email-user',
            cognitoUser: {
                username: 'email-user',
                tokens: {
                    accessToken: mockAccessToken,
                    idToken: {
                        payload: { email: 'email@example.com' },
                        toString: () => 'token',
                    },
                },
            },
        });

        render(<AccountSignInInfo user={user} />);

        expect(screen.getByText('Signed in with Email & Password')).toBeInTheDocument();
        expect(screen.getByText('email@example.com')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Reset password' })).toHaveAttribute(
            'href',
            '/forgot-password',
        );
    });
});
