'use client';

import NotFoundPage from '@/NotFoundPage';
import { getUserPublic } from '@/api/userApi';
import { getYearReview } from '@/api/yearReviewApi';
import { NotReadyPanel } from '@/components/profile/yearReview/NotReadyPanel';
import { WrappedNotice } from '@/components/profile/yearReview/WrappedNotice';
import { WrappedStory, wrappedEntrySource } from '@/components/profile/yearReview/WrappedStory';
import { isPostmortemNotReady } from '@/components/profile/yearReview/recapYear';
import { hasWrapped } from '@/components/profile/yearReview/share/buildStory';
import { YearReviewCardSource } from '@/components/profile/yearReview/share/cardModel';
import { MomentUserSource } from '@/components/profile/yearReview/share/moments';
import LoadingPage from '@/loading/LoadingPage';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

export function WrappedPage({ username, year }: { username: string; year: string }) {
    const t = useTranslations('wrapped');
    const source = wrappedEntrySource(useSearchParams().get('source'));
    const [state, setState] = useState<
        | { kind: 'loading' }
        | { kind: 'ready'; review: YearReviewCardSource; user: MomentUserSource | null }
        | { kind: 'thin' }
        | { kind: 'not-ready' }
        | { kind: 'missing' }
    >({ kind: 'loading' });

    useEffect(() => {
        let cancelled = false;
        // The clock slide reads the member's public record. Without it the story plays one slide shorter.
        const member = getUserPublic(username)
            .then((response) => response.data as MomentUserSource)
            .catch(() => null);
        Promise.all([getYearReview(username, year), member])
            .then(([response, user]) => {
                if (cancelled) {
                    return;
                }
                if (hasWrapped(response.data)) {
                    setState({ kind: 'ready', review: response.data, user });
                } else {
                    setState({ kind: 'thin' });
                }
            })
            .catch((error: unknown) => {
                if (cancelled) {
                    return;
                }
                setState({
                    kind: isPostmortemNotReady(year, error, new Date()) ? 'not-ready' : 'missing',
                });
            });
        return () => {
            cancelled = true;
        };
    }, [username, year]);

    if (state.kind === 'loading') {
        return <LoadingPage />;
    }
    if (state.kind === 'missing') {
        return <NotFoundPage />;
    }
    if (state.kind === 'not-ready') {
        return <NotReadyPanel username={username} year={year} />;
    }
    if (state.kind === 'thin') {
        return (
            <WrappedNotice
                title={t('thin', { year })}
                href={`/profile/${encodeURIComponent(username)}/postmortem/${encodeURIComponent(year)}`}
                action={t('openPostmortem', { year })}
            />
        );
    }
    return (
        <WrappedStory
            review={state.review}
            username={username}
            year={year}
            source={source}
            user={state.user}
        />
    );
}
