'use client';

import { getYearReview } from '@/api/yearReviewApi';
import { AuthStatus, useAuth } from '@/auth/Auth';
import { WrappedNotice } from '@/components/profile/yearReview/WrappedNotice';
import { wrappedEntrySource } from '@/components/profile/yearReview/WrappedStory';
import { earlierYears, recapYear } from '@/components/profile/yearReview/recapYear';
import { hasWrapped } from '@/components/profile/yearReview/share/buildStory';
import { useRouter } from '@/hooks/useRouter';
import LoadingPage from '@/loading/LoadingPage';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

export function WrappedGate() {
    const t = useTranslations('wrapped');
    const { user, status } = useAuth();
    const router = useRouter();
    const source = wrappedEntrySource(useSearchParams().get('source'));
    const [notice, setNotice] = useState<{ title: string; href?: string; action?: string } | null>(
        null,
    );

    useEffect(() => {
        if (status !== AuthStatus.Authenticated || !user) {
            return;
        }
        let cancelled = false;
        const username = user.username;
        const year = recapYear(new Date());
        const finish = async () => {
            let kind: 'ready' | 'thin' | 'missing' = 'missing';
            try {
                const response = await getYearReview(username, String(year));
                kind = hasWrapped(response.data) ? 'ready' : 'thin';
            } catch {
                kind = 'missing';
            }
            if (cancelled) {
                return;
            }
            if (kind === 'ready') {
                router.replace(
                    `/profile/${encodeURIComponent(username)}/wrapped/${year}?source=${source}`,
                );
                return;
            }
            const link = await earlierLink(username, year, t);
            if (cancelled) {
                return;
            }
            setNotice({
                title:
                    kind === 'thin'
                        ? t('thin', { year })
                        : t('notReady', { year, wrapped: t('name') }),
                href: link?.href,
                action: link?.action,
            });
        };
        void finish();
        return () => {
            cancelled = true;
        };
    }, [status, user, router, t, source]);

    if (status === AuthStatus.Loading || (status === AuthStatus.Authenticated && !notice)) {
        return <LoadingPage />;
    }
    if (status !== AuthStatus.Authenticated) {
        return (
            <WrappedNotice
                title={t('name')}
                body={t('signInSentence', { wrapped: t('name') })}
                href='/signin?redirectUri=/wrapped'
                action={t('signIn')}
            />
        );
    }
    if (!notice) {
        return <LoadingPage />;
    }
    return <WrappedNotice title={notice.title} href={notice.href} action={notice.action} />;
}

async function earlierLink(
    username: string,
    beforeYear: number,
    t: ReturnType<typeof useTranslations<'wrapped'>>,
): Promise<{ href: string; action: string } | null> {
    for (const year of earlierYears(beforeYear)) {
        try {
            const response = await getYearReview(username, String(year));
            const encoded = encodeURIComponent(username);
            if (hasWrapped(response.data)) {
                return {
                    href: `/profile/${encoded}/wrapped/${year}`,
                    action: t('watchYear', { year, wrapped: t('name') }),
                };
            }
            return {
                href: `/profile/${encoded}/postmortem/${year}`,
                action: t('openPostmortem', { year }),
            };
        } catch {
            continue;
        }
    }
    return null;
}
