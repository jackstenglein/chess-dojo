'use client';

import { getYearReview } from '@/api/yearReviewApi';
import { useAuth } from '@/auth/Auth';
import { useRouter } from '@/hooks/useRouter';
import { useEffect } from 'react';
import { postmortemRedirectYear, recapYear } from './recapYear';

/** Sends a signed-in member to the newest postmortem year that can be opened. */
export function usePostmortemRedirect() {
    const { user } = useAuth();
    const router = useRouter();

    useEffect(() => {
        if (!user) {
            return;
        }
        let cancelled = false;
        const now = new Date();
        const username = user.username;
        getYearReview(username, String(recapYear(now)))
            .then(() => {
                if (!cancelled) {
                    router.replace(
                        `/profile/${username}/postmortem/${postmortemRedirectYear(now, true)}`,
                    );
                }
            })
            .catch(() => {
                if (!cancelled) {
                    router.replace(
                        `/profile/${username}/postmortem/${postmortemRedirectYear(now, false)}`,
                    );
                }
            });
        return () => {
            cancelled = true;
        };
    }, [user, router]);
}
