'use client';

import { RequestSnackbar } from '@/api/Request';
import { useOnSubscribe } from '@/app/[locale]/(scoreboard)/prices/useOnSubscribe';
import CourseRatingSummary from '@/components/courses/CourseRatingSummary';
import CourseReviews from '@/components/courses/CourseReviews';
import { Link } from '@/components/navigation/Link';
import { Course, displayCourseType } from '@/database/course';
import { useTranslatedCourse } from '@/translation/useTranslatedCourse';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import PersonOutlinedIcon from '@mui/icons-material/PersonOutlined';
import PlayCircleFilledIcon from '@mui/icons-material/PlayCircleFilled';
import ShowChartIcon from '@mui/icons-material/ShowChart';
import { Alert, Box, Chip, Container, Grid, Stack, Tab, Tabs, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { getCategoryColor } from '../../../../(list)/CourseListItem';
import PurchaseOption from './PurchaseOption';
import SubscriptionPurchaseOption from './SubscriptionPurchaseOption';
import { courseIncludedSubscriptionTiers } from './subscriptionPurchase';

interface PurchaseCoursePageProps {
    course?: Course;
    preview?: boolean;
    isFreeTier: boolean;
}

const PurchaseCoursePage: React.FC<PurchaseCoursePageProps> = ({
    course: rawCourse,
    preview,
    isFreeTier,
}) => {
    const course = useTranslatedCourse(rawCourse) ?? rawCourse;
    const t = useTranslations('courses.purchase');
    const tPricing = useTranslations('upsell.pricingPage');
    const [interval, setInterval] = useState<'month' | 'year'>('year');
    const checkoutReturn = rawCourse ? `/courses/${rawCourse.type}/${rawCourse.id}` : '';
    const { tier, request, onSubscribe } = useOnSubscribe(checkoutReturn);

    if (!course) {
        return null;
    }

    const embedUrl = toYouTubeEmbedUrl(course.videoUrl);
    const showHeroMedia = Boolean(course.imageUrl || embedUrl);
    const includedTiers = courseIncludedSubscriptionTiers(course.includedTiers);
    const showALaCarteOptions =
        (!isFreeTier || course.availableForFreeUsers) &&
        !!course.purchaseOptions &&
        course.purchaseOptions.length > 0;
    const showSubscriptionOptions = includedTiers.length > 0;
    const showPurchaseSection = showALaCarteOptions || showSubscriptionOptions;
    const category = displayCourseType(course.type);
    const categoryColor = getCategoryColor(category);

    return (
        <Container maxWidth='lg' sx={{ pt: { xs: 3, md: 6 }, pb: 6 }}>
            <RequestSnackbar request={request} />
            <Stack spacing={4}>
                <PurchaseMessage course={course} isFreeTier={isFreeTier} />

                <Grid container spacing={{ xs: 3, md: 4 }} sx={{ alignItems: 'center' }}>
                    {showHeroMedia && (
                        <Grid size={{ xs: 12, md: 5 }}>
                            <CourseHeroMedia
                                imageUrl={course.imageUrl}
                                embedUrl={embedUrl}
                                alt={course.name}
                                playLabel={t('aboutThisCourse')}
                                videoTitle={t('introVideo')}
                            />
                        </Grid>
                    )}

                    <Grid size={{ xs: 12, md: showHeroMedia ? 7 : 12 }}>
                        <Stack spacing={1.5}>
                            <Stack direction='row' sx={{ flexWrap: 'wrap', gap: 0.75 }}>
                                <Chip
                                    size='small'
                                    label={category}
                                    sx={
                                        categoryColor.startsWith('#')
                                            ? {
                                                  backgroundColor: categoryColor,
                                                  color: 'white',
                                                  fontWeight: 500,
                                              }
                                            : { fontWeight: 500 }
                                    }
                                />
                                <Chip
                                    size='small'
                                    label={course.cohortRange}
                                    variant='outlined'
                                    icon={<ShowChartIcon />}
                                />
                                {course.color !== 'None' && (
                                    <Chip size='small' label={course.color} variant='outlined' />
                                )}
                            </Stack>

                            <Typography
                                variant='h4'
                                component='h1'
                                sx={{ fontWeight: 700, lineHeight: 1.25 }}
                            >
                                {course.name}
                            </Typography>

                            {!preview && (
                                <CourseRatingSummary
                                    key={`${course.type}/${course.id}`}
                                    type={course.type}
                                    id={course.id}
                                    invite
                                />
                            )}

                            {course.ownerDisplayName && (
                                <Stack direction='row' spacing={0.75} sx={{ alignItems: 'center' }}>
                                    <PersonOutlinedIcon fontSize='small' color='action' />
                                    <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                                        <Link href={`/profile/${course.owner}`}>
                                            {course.ownerDisplayName}
                                        </Link>
                                    </Typography>
                                </Stack>
                            )}
                        </Stack>
                    </Grid>
                </Grid>

                <Stack spacing={3}>
                    <Stack spacing={2}>
                        {course.description.split('\n\n').map((p, i) => (
                            <Typography key={i} sx={{ lineHeight: 1.7 }}>
                                {p}
                            </Typography>
                        ))}
                    </Stack>

                    {course.whatsIncluded && course.whatsIncluded.length > 0 && (
                        <Stack spacing={1.5}>
                            <Typography variant='h6' sx={{ fontWeight: 600 }}>
                                {t('whatsIncluded')}
                            </Typography>
                            <Stack spacing={1.25}>
                                {course.whatsIncluded.map((item, i) => (
                                    <Stack
                                        key={i}
                                        direction='row'
                                        spacing={1.5}
                                        sx={{ alignItems: 'flex-start' }}
                                    >
                                        <CheckCircleIcon
                                            color='success'
                                            fontSize='small'
                                            sx={{ mt: 0.35 }}
                                        />
                                        <Typography>{item}</Typography>
                                    </Stack>
                                ))}
                            </Stack>
                        </Stack>
                    )}
                </Stack>

                {showPurchaseSection && (
                    <Stack spacing={4}>
                        {showALaCarteOptions && (
                            <Stack spacing={2}>
                                <Stack spacing={0.5}>
                                    <Typography variant='h6' sx={{ fontWeight: 600 }}>
                                        {t('purchaseThisCourse')}
                                    </Typography>
                                    <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                                        {t('permanentAccess')}
                                    </Typography>
                                </Stack>
                                <Grid container spacing={2}>
                                    {course.purchaseOptions?.map((option) => (
                                        <Grid key={option.name} size={{ xs: 12, md: 4 }}>
                                            <PurchaseOption
                                                course={course}
                                                purchaseOption={option}
                                                preview={preview}
                                            />
                                        </Grid>
                                    ))}
                                </Grid>
                            </Stack>
                        )}

                        {showSubscriptionOptions && (
                            <Stack spacing={2}>
                                <Stack spacing={0.5}>
                                    <Typography variant='h6' sx={{ fontWeight: 600 }}>
                                        {showALaCarteOptions
                                            ? t('orSubscribeToUnlock')
                                            : t('subscribeToUnlock')}
                                    </Typography>
                                    <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                                        {t('subscribeBenefits')}
                                    </Typography>
                                </Stack>
                                <Tabs
                                    value={interval}
                                    onChange={(_, value: 'month' | 'year') => setInterval(value)}
                                    textColor='inherit'
                                    sx={{
                                        minHeight: 36,
                                        '& .MuiTabs-indicator': {
                                            backgroundColor: 'var(--mui-palette-text-secondary)',
                                        },
                                    }}
                                >
                                    <Tab
                                        label={tPricing('tabMonthly')}
                                        value='month'
                                        sx={{ minHeight: 36 }}
                                    />
                                    <Tab
                                        label={tPricing('tabYearly')}
                                        value='year'
                                        sx={{ minHeight: 36 }}
                                    />
                                </Tabs>
                                <Grid container spacing={2}>
                                    {includedTiers.map((includedTier) => (
                                        <Grid key={includedTier} size={{ xs: 12, md: 4 }}>
                                            <SubscriptionPurchaseOption
                                                tier={includedTier}
                                                interval={interval}
                                                preview={preview}
                                                request={request}
                                                selectedTier={tier}
                                                onSubscribe={onSubscribe}
                                            />
                                        </Grid>
                                    ))}
                                </Grid>
                                <Typography
                                    variant='body2'
                                    sx={{
                                        color: 'text.secondary',
                                        textAlign: 'center',
                                    }}
                                >
                                    {tPricing('autoRenewNotice')}
                                </Typography>
                                {interval === 'year' && (
                                    <Typography
                                        variant='body2'
                                        sx={{
                                            color: 'text.secondary',
                                            textAlign: 'center',
                                        }}
                                    >
                                        {tPricing('annualBillingFootnote')}
                                    </Typography>
                                )}
                            </Stack>
                        )}
                    </Stack>
                )}
            </Stack>
            {!preview && (
                <CourseReviews
                    key={`${course.type}/${course.id}`}
                    type={course.type}
                    id={course.id}
                />
            )}
        </Container>
    );
};

function CourseHeroMedia({
    imageUrl,
    embedUrl,
    alt,
    playLabel,
    videoTitle,
}: {
    imageUrl?: string;
    embedUrl?: string;
    alt: string;
    playLabel: string;
    videoTitle: string;
}) {
    const [isPlaying, setIsPlaying] = useState(false);
    const showPlayer = Boolean(embedUrl) && (isPlaying || !imageUrl);
    const playerSrc =
        showPlayer && embedUrl ? (isPlaying ? withAutoplay(embedUrl) : embedUrl) : undefined;

    return (
        <Box
            sx={{
                position: 'relative',
                width: 1,
                aspectRatio: '16 / 9',
                borderRadius: 2,
                overflow: 'hidden',
                bgcolor: 'common.black',
                boxShadow: 2,
            }}
        >
            {showPlayer && playerSrc ? (
                <iframe
                    src={playerSrc}
                    title={videoTitle}
                    allow='accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share'
                    allowFullScreen
                    style={{
                        width: '100%',
                        height: '100%',
                        border: 0,
                    }}
                />
            ) : (
                <>
                    {imageUrl && (
                        <>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src={imageUrl}
                                alt={alt}
                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                crossOrigin='anonymous'
                            />
                        </>
                    )}
                    {embedUrl && (
                        <Box
                            role='button'
                            tabIndex={0}
                            aria-label={playLabel}
                            onClick={() => setIsPlaying(true)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    setIsPlaying(true);
                                }
                            }}
                            sx={{
                                position: 'absolute',
                                inset: 0,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                bgcolor: 'rgba(0,0,0,0.28)',
                                cursor: 'pointer',
                                transition: 'background-color 0.2s ease',
                                '&:hover': { bgcolor: 'rgba(0,0,0,0.42)' },
                            }}
                        >
                            <PlayCircleFilledIcon sx={{ fontSize: 80, color: 'common.white' }} />
                        </Box>
                    )}
                </>
            )}
        </Box>
    );
}

