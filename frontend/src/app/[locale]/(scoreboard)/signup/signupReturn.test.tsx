import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SignUpForm } from './SignUpForm';
import { VerifyEmailForm } from './VerifyEmailForm';

const mocks = vi.hoisted(() => ({ push: vi.fn(), search: '' }));

vi.mock('@/auth/Auth', () => ({
    AuthStatus: { Authenticated: 'Authenticated' },
    useAuth: () => ({ status: 'Authenticated' }),
}));
vi.mock('@/hooks/useRouter', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('@/i18n/navigation', () => ({
    Link: 'a',
    usePathname: () => '/signup',
    useRouter: () => ({ push: mocks.push }),
}));
vi.mock('next/navigation', () => ({
    useSearchParams: () => new URLSearchParams(mocks.search),
}));
vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));

afterEach(cleanup);
beforeEach(() => mocks.push.mockClear());

describe.each([
    ['SignUpForm', <SignUpForm key='signup' />],
    ['VerifyEmailForm', <VerifyEmailForm key='verify' username='' email='' password='' />],
])('%s once signed in', (_name, form) => {
    it.each([
        ['', '/profile'],
        ['?redirectUri=%2Fdaily', '/profile?redirectUri=%2Fdaily'],
        [
            '?redirectUri=%2Fgames%2Fimport%3Fa%3D1%26b%3D2',
            '/profile?redirectUri=%2Fgames%2Fimport%3Fa%3D1%26b%3D2',
        ],
    ])('sends "%s" to %s', (search, expected) => {
        mocks.search = search;
        render(form);
        expect(mocks.push).toHaveBeenCalledWith(expected);
    });
});
