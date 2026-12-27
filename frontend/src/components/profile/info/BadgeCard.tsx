import { Link } from '@/components/navigation/Link';
import { usePuzzleRushBests } from '@/components/puzzles/rush/usePuzzleRushBests';
import { User } from '@/database/user';
import { calculateTacticsRating } from '@/exams/view/exam';
import { MilitaryTech, ZoomOutMap } from '@mui/icons-material';
import { Box, Card, CardContent, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import Image from 'next/image';
import { useEffect, useMemo, useState, type JSX } from 'react';
import { useTimelineContext } from '../activity/useTimeline';
import { showGeneratedBadge } from '../yearReview/entryVisibility';
import { recapYear } from '../yearReview/recapYear';
import { CHESSDOJO_MARK_PATHS } from '../yearReview/share/mark';
import { useWrappedStatus } from '../yearReview/useWrappedStatus';
import postmortem2023 from './2023-postmortem.png';
import postmortem2024 from './2024-postmortem.png';
import postmortem2025 from './2025-postmortem.png';
import { BadgCabinetDialog } from './BadgeCabinetDialog';
import BadgeDialog from './BadgeDialog';
import { Badge, detectNewBadge, getBadges } from './badgeHandler';
import { BadgeImage } from './BadgeImage';
import { CardTitle } from './CardTitle';

export const BadgeCard = ({ user }: { user: User }) => {
    const t = useTranslations('profile.info.badge');
    const [selectedBadge, setSelectedBadge] = useState<Badge>();
    const [isViewAllModalOpen, setIsViewAllModalOpen] = useState(false);
    const dojoRushBests = usePuzzleRushBests(user.username);
    const { entries: timeline, request: timelineRequest } = useTimelineContext();

    const [allBadges, earnedBadges] = useMemo(() => {
        const tacticsRating = calculateTacticsRating(user, dojoRushBests.data?.allTime?.score);
        const allBadges = getBadges(user, tacticsRating, timeline);
        const earnedBadges = allBadges.filter((badge) => badge.isEarned && !badge.isPreviousLevel);
        return [allBadges, earnedBadges];
    }, [user, dojoRushBests.data?.allTime?.score, timeline]);

    const [previousEarnedBadges, setPreviousEarnedBadges] = useState<Badge[]>();
    const badges: JSX.Element[] = [];
    const tWrapped = useTranslations('wrapped');
    const recap = recapYear(new Date());
    const wrappedStatus = useWrappedStatus(user.username, recap);
    if (showGeneratedBadge(wrappedStatus, recap)) {
        badges.push(
            <Link
                key={`wrapped-${recap}`}
                href={`/profile/${user.username}/wrapped/${recap}?source=badge`}
            >
                <Tooltip title={tWrapped('watchYear', { year: recap, wrapped: tWrapped('name') })}>
                    <svg
                        width={50}
                        height={50}
                        viewBox='0 0 50 50'
                        role='img'
                        aria-label={tWrapped('watchYear', {
                            year: recap,
                            wrapped: tWrapped('name'),
                        })}
                    >
                        <circle cx='25' cy='25' r='25' fill='#000' />
                        <circle
                            cx='25'
                            cy='25'
                            r='22.75'
                            fill='none'
                            stroke='#F7941F'
                            strokeWidth='1.5'
                        />
                        <g transform='translate(13.5 9.5) scale(0.0597)' fill='#F7941F'>
                            {CHESSDOJO_MARK_PATHS.map((path) => (
                                <path key={path} d={path} />
                            ))}
                        </g>
                        <text
                            x='25'
                            y='40.5'
                            textAnchor='middle'
                            fill='#fff'
                            fontSize='8.5'
                            fontWeight='700'
                            letterSpacing='0.12em'
                            fontFamily='inherit'
                        >
                            {recap}
                        </text>
                    </svg>
                </Tooltip>
            </Link>,
        );
    }

    const handleBadgeClick = (badge: Badge) => {
        setSelectedBadge(badge);
    };

    const handleCloseDialog = () => {
        setSelectedBadge(undefined);
    };

    const dataFullyLoaded =
        timeline.length > 0 &&
        dojoRushBests.isSent() &&
        !dojoRushBests.isLoading() &&
        !timelineRequest.isLoading();

    useEffect(() => {
        const result = detectNewBadge(previousEarnedBadges, earnedBadges, dataFullyLoaded);
        switch (result.action) {
            case 'initialize':
                setPreviousEarnedBadges(result.badges);
                break;
            case 'new_badge':
                setPreviousEarnedBadges(result.allEarned);
                setSelectedBadge(result.newBadge);
                break;
        }
    }, [
        earnedBadges,
        previousEarnedBadges,
        setSelectedBadge,
        setPreviousEarnedBadges,
        dataFullyLoaded,
    ]);

    if (!user.createdAt || user.createdAt < '2025-12-31') {
        badges.push(
            <Link key='postmortem-2025' href={`/profile/${user.username}/postmortem/2025`}>
                <Tooltip title={t('viewMyPostmortem', { year: 2025 })}>
                    <Image
                        src={postmortem2025}
                        alt={t('postmortemAlt', { year: 2025 })}
                        width={50}
                        height={50}
                    />
                </Tooltip>
            </Link>,
        );
    }

    if (!user.createdAt || user.createdAt < '2024-12') {
        badges.push(
            <Link key='postmortem-2024' href={`/profile/${user.username}/postmortem/2024`}>
                <Tooltip title={t('viewMyPostmortem', { year: 2024 })}>
                    <Image
                        src={postmortem2024}
                        alt={t('postmortemAlt', { year: 2024 })}
                        width={50}
                        height={50}
                    />
                </Tooltip>
            </Link>,
        );
    }

    if (!user.createdAt || user.createdAt < '2023-12') {
        badges.push(
            <Link key='postmortem-2023' href={`/profile/${user.username}/postmortem/2023`}>
                <Tooltip title={t('viewMyPostmortem', { year: 2023 })}>
                    <Image
                        src={postmortem2023}
                        alt={t('postmortemAlt', { year: 2023 })}
                        width={50}
                        height={50}
                    />
                </Tooltip>
            </Link>,
        );
    }

    for (const badge of earnedBadges) {
        badges.push(<BadgeImage badge={badge} onClick={handleBadgeClick} />);
    }

    return (
        <>
            <Card>
                <Stack
                    direction='row'
                    sx={{
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        px: 2,
                        pt: 2,
                    }}
                >
                    <CardTitle
                        icon={<MilitaryTech sx={{ color: 'dojoOrange.main' }} aria-hidden />}
                    >
                        {t('badgesCardTitle')}
                    </CardTitle>
                    <Tooltip title={t('viewAllBadges')}>
                        <IconButton
                            size='small'
                            aria-label={t('viewAllBadges')}
                            onClick={() => setIsViewAllModalOpen(true)}
                            sx={{ color: 'text.secondary' }}
                        >
                            <ZoomOutMap fontSize='small' />
                        </IconButton>
                    </Tooltip>
                </Stack>
                <CardContent sx={{ pt: 1, pb: 2, px: 2 }}>
                    <Stack
                        direction='row'
                        sx={{
                            columnGap: 0.75,
                            flexWrap: 'wrap',
                            rowGap: 1,
                            alignItems: 'center',
                            p: 1,
                        }}
                    >
                        {badges.map((badge, idx) => (
                            <Box
                                key={idx}
                                sx={{
                                    height: '50px',
                                    width: '50px',
                                    '&:hover': {
                                        transform: 'scale(1.1)',
                                        transition: 'transform 0.2s',
                                    },
                                }}
                            >
                                {badge}
                            </Box>
                        ))}
                        {badges.length === 0 && (
                            <Typography
                                variant='body2'
                                color='textSecondary'
                                sx={{ textAlign: 'center', width: 1 }}
                            >
                                No badges earned yet. Complete tasks in your training plan to unlock
                                badges.
                            </Typography>
                        )}
                    </Stack>
                </CardContent>
            </Card>

            <BadgeDialog selectedBadge={selectedBadge} handleCloseDialog={handleCloseDialog} />

            <BadgCabinetDialog
                isOpen={isViewAllModalOpen}
                onClose={() => setIsViewAllModalOpen(false)}
                allBadges={allBadges}
            />
        </>
    );
};