interface PurchaseMessageProps {
    course: Course;
    isFreeTier: boolean;
}

const PurchaseMessage: React.FC<PurchaseMessageProps> = ({ course, isFreeTier }) => {
    const t = useTranslations('courses.purchase');

    if (isFreeTier) {
        return null;
    }

    if ((course.includedTiers ?? []).length > 0) {
        return <Alert severity='info'>{t('upgradeOrBuy')}</Alert>;
    }

    return <Alert severity='info'>{t('soldSeparately')}</Alert>;
};

/** Converts a YouTube watch, share, shorts, or embed URL into an embed URL. */
function toYouTubeEmbedUrl(url: string | undefined): string | undefined {
    const trimmed = url?.trim();
    if (!trimmed) {
        return undefined;
    }
    const id = getYouTubeVideoId(trimmed);
    if (id) {
        return `https://www.youtube.com/embed/${id}`;
    }
    return trimmed;
}

/** Adds the autoplay parameter to a YouTube URL. */
function withAutoplay(url: string): string {
    try {
        const parsed = new URL(url);
        parsed.searchParams.set('autoplay', '1');
        return parsed.toString();
    } catch {
        return url.includes('?') ? `${url}&autoplay=1` : `${url}?autoplay=1`;
    }
}

function getYouTubeVideoId(href: string): string | null {
    try {
        const parsed = new URL(href);
        const host = parsed.hostname.replace(/^www\./, '').replace(/^m\./, '');
        if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
            if (parsed.pathname === '/watch') {
                return parsed.searchParams.get('v');
            }
            const embedMatch = /^\/embed\/([a-zA-Z0-9_-]+)/.exec(parsed.pathname);
            if (embedMatch) {
                return embedMatch[1];
            }
            const shortsMatch = /^\/shorts\/([a-zA-Z0-9_-]+)/.exec(parsed.pathname);
            if (shortsMatch) {
                return shortsMatch[1];
            }
        }
        if (host === 'youtu.be') {
            return parsed.pathname.slice(1).split('/')[0] || null;
        }
    } catch {
        return null;
    }
    return null;
}

export default PurchaseCoursePage;
