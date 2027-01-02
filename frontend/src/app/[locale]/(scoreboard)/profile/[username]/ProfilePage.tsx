'use client';

import NotFoundPage from '@/NotFoundPage';
import { useApi } from '@/api/Api';
import { useRequest } from '@/api/Request';
import { AuthStatus, useAuth } from '@/auth/Auth';
import ProfileOpeningsSection from '@/components/openings/ProfileOpeningsSection';
import { SwitchCohortPrompt } from '@/components/profile/SwitchCohortPrompt';
import ActivityTab from '@/components/profile/activity/ActivityTab';
import { TimelineProvider } from '@/components/profile/activity/useTimeline';
import { ProfileAdminTab } from '@/components/profile/admin/ProfileAdminTab';
import { DirectoriesSection } from '@/components/profile/directories/DirectoriesSection';
import { DirectoryCacheProvider } from '@/components/profile/directories/DirectoryCache';
import { BadgeCard } from '@/components/profile/info/BadgeCard';
import DojoScoreCard from '@/components/profile/info/DojoScoreCard';
import { HeatmapCard } from '@/components/profile/info/HeatmapCard';
import { NewsfeedCard } from '@/components/profile/info/NewsfeedCard';
import { UserCard } from '@/components/profile/info/UserCard';
import { LiveClassesTab } from '@/components/profile/liveClasses/LiveClassesTab';
import ResultsTab from '@/components/profile/results/ResultsTab';
import StatsTab from '@/components/profile/stats/StatsTab';
import { TrainingPlanTab } from '@/components/profile/trainingPlan/TrainingPlanTab';
import { WrappedBanner } from '@/components/profile/yearReview/WrappedBanner';
import { PuzzleStatsTab } from '@/components/puzzles/stats/PuzzleStatsTab';
import { getConfig } from '@/config';
import {
    getRatingUsername,
    hasCreatedProfile,
    hideRatingUsername,
    RatingSystem,
    User,
} from '@/database/user';
import { useNextSearchParams } from '@/hooks/useNextSearchParams';
import LoadingPage from '@/loading/LoadingPage';
import ClubsTab from '@/profile/clubs/ClubsTab';
import CoachTab from '@/profile/coach/CoachTab';
import ProfileCreatorPage from '@/profile/creator/ProfileCreatorPage';
import { ChessDojoIcon } from '@/style/ChessDojoIcon';
import { PawnIcon } from '@/style/ChessIcons';
import { PresenterIcon } from '@/style/PresenterIcon';
import {
    getSubscriptionTier,
    SubscriptionTier,
} from '@jackstenglein/chess-dojo-common/src/database/user';
import {
    AccountTree,
    AdminPanelSettings,
    Extension,
    Groups,
    Leaderboard,
    PieChart,
    RocketLaunch,
    Timeline,
} from '@mui/icons-material';
import { TabContext, TabPanel } from '@mui/lab';
import { Box, Chip, Container, Stack, Tab, Tabs, useMediaQuery } from '@mui/material';
import { useTranslations } from 'next-intl';
import { ReactNode, useEffect, type JSX } from 'react';

export function ProfilePage({ username }: { username?: string }) {
    const { user, status } = useAuth();
    if (status === AuthStatus.Loading) {
        return <LoadingPage />;
    }

    if (!user) {
        return <NotFoundPage />;
    }
    return <AuthProfilePage currentUser={user} username={username} />;
}

