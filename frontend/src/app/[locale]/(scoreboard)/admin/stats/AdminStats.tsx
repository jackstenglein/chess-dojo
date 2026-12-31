'use client';

import { RequestSnackbar, useRequest } from '@/api/Request';
import { getAdminStatistics } from '@/api/userApi';
import LoadingPage from '@/loading/LoadingPage';
import { GetAdminStatsResponse } from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import { Refresh } from '@mui/icons-material';
import { Button, Chip, Container, Stack, Tab, Tabs, Typography } from '@mui/material';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect } from 'react';
import { ActivityStats, useTrendSettings } from './ActivityStats';
import { CustomPlanStats } from './CustomPlanStats';
import { DrillStats } from './DrillStats';
import { MemberJourney } from './MemberJourney';
import { MemberStats } from './MemberStats';
import { Overview } from './Overview';
import { Results } from './Results';
import { SignupStats } from './SignupStats';
import { StarterStats } from './StarterStats';
import { TrainingStats } from './TrainingStats';
import { TrendControls } from './TrendControls';
import { useSetting } from './useSetting';
import { ViewStats } from './ViewStats';

type StatsTab = 'overview' | 'activity' | 'journey' | 'results' | 'drills' | 'views' | 'details';
type DetailView = 'accounts' | 'signups' | 'training' | 'starter' | 'custom';

const DETAIL_VIEWS: { value: DetailView; label: string }[] = [
    { value: 'accounts', label: 'Members' },
    { value: 'signups', label: 'Sign-ups' },
    { value: 'training', label: 'Training' },
    { value: 'starter', label: 'Starter Plan' },
    { value: 'custom', label: 'Custom plans' },
];

export function AdminStats() {
    const request = useRequest<GetAdminStatsResponse>();
    const [tab, setTab] = useSetting<StatsTab>('page.AdminStats.tab', 'overview');
    // The old Drills usage page links here.
    const toDrills = useSearchParams().get('tab') === 'drills';
    useEffect(() => {
        if (toDrills) setTab('drills');
    }, [toDrills, setTab]);

    const load = useCallback(() => {
        request.onStart();
        getAdminStatistics()
            .then((resp) => request.onSuccess(resp.data))
            .catch((err: unknown) => request.onFailure(err));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (!request.isSent()) {
            load();
        }
    }, [request, load]);

    const stats = request.data;
    if (!stats) {
        return (
            <>
                {request.isLoading() || !request.isSent() ? (
                    <LoadingPage />
                ) : (
                    <Container sx={{ py: 5 }}>
                        <Typography>Could not load the stats.</Typography>
                        <Button onClick={load}>Try again</Button>
                    </Container>
                )}
                <RequestSnackbar request={request} />
            </>
        );
    }

    return (
        <Container maxWidth='xl' sx={{ py: 5 }} data-testid='admin-stats'>
            <RequestSnackbar request={request} />
            <Stack spacing={4}>
                <Stack direction='row' sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
                    <Typography variant='h4' sx={{ fontWeight: 'bold' }}>
                        Site Stats
                    </Typography>
                    <Typography sx={{ color: 'text.secondary' }}>
                        As of {new Date(stats.generatedAt).toLocaleString()}
                    </Typography>
                    <Stack direction='row' sx={{ ml: 'auto', alignItems: 'center', gap: 2 }}>
                        <Button
                            startIcon={<Refresh />}
                            onClick={load}
                            loading={request.isLoading()}
                        >
                            Refresh
                        </Button>
                    </Stack>
                </Stack>

                <Tabs
                    value={tab}
                    onChange={(_, value: StatsTab) => setTab(value)}
                    sx={{ borderBottom: 1, borderColor: 'divider' }}
                    variant='scrollable'
                    scrollButtons='auto'
                    data-testid='admin-stats-tabs'
                >
                    <Tab value='overview' label='Overview' />
                    <Tab value='activity' label='Activity' />
                    <Tab value='journey' label='Member journey' />
                    <Tab value='results' label='Results' />
                    <Tab value='drills' label='Drills' />
                    <Tab value='views' label='Live Classes' />
                    <Tab value='details' label='Details' />
                </Tabs>

                {tab === 'overview' && <Overview />}
                {tab === 'activity' && <ActivityStats stats={stats} />}
                {tab === 'journey' && <MemberJourney />}
                {tab === 'results' && <Results />}
                {tab === 'drills' && <DrillStats />}
                {tab === 'views' && <ViewStats />}
                {tab === 'details' && <Details stats={stats} />}
            </Stack>
        </Container>
    );
}

/** The Details tab: one subject at a time, with the same range on each. */
function Details({ stats }: { stats: GetAdminStatsResponse }) {
    const { rangeIndex, setRangeIndex, who, setWho, range } = useTrendSettings();
    const [view, setView] = useSetting<DetailView>(
        'page.AdminStats.view',
        'accounts',
        DETAIL_VIEWS.map((v) => v.value),
    );
    const split = view === 'training' || view === 'starter';

    return (
        <Stack spacing={2}>
            <Stack direction='row' sx={{ flexWrap: 'wrap', gap: 1 }} data-testid='admin-stats-view'>
                {DETAIL_VIEWS.map(({ value, label }) => (
                    <Chip
                        key={value}
                        label={label}
                        clickable
                        color={view === value ? 'primary' : 'default'}
                        aria-pressed={view === value}
                        onClick={() => setView(value)}
                    />
                ))}
            </Stack>
            <TrendControls
                rangeIndex={rangeIndex}
                onRange={setRangeIndex}
                who={split ? who : undefined}
                onWho={setWho}
            />
            {view === 'accounts' && <MemberStats stats={stats} range={range} />}
            {view === 'signups' && <SignupStats stats={stats} range={range} />}
            {view === 'training' && <TrainingStats range={range} who={who} />}
            {view === 'starter' && <StarterStats stats={stats} range={range} who={who} />}
            {view === 'custom' && <CustomPlanStats stats={stats.customPlans} range={range} />}
        </Stack>
    );
}
