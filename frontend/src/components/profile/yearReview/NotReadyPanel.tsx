'use client';

import { getYearReview } from '@/api/yearReviewApi';
import { AuthStatus, useAuth } from '@/auth/Auth';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { latestExistingYear } from './recapYear';
import { isPostmortemOwner } from './share/audience';
import { WrappedNotice } from './WrappedNotice';

export function NotReadyPanel({ username, year }: { username: string; year: string }) {
    const t = useTranslations('profile.yearReview.notReady');
    const { user, status } = useAuth();
    const [latestYear, setLatestYear] = useState<number | null>();
    const beforeYear = Number(year);

    useEffect(() => {
        let cancelled = false;
        void latestExistingYear(
            beforeYear,
            async (candidate) => {
                try {
                    await getYearReview(username, String(candidate));
                    return true;
                } catch {
                    return false;
                }
            },
            () => cancelled,
        ).then((found) => {
            if (!cancelled) {
                setLatestYear(found);
            }
        });
        return () => {
            cancelled = true;
        };
    }, [username, beforeYear]);

    const owner =
        status === AuthStatus.Authenticated && isPostmortemOwner(user?.username, username);
    const showCta = status !== AuthStatus.Loading && typeof latestYear === 'number';

    return (
        <WrappedNotice
            testId='postmortem-not-ready'
            title={t('title', { period: year })}
            body={t('body')}
            href={
                showCta
                    ? `/profile/${encodeURIComponent(username)}/postmortem/${latestYear}`
                    : undefined
            }
            action={
                showCta ? t(owner ? 'ctaOwner' : 'ctaVisitor', { latest: latestYear }) : undefined
            }
        />
    );
}
