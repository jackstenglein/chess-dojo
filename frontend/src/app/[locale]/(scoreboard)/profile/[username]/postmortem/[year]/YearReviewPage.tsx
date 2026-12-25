'use client';

import NotFoundPage from '@/NotFoundPage';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { getUserPublic } from '@/api/userApi';
import { getYearReview } from '@/api/yearReviewApi';
import DojoPointSection from '@/components/profile/yearReview/DojoPointSection';
import GameSection from '@/components/profile/yearReview/GameSection';
import GraduationSection from '@/components/profile/yearReview/GraduationSection';
import { HeatmapSection } from '@/components/profile/yearReview/HeatmapSection';
import { NotReadyPanel } from '@/components/profile/yearReview/NotReadyPanel';
import { postmortemPageSx, PostmortemSection } from '@/components/profile/yearReview/PageParts';
import TimeSection from '@/components/profile/yearReview/TimeSection';
import {
    useWrappedEntry,
    WrappedButton,
    WrappedPoster,
} from '@/components/profile/yearReview/WrappedPoster';
import RatingsSection from '@/components/profile/yearReview/ratings/RatingsSection';
import { isPostmortemNotReady } from '@/components/profile/yearReview/recapYear';
import { ShareSection } from '@/components/profile/yearReview/share/ShareSection';
import { MomentUserSource } from '@/components/profile/yearReview/share/moments';
import { DOJO } from '@/components/profile/yearReview/wrapped/tokens';
import { bodySx, condensedSx, displaySx } from '@/components/profile/yearReview/wrapped/type';
import { YearReview } from '@/database/yearReview';
import LoadingPage from '@/loading/LoadingPage';
import Avatar from '@/profile/Avatar';
import { Box, Container, Stack } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

const YearReviewPage = ({ username, year }: { username: string; year: string }) => {
    const t = useTranslations('profile.yearReview');
    const request = useRequest<YearReview>();
    const [member, setMember] = useState<MomentUserSource | null>(null);

    useEffect(() => {
        if (username && year && !request.isSent()) {
            request.onStart();
            getYearReview(username, year)
                .then((resp) => {
                    request.onSuccess(resp.data);
                })
                .catch((err: unknown) => {
                    request.onFailure(err);
                });
        }
    });

    useEffect(() => {
        let cancelled = false;
        getUserPublic(username)
            .then((resp) => {
                if (!cancelled) {
                    setMember(resp.data);
                }
            })
            .catch(() => {
                // Without the record the card has the logo where the rabbit or the turtle would be.
            });
        return () => {
            cancelled = true;
        };
    }, [username]);

    if (!request.isSent() || request.isLoading()) {
        return <LoadingPage />;
    }

    const review = request.data;
    if (!review) {
        if (isPostmortemNotReady(year, request.error, new Date())) {
            return <NotReadyPanel username={username} year={year} />;
        }
        return (
            <>
                <NotFoundPage />
                <RequestSnackbar request={request} />
            </>
        );
    }

    return (
        <Box className='dark' sx={postmortemPageSx}>
            <Hero username={username} review={review} />
            <RatingsSection review={review} />
            <GraduationSection review={review} />
            <PostmortemSection title={t('sweatWork')}>
                <HeatmapSection review={review} />
            </PostmortemSection>
            <DojoPointSection review={review} />
            <TimeSection review={review} />
            <GameSection review={review} />
            <PostmortemSection title={t('thankYou', { nextYear: parseInt(year) + 1 })}>
                <ShareSection username={username} year={year} review={review} member={member} />
            </PostmortemSection>
        </Box>
    );
};

function Hero({ username, review }: { username: string; review: YearReview }) {
    const t = useTranslations('profile.yearReview');
    const wrapped = useWrappedEntry({ username, review });
    return (
        <Container
            maxWidth='lg'
            sx={{
                display: 'grid',
                gridTemplateColumns: {
                    xs: 'minmax(0, 1fr)',
                    md: wrapped ? 'minmax(0, 1fr) minmax(0, 1.15fr)' : 'minmax(0, 1fr)',
                },
                gap: { xs: 4, md: 8 },
                alignItems: 'center',
                pt: { xs: '40px', md: '80px' },
                pb: { xs: '36px', md: '60px' },
            }}
        >
            <Stack spacing={3}>
                <Stack direction='row' spacing={2} sx={{ alignItems: 'center' }}>
                    <Avatar username={username} displayName={review.displayName} size={56} />
                    <Box>
                        <Box component='p' sx={{ ...condensedSx, fontSize: 28 }}>
                            {review.displayName}
                        </Box>
                        <Box component='p' sx={{ ...bodySx, fontSize: 18, lineHeight: 1.3 }}>
                            {review.currentCohort}
                        </Box>
                    </Box>
                </Stack>
                <Box component='h1' sx={{ ...displaySx, fontSize: { xs: 48, md: 72 } }}>
                    {t.rich('postmortemHeader', {
                        period: review.period,
                        br: () => <br />,
                        accent: (chunks) => (
                            <Box component='span' sx={{ color: DOJO.orange }}>
                                {chunks}
                            </Box>
                        ),
                    })}
                </Box>
                <Box component='p' sx={{ ...bodySx, fontSize: { xs: 18, md: 21 } }}>
                    {t('progressIntro')}
                </Box>
                {wrapped ? <WrappedButton entry={wrapped} /> : null}
            </Stack>
            {wrapped ? <WrappedPoster entry={wrapped} /> : null}
        </Container>
    );
}

export default YearReviewPage;
