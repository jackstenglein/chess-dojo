import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PostmortemRedirect as ProfileRedirect } from '../profile/postmortem/PostmortemRedirect';
import { PostmortemRedirect as RootRedirect } from './PostmortemRedirect';

const replace = vi.hoisted(() => vi.fn());
const getYearReview = vi.hoisted(() => vi.fn());

vi.mock('@/auth/Auth', () => ({
    useAuth: () => ({ user: { username: 'ada' } }),
}));

vi.mock('@/hooks/useRouter', () => ({
    useRouter: () => ({ replace }),
}));

vi.mock('@/loading/LoadingPage', () => ({
    default: () => <div>loading</div>,
}));

vi.mock('@/api/yearReviewApi', () => ({
    getYearReview: (...args: unknown[]): unknown => getYearReview(...args) as unknown,
}));

describe('postmortem redirects', () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date(2026, 11, 5));
        replace.mockClear();
        getYearReview.mockReset();
    });

    afterEach(() => {
        cleanup();
        vi.useRealTimers();
    });

    it.each([
        ['root', RootRedirect],
        ['profile', ProfileRedirect],
    ])(
        'sends a signed-in member to the recap year from %s when it answers',
        async (_name, Redirect) => {
            getYearReview.mockResolvedValue({ data: { period: '2026' } });
            render(<Redirect />);
            await waitFor(() =>
                expect(replace).toHaveBeenCalledWith('/profile/ada/postmortem/2026'),
            );
            expect(getYearReview).toHaveBeenCalledWith('ada', '2026');
        },
    );

    it.each([
        ['root', RootRedirect],
        ['profile', ProfileRedirect],
    ])(
        'sends a signed-in member to the previous year from %s when the recap year does not answer',
        async (_name, Redirect) => {
            getYearReview.mockRejectedValue(new Error('missing'));
            render(<Redirect />);
            await waitFor(() =>
                expect(replace).toHaveBeenCalledWith('/profile/ada/postmortem/2025'),
            );
        },
    );
});