function AuthProfilePage({ currentUser, username }: { currentUser: User; username?: string }) {
    const t = useTranslations('profile.profilePage');
    const api = useApi();
    const request = useRequest<User>();
    const isSmall = useMediaQuery((theme) => theme.breakpoints.down('md'));
    const isLarge = useMediaQuery((theme) => theme.breakpoints.up('lg'));

    const currentUserProfile = !username || username === currentUser?.username;

    const { searchParams, updateSearchParams } = useNextSearchParams(
        currentUserProfile ? { view: 'progress' } : { view: 'stats' },
    );

    const isFiles = searchParams.get('view') === 'files';
    useEffect(() => {
        if (isFiles) {
            updateSearchParams({ view: 'games' });
        }
    }, [isFiles, updateSearchParams]);

    const isOpeningsOnOtherProfile = !currentUserProfile && searchParams.get('view') === 'openings';
    useEffect(() => {
        if (isOpeningsOnOtherProfile) {
            updateSearchParams({ view: 'stats' });
        }
    }, [isOpeningsOnOtherProfile, updateSearchParams]);

    useEffect(() => {
        if (!currentUserProfile && !request.isSent()) {
            request.onStart();
            api.getUserPublic(username)
                .then((response) => {
                    request.onSuccess(response.data);
                })
                .catch((err: unknown) => {
                    request.onFailure(err);
                });
        }
    }, [api, currentUserProfile, request, username]);

    const user = currentUserProfile ? currentUser : request.data;
    // Puzzle stats are private: only the member, coaches and admins can see them.
    // Beta site only for now.
    const canSeePuzzleStats =
        getConfig().isBeta && (currentUserProfile || currentUser.isAdmin || currentUser.isCoach);

    if (currentUserProfile && !hasCreatedProfile(currentUser)) {
        return <ProfileCreatorPage />;
    }

    if (!user && (!request.isSent() || request.isLoading())) {
        return <LoadingPage />;
    } else if (!user) {
        return <NotFoundPage />;
    }

    const setFollowerCount = (count: number) => {
        request.onSuccess({
            ...user,
            followerCount: count,
        });
    };

    const showResultsTab = [RatingSystem.Lichess, RatingSystem.Chesscom].some((rs) => {
        if (!getRatingUsername(user, rs)) {
            return false;
        }
        return currentUserProfile || !hideRatingUsername(user, rs);
    });

    return (
        <Container
            maxWidth={false}
            sx={{
                py: 6,
                display: 'grid',
                gridTemplateAreas: {
                    xs: `"userInfo"
                         "profile"`,
                    sm: `"userInfo scorecard"
                         "profile profile"`,
                    md: `"userInfo heatmap"
                         "profile profile"`,
                    lg: `"userInfo  profile"
                         "heatmap   profile"
                         "scorecard profile"
                         "badges    profile"
                         "newsfeed  profile"
                         ".         profile"`,
                },
                gridTemplateColumns: {
                    xs: '100%',
                    sm: 'repeat(2, minmax(0, 1fr))',
                    lg: '350px minmax(750px, 1fr)',
                    xl: 'minmax(350px, 400px) minmax(750px, 1500px)',
                },
                gridTemplateRows: {
                    lg: `auto auto auto auto auto 1fr`,
                },
                gridAutoColumns: 0,
                columnGap: 2,
                rowGap: 2,
                '@media (min-width:2250px)': {
                    gridTemplateAreas: `"userInfo  profile heatmap"
                                        "userInfo  profile badges"
                                        "scorecard profile badges"
                                        "newsfeed  profile ."
                                        ".         profile ."`,
                    gridTemplateColumns:
                        'minmax(350px, 400px) minmax(750px, 1500px) minmax(350px, 400px)',
                    gridTemplateRows: `auto auto auto auto 1fr`,
                    columnGap: 4,
                },
            }}
        >
            <TimelineProvider owner={user.username}>
                <Box sx={{ gridArea: 'profile', width: '100%', typography: 'body1' }}>
                    {currentUserProfile ? <WrappedBanner username={currentUser.username} /> : null}
                    <TabContext value={searchParams.get('view') || 'stats'}>
                        <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
                            <Tabs
                                value={searchParams.get('view') || 'stats'}
                                onChange={(_, tab: string) => updateSearchParams({ view: tab })}
                                aria-label={t('tabsAriaLabel')}
                                variant='scrollable'
                            >
                                {currentUser.isAdmin && (
                                    <ProfileTab
                                        label='Admin'
                                        value='admin'
                                        icon={<AdminPanelSettings fontSize='small' />}
                                    />
                                )}

                                {(getSubscriptionTier(user) === SubscriptionTier.GameReview ||
                                    getSubscriptionTier(user) === SubscriptionTier.Lecture) && (
                                    <ProfileTab
                                        label={
                                            <Stack
                                                direction='row'
                                                sx={{
                                                    alignItems: 'center',
                                                }}
                                            >
                                                {t('tabLiveClasses')}
                                                <Chip
                                                    label={t('newChip')}
                                                    color='success'
                                                    size='small'
                                                    sx={{ ml: 1 }}
                                                />
                                            </Stack>
                                        }
                                        value='classes'
                                        icon={<PresenterIcon fontSize='small' />}
                                    />
                                )}
                                <ProfileTab
                                    label={t('tabRatings')}
                                    value='stats'
                                    icon={<Timeline fontSize='small' />}
                                />
                                {user.isCoach && (
                                    <ProfileTab
                                        label={t('tabCoaching')}
                                        value='coaching'
                                        icon={<RocketLaunch fontSize='small' />}
                                    />
                                )}
                                <ProfileTab
                                    id='training-plan-tab'
                                    label={t('tabTrainingPlan')}
                                    value='progress'
                                    icon={<ChessDojoIcon fontSize='small' />}
                                />
                                <ProfileTab
                                    label={t('tabActivity')}
                                    value='activity'
                                    icon={<PieChart fontSize='small' />}
                                />
                                <ProfileTab
                                    label={t('tabGames')}
                                    value='games'
                                    icon={<PawnIcon fontSize='small' />}
                                />
                                {currentUserProfile && (
                                    <ProfileTab
                                        label='Openings'
                                        value='openings'
                                        icon={<AccountTree fontSize='small' />}
                                        data-testid='profile-tab-openings'
                                    />
                                )}
                                {showResultsTab && (
                                    <ProfileTab
                                        label={t('tabResults')}
                                        value='results'
                                        icon={<Leaderboard fontSize='small' />}
                                    />
                                )}
                                {canSeePuzzleStats && (
                                    <ProfileTab
                                        label='Puzzle Stats'
                                        value='puzzles'
                                        icon={<Extension fontSize='small' />}
                                    />
                                )}
                                <ProfileTab
                                    label={t('tabClubs')}
                                    value='clubs'
                                    icon={<Groups fontSize='small' />}
                                    data-testid='profile-tab-clubs'
                                />
                            </Tabs>
                        </Box>
                        <TabPanel value='classes' sx={{ px: 0, pl: { lg: 1 } }}>
                            <LiveClassesTab user={user} />
                        </TabPanel>
                        <TabPanel value='stats' sx={{ px: 0, pl: { lg: 1 } }}>
                            <StatsTab user={user} />
                        </TabPanel>
                        <TabPanel value='coaching' sx={{ px: 0, pl: { lg: 1 } }}>
                            <CoachTab user={user} />
                        </TabPanel>
                        <TabPanel value='progress' sx={{ px: { xs: 0 }, pl: { lg: 1 } }}>
                            <TrainingPlanTab user={user} />
                        </TabPanel>
                        <TabPanel value='activity' sx={{ px: 0, pl: { lg: 1 } }}>
                            <ActivityTab user={user} />
                        </TabPanel>
                        <TabPanel value='games' sx={{ px: 0 }}>
                            <DirectoryCacheProvider>
                                <DirectoriesSection
                                    namespace={currentUserProfile ? 'own-profile' : 'other-profile'}
                                    defaultDirectoryOwner={user.username}
                                    enableNavigationMenu={currentUserProfile}
                                    defaultNavigationMenuOpen={true}
                                    defaultColumnVisibility={{
                                        type: true,
                                        name: true,
                                        result: true,
                                        owner: true,
                                        createdAt: true,
                                    }}
                                />
                            </DirectoryCacheProvider>
                        </TabPanel>
                        {currentUserProfile && (
                            <TabPanel value='openings' sx={{ px: 0, pl: { lg: 1 } }}>
                                <ProfileOpeningsSection username={user.username} isOwnProfile />
                            </TabPanel>
                        )}
                        <TabPanel value='results' sx={{ px: 0, pl: { lg: 1 } }}>
                            {showResultsTab && <ResultsTab user={user} />}
                        </TabPanel>
                        {canSeePuzzleStats && (
                            <TabPanel value='puzzles' sx={{ px: 0, pl: { lg: 1 } }}>
                                <PuzzleStatsTab username={user.username} />
                            </TabPanel>
                        )}
                        <TabPanel value='clubs' sx={{ px: 0, pl: { lg: 1 } }}>
                            <ClubsTab user={user} />
                        </TabPanel>
                        {currentUser.isAdmin && (
                            <TabPanel value='admin' sx={{ px: 0, pl: { lg: 1 } }}>
                                <ProfileAdminTab
                                    profileUsername={user.username}
                                    onProfileUserUpdated={
                                        currentUserProfile ? undefined : (u) => request.onSuccess(u)
                                    }
                                />
                            </TabPanel>
                        )}
                    </TabContext>
                </Box>

                {currentUserProfile && <SwitchCohortPrompt />}

                <Box sx={{ gridArea: 'userInfo' }}>
                    <UserCard user={user} setFollowerCount={setFollowerCount} />
                </Box>

                {!isSmall && (
                    <Box sx={{ gridArea: 'heatmap', display: { xs: 'none', md: 'initial' } }}>
                        <HeatmapCard workGoalHistory={user.workGoalHistory ?? []} />
                    </Box>
                )}

                {(isSmall || isLarge) && (
                    <Box sx={{ gridArea: 'scorecard' }}>
                        <DojoScoreCard user={user} cohort={user.dojoCohort} />
                    </Box>
                )}

                <Box sx={{ gridArea: 'badges', display: { xs: 'none', lg: 'initial' } }}>
                    <BadgeCard user={user} />
                </Box>

                {currentUserProfile && (
                    <Box sx={{ gridArea: 'newsfeed' }}>
                        <NewsfeedCard />
                    </Box>
                )}
            </TimelineProvider>
        </Container>
    );
}

function ProfileTab({
    label,
    value,
    icon,
    ...others
}: {
    label: ReactNode;
    value: string;
    icon: JSX.Element;
    [key: string]: string | JSX.Element | ReactNode;
}) {
    return (
        <Tab
            {...others}
            label={label}
            value={value}
            icon={icon}
            iconPosition='start'
            sx={{ minHeight: '48px' }}
        />
    );
}
