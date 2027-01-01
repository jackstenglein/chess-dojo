'use client';

import { RequestSnackbar } from '@/api/Request';
import { Link } from '@/components/navigation/Link';
import LoadingPage from '@/loading/LoadingPage';
import { PresenterIcon } from '@/style/PresenterIcon';
import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import { LiveClassRecording } from '@jackstenglein/chess-dojo-common/src/liveClasses/api';
import {
    ArrowBack,
    AutoAwesome,
    Person,
    Schedule,
    ShowChart,
    Troubleshoot,
} from '@mui/icons-material';
import {
    Button,
    Card,
    CardActionArea,
    CardContent,
    Chip,
    Container,
    Stack,
    Tooltip,
    Typography,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { HomeworkButtons } from '../HomeworkButtons';
import { LiveClassCoaches } from '../LiveClassCoaches';
import {
    findLiveClassBySlug,
    formatRecordingDate,
    formatRecordingDuration,
} from '../liveClassUtils';
import { LiveClassUpsellDialog } from '../LiveClassVideoDialog';
import { LiveClassVideoPopup } from '../LiveClassVideoPopup';
import { UpcomingHomework } from '../UpcomingHomework';
import { useLiveClasses } from '../useLiveClasses';
import { useLiveClassPlayback } from '../useLiveClassPlayback';
/**
 * Displays a live class's recordings as a list of cards. Clicking a card opens
 * the video in a bottom-right popup player.
 */
export function LiveClassRecordingsPage({ classSlug }: { classSlug: string }) {
    const t = useTranslations('learn.liveClasses');
    const { classes, request } = useLiveClasses();
    const [selectedRecording, setSelectedRecording] = useState<LiveClassRecording>();
    const {
        playingUrl,
        setPlayingUrl,
        showUpsell,
        setShowUpsell,
        playRecording,
        isRecordingLoading,
    } = useLiveClassPlayback();

    const liveClass = classes ? findLiveClassBySlug(classes, classSlug) : undefined;

    if (!classes && !request.isFailure()) {
        return <LoadingPage />;
    }

    if (!liveClass) {
        return (
            <Container sx={{ py: 5 }}>
                <RequestSnackbar request={request} />
                <Button component={Link} href='/learn/live-classes' startIcon={<ArrowBack />}>
                    {t('recordingsPage.back')}
                </Button>
                <Typography sx={{ mt: 2 }}>{t('recordingsPage.notFound')}</Typography>
            </Container>
        );
    }

    const onSelectRecording = (recording: LiveClassRecording) => {
        if (
            recording.s3Key === selectedRecording?.s3Key &&
            recording.url === selectedRecording?.url &&
            (playingUrl || isRecordingLoading(recording.s3Key))
        ) {
            return;
        }
        setPlayingUrl(undefined);
        setSelectedRecording(recording);
        void playRecording(recording, liveClass.type);
    };

    const onClosePopup = () => {
        setPlayingUrl(undefined);
        setSelectedRecording(undefined);
    };

    const selectedTitle =
        selectedRecording?.title ??
        (selectedRecording ? formatRecordingDate(selectedRecording.date) : undefined);
    const isPopupLoading =
        !!selectedRecording && !playingUrl && isRecordingLoading(selectedRecording.s3Key);
    const isPopupOpen = !!playingUrl || isPopupLoading;
    return (
        <Container sx={{ py: 5 }}>
            <RequestSnackbar request={request} />

            <Button
                component={Link}
                href='/learn/live-classes'
                startIcon={<ArrowBack />}
                sx={{ mb: 2 }}
            >
                {t('recordingsPage.back')}
            </Button>

            <Typography variant='h4' component='h1'>
                {liveClass.name}
            </Typography>

            <Stack
                direction='row'
                sx={{
                    flexWrap: 'wrap',
                    gap: 2,
                    mt: 1,
                    mb: 1,
                }}
            >
                {liveClass.teacher && (
                    <Stack
                        direction='row'
                        spacing={0.75}
                        sx={{
                            alignItems: 'center',
                        }}
                    >
                        <Person fontSize='small' color='action' />
                        <Typography
                            variant='body2'
                            sx={{
                                color: 'text.secondary',
                            }}
                        >
                            {liveClass.teacher}
                        </Typography>
                    </Stack>
                )}
                <Stack
                    direction='row'
                    spacing={0.75}
                    sx={{
                        alignItems: 'center',
                    }}
                >
                    <ShowChart fontSize='small' color='action' />
                    <Typography
                        variant='body2'
                        sx={{
                            color: 'text.secondary',
                        }}
                    >
                        {liveClass.cohortRange}
                    </Typography>
                </Stack>
            </Stack>

            <Stack
                direction='row'
                sx={{
                    flexWrap: 'wrap',
                    gap: 0.75,
                    mb: 2,
                }}
            >
                {liveClass.type === SubscriptionTier.GameReview ? (
                    <Chip
                        label={t('gameReview')}
                        size='small'
                        variant='outlined'
                        icon={<Troubleshoot />}
                    />
                ) : (
                    <Chip
                        label={t('lecture')}
                        size='small'
                        variant='outlined'
                        icon={<PresenterIcon />}
                    />
                )}
                {liveClass.tags?.map((tag) => (
                    <Chip key={tag} label={tag} size='small' variant='outlined' />
                ))}
            </Stack>

            {liveClass.courseId && (
                <Button
                    component={Link}
                    href={`/courses/WORKSHOP/${liveClass.courseId}`}
                    sx={{ mb: 2 }}
                >
                    {t('recordingsPage.openCourse')}
                </Button>
            )}

            {liveClass.description && (
                <Typography
                    variant='body1'
                    sx={{
                        color: 'text.secondary',
                        mb: 4,
                    }}
                >
                    {liveClass.description}
                </Typography>
            )}

            <LiveClassCoaches liveClass={liveClass} />

            <UpcomingHomework liveClass={liveClass} onUpsell={setShowUpsell} />

            <Typography variant='h6' sx={{ mb: 2 }}>
                {t('recordingsPage.playlist')}
            </Typography>

            <Stack spacing={2}>
                {liveClass.recordings.map((recording) => {
                    const duration = formatRecordingDuration(recording.durationSeconds);
                    return (
                        <Card
                            key={recording.s3Key || recording.url}
                            variant='outlined'
                            sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' } }}
                        >
                            <CardActionArea onClick={() => onSelectRecording(recording)}>
                                <CardContent>
                                    <Typography variant='h6' component='h2' gutterBottom>
                                        {recording.title ?? formatRecordingDate(recording.date)}
                                    </Typography>

                                    <Stack
                                        direction='row'
                                        sx={{
                                            flexWrap: 'wrap',
                                            gap: 2,
                                            mb: recording.description ? 1.5 : 0,
                                        }}
                                    >
                                        {recording.title && (
                                            <Typography
                                                variant='body2'
                                                sx={{
                                                    color: 'text.secondary',
                                                }}
                                            >
                                                {formatRecordingDate(recording.date)}
                                            </Typography>
                                        )}
                                        {duration && (
                                            <Stack
                                                direction='row'
                                                spacing={0.5}
                                                sx={{
                                                    alignItems: 'center',
                                                }}
                                            >
                                                <Schedule fontSize='small' color='action' />
                                                <Typography
                                                    variant='body2'
                                                    sx={{
                                                        color: 'text.secondary',
                                                    }}
                                                >
                                                    {duration}
                                                </Typography>
                                            </Stack>
                                        )}
                                    </Stack>

                                    {recording.description && (
                                        <Stack
                                            direction='row'
                                            spacing={0.75}
                                            sx={{
                                                alignItems: 'flex-start',
                                            }}
                                        >
                                            <Tooltip title={t('recordingsPage.aiDescription')}>
                                                <AutoAwesome
                                                    fontSize='small'
                                                    sx={{ color: 'text.secondary' }}
                                                />
                                            </Tooltip>
                                            <Typography
                                                variant='body2'
                                                sx={{
                                                    color: 'text.secondary',
                                                }}
                                            >
                                                {recording.description}
                                            </Typography>
                                        </Stack>
                                    )}
                                </CardContent>
                            </CardActionArea>
                            <HomeworkButtons
                                liveClass={liveClass}
                                date={recording.homework?.date ?? recording.date}
                                homeworkName={recording.homework?.name}
                                onUpsell={setShowUpsell}
                            />
                        </Card>
                    );
                })}
            </Stack>

            {isPopupOpen && (
                <LiveClassVideoPopup
                    url={playingUrl}
                    title={selectedTitle}
                    loading={isPopupLoading}
                    onClose={onClosePopup}
                />
            )}

            <LiveClassUpsellDialog
                showUpsell={showUpsell}
                onClose={() => setShowUpsell(undefined)}
            />
        </Container>
    );
}
