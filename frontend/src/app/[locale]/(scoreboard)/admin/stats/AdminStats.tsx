'use client';

import { RequestSnackbar, useRequest } from '@/api/Request';
import { getAdminStatistics } from '@/api/userApi';
import LoadingPage from '@/loading/LoadingPage';
import {
    AdminStatsMemberGroup,
    AdminStatsMembers,
    GetAdminStatsResponse,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import { Refresh } from '@mui/icons-material';
import {
    Button,
    Card,
    CardContent,
    Container,
    Grid,
    Stack,
    Tab,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Tabs,
    ToggleButton,
    ToggleButtonGroup,
    Typography,
} from '@mui/material';
import { BarChart, LineChart } from '@mui/x-charts';
import { useCallback, useEffect, useMemo } from 'react';
import { CustomPlanStats } from './CustomPlanStats';
import { EngagementDetails } from './EngagementDetails';
import { MemberJourney } from './MemberJourney';
import { Overview } from './Overview';
import { Results } from './Results';
import { SignupStats } from './SignupStats';
import { StarterStats } from './StarterStats';
import {
    formatChange,
    formatPercent,
    formatPeriod,
    formatWeek,
    historyByPeriod,
    percent,
    Period,
    PERIOD_UNITS,
    signupRows,
    snapshotWeekAgo,
    STARTER_PLAN_LAUNCH_DAY,
    starterRows,
    weekOf,
} from './statsFormat';
import { number, Section, Tile } from './StatsLayout';
import { UsageStats } from './UsageStats';
import { useSetting } from './useSetting';
import { ViewStats } from './ViewStats';

const RANGES: Record<Period, { value: number; label: string }[]> = {
    day: [
        { value: 14, label: '14 days' },
        { value: 30, label: '30 days' },
        { value: 60, label: '60 days' },
        { value: 120, label: '120 days' },
    ],
    week: [
        { value: 8, label: '8 weeks' },
        { value: 13, label: '3 months' },
        { value: 26, label: '6 months' },
        { value: 52, label: '1 year' },
    ],
    month: [
        { value: 6, label: '6 months' },
        { value: 12, label: '12 months' },
        { value: 24, label: '24 months' },
        { value: 0, label: 'All' },
    ],
    year: [
        { value: 3, label: '3 years' },
        { value: 0, label: 'All' },
    ],
};

type StatsTab = 'overview' | 'journey' | 'results' | 'views' | 'details';
type DetailView = 'accounts' | 'signups' | 'engagement' | 'plan' | 'starter' | 'custom';

export function AdminStats() {
    const request = useRequest<GetAdminStatsResponse>();
    const [period, setPeriod] = useSetting<Period>('page.AdminStats.period', 'week');
    const [tab, setTab] = useSetting<StatsTab>('page.AdminStats.tab', 'overview');
    const [view, setView] = useSetting<DetailView>('page.AdminStats.view', 'accounts');
    const [ranges, setRanges] = useSetting<Record<Period, number>>('page.AdminStats.ranges', {
        day: 30,
        week: 13,
        month: 12,
        year: 0,
    });
    const range = ranges[period];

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
    const rows = useMemo(
        () => (stats ? signupRows(stats, period, range, new Date(stats.generatedAt)) : []),
        [stats, period, range],
    );
    const starterWeeks = useMemo(
        () =>
            stats?.starterWeeks
                ? starterRows(
                      stats.starterWeeks,
                      0,
                      new Date(stats.generatedAt),
                      weekOf(new Date(`${STARTER_PLAN_LAUNCH_DAY}T00:00:00Z`)),
                  )
                : [],
        [stats],
    );
    const history = useMemo(
        () => (stats ? historyByPeriod(stats.history, period) : []),
        [stats, period],
    );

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

    const { totals } = stats;
    const totalPaid = totals.paying + totals.churned;
    const weekAgo = snapshotWeekAgo(stats.history, new Date(stats.generatedAt));
    const detail = tab === 'details' ? view : undefined;
    const unit = PERIOD_UNITS[period];
    const label = (key: string) => formatPeriod(key, period);

    const rangeToggle = (
        <ToggleButtonGroup
            size='small'
            exclusive
            value={range}
            onChange={(_, value: number | null) =>
                value !== null && setRanges((r) => ({ ...r, [period]: value }))
            }
        >
            {RANGES[period].map((r) => (
                <ToggleButton key={r.value} value={r.value}>
                    {r.label}
                </ToggleButton>
            ))}
        </ToggleButtonGroup>
    );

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
                    <Tab value='journey' label='Member journey' />
                    <Tab value='results' label='Results' />
                    <Tab value='views' label='Views' />
                    <Tab value='details' label='Details' />
                </Tabs>

                {detail === 'signups' && (
                    <SignupStats
                        stats={stats}
                        rows={rows}
                        period={period}
                        rangeToggle={rangeToggle}
                    />
                )}

                {tab === 'overview' && <Overview />}
                {tab === 'journey' && <MemberJourney />}
                {tab === 'results' && <Results />}
                {tab === 'views' && <ViewStats />}

                {tab === 'details' && (
                    <Stack direction='row' sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
                        <ToggleButtonGroup
                            size='small'
                            exclusive
                            value={view}
                            onChange={(_, value: DetailView | null) => value && setView(value)}
                            data-testid='admin-stats-view'
                        >
                            <ToggleButton value='accounts'>Accounts</ToggleButton>
                            <ToggleButton value='signups'>Sign-ups</ToggleButton>
                            <ToggleButton value='engagement'>Engagement</ToggleButton>
                            <ToggleButton value='plan'>Training</ToggleButton>
                            <ToggleButton value='starter'>Starter Plan</ToggleButton>
                            <ToggleButton value='custom'>Custom plans</ToggleButton>
                        </ToggleButtonGroup>
                        <ToggleButtonGroup
                            size='small'
                            exclusive
                            value={period}
                            onChange={(_, value: Period | null) => value && setPeriod(value)}
                            sx={{ ml: 'auto' }}
                            data-testid='admin-stats-period'
                        >
                            <ToggleButton value='day'>Daily</ToggleButton>
                            <ToggleButton value='week'>Weekly</ToggleButton>
                            <ToggleButton value='month'>Monthly</ToggleButton>
                            <ToggleButton value='year'>Yearly</ToggleButton>
                        </ToggleButtonGroup>
                    </Stack>
                )}

                {detail === 'engagement' && (
                    <EngagementDetails
                        stats={stats}
                        totals={stats.totals}
                        now={new Date(stats.generatedAt)}
                    />
                )}

                {detail === 'plan' && <UsageStats period={period} />}

                {detail === 'custom' && (
                    <CustomPlanStats
                        stats={stats.customPlans}
                        period={period}
                        now={new Date(stats.generatedAt)}
                    />
                )}

                {detail === 'starter' && (
                    <StarterStats
                        starter={stats.starter}
                        weekly={
                            stats.starterWeeks && (
                                <Section
                                    title='Starter Plan activity by week'
                                    subtitle='Members who marked at least one Starter Plan task done that week, since it went live for new sign-ups on Dec 2, 2026. Always weekly; paying means subscribed now.'
                                >
                                    <Card variant='outlined'>
                                        <CardContent>
                                            <BarChart
                                                height={280}
                                                xAxis={[
                                                    {
                                                        data: starterWeeks.map((w) => w.week),
                                                        scaleType: 'band',
                                                        valueFormatter: (w: string) =>
                                                            formatWeek(w),
                                                    },
                                                ]}
                                                series={[
                                                    {
                                                        data: starterWeeks.map((w) => w.free),
                                                        label: 'Free',
                                                    },
                                                    {
                                                        data: starterWeeks.map((w) => w.paying),
                                                        label: 'Paying',
                                                    },
                                                ]}
                                            />
                                        </CardContent>
                                    </Card>
                                </Section>
                            )
                        }
                    />
                )}

                {detail === 'accounts' && (
                    <>
                        <Section
                            title='Accounts'
                            subtitle={
                                weekAgo
                                    ? `Changes are against ${formatWeek(weekAgo.date, true)}.`
                                    : 'Changes against last week appear once a week of nightly snapshots is saved.'
                            }
                        >
                            <Grid container spacing={2}>
                                <Tile
                                    label='Total accounts'
                                    value={number(totals.accounts)}
                                    change={formatChange(totals.accounts, weekAgo?.accounts)}
                                />
                                <Tile
                                    label='Free'
                                    value={number(totals.free)}
                                    detail={`${number(totals.notOnboarded)} never picked a cohort`}
                                    change={formatChange(totals.free, weekAgo?.free)}
                                />
                                <Tile
                                    label='Paying (lifetime)'
                                    value={number(totalPaid)}
                                    detail={`${formatPercent(percent(totalPaid, totals.accounts))} of accounts · ${number(totals.paying)} subscribed now, ${number(totals.churned)} canceled`}
                                    change={formatChange(totalPaid, weekAgo?.paid)}
                                />
                                <Tile
                                    label='Subscribed now'
                                    value={number(totals.paying)}
                                    change={formatChange(totals.paying, weekAgo?.paying)}
                                />
                                <Tile label='Complimentary' value={number(totals.complimentary)} />
                            </Grid>
                        </Section>

                        <Section
                            title='Activity'
                            subtitle='Accounts whose data changed in the period (logging progress, editing their profile, and so on).'
                        >
                            <Grid container spacing={2}>
                                <Tile label='Active today' value={number(totals.active1)} />
                                <Tile
                                    label='Active this week'
                                    value={number(totals.active7)}
                                    change={formatChange(totals.active7, weekAgo?.active7)}
                                />
                                <Tile
                                    label='Active in 30 days'
                                    value={number(totals.active30)}
                                    detail={`${number(totals.freeActive30)} free + ${number(totals.paidActive30)} paying + ${number(totals.complimentaryActive30)} complimentary`}
                                    change={formatChange(totals.active30, weekAgo?.active30)}
                                />
                                <Tile
                                    label='Free, active in 30 days'
                                    value={number(totals.freeActive30)}
                                    detail={`${formatPercent(percent(totals.freeActive30, totals.free))} of free`}
                                    change={formatChange(
                                        totals.freeActive30,
                                        weekAgo?.freeActive30,
                                    )}
                                />
                                <Tile
                                    label='Paying (lifetime), active in 30 days'
                                    value={number(totals.paidActive30)}
                                    detail={`${formatPercent(percent(totals.paidActive30, totalPaid))} of paying`}
                                />
                            </Grid>
                        </Section>

                        {stats.members && (
                            <Section
                                title='Free and paying members'
                                subtitle='Paying means subscribed now (not complimentary). The Dojo Starter Plan is shown to members who joined since it launched, and to existing members who chose to start it.'
                            >
                                <MemberTable members={stats.members} />
                            </Section>
                        )}

                        <Section title='Cohorts' subtitle='Accounts in each cohort now.'>
                            <Card variant='outlined'>
                                <CardContent>
                                    <BarChart
                                        height={340}
                                        xAxis={[
                                            {
                                                data: stats.cohorts.map((c) => c.cohort),
                                                scaleType: 'band',
                                                tickLabelStyle: { angle: -45, textAnchor: 'end' },
                                                height: 60,
                                            },
                                        ]}
                                        series={[
                                            {
                                                data: stats.cohorts.map((c) => c.free),
                                                label: 'Free',
                                                stack: 'cohort',
                                            },
                                            {
                                                data: stats.cohorts.map((c) => c.paid),
                                                label: 'Paying (lifetime)',
                                                stack: 'cohort',
                                            },
                                            {
                                                data: stats.cohorts.map((c) => c.active30),
                                                label: 'Active in 30 days',
                                            },
                                        ]}
                                    />
                                </CardContent>
                            </Card>
                        </Section>

                        <Section
                            title={`History by ${unit}`}
                            subtitle={`Totals saved every night, shown as they were at the end of each ${unit}, so this fills in over time.`}
                        >
                            {history.length < 2 ? (
                                <Typography sx={{ color: 'text.secondary' }}>
                                    {stats.history.length === 0
                                        ? 'No nightly snapshots yet. The first one is saved tonight.'
                                        : `Saved since ${formatWeek(stats.history[0].date, true)}. The chart appears once two ${unit}s have snapshots.`}
                                </Typography>
                            ) : (
                                <Card variant='outlined'>
                                    <CardContent>
                                        <LineChart
                                            height={300}
                                            xAxis={[
                                                {
                                                    data: history.map((h) => h.key),
                                                    scaleType: 'point',
                                                    valueFormatter: label,
                                                },
                                            ]}
                                            series={[
                                                {
                                                    // Snapshots from before `paid` was saved fall back to `paying`.
                                                    data: history.map((h) => h.paid ?? h.paying),
                                                    label: 'Paying (lifetime)',
                                                },
                                                {
                                                    data: history.map((h) => h.paying),
                                                    label: 'Subscribed now',
                                                },
                                                {
                                                    data: history.map((h) => h.active30),
                                                    label: 'Active in 30 days',
                                                },
                                                {
                                                    data: history.map((h) => h.active7),
                                                    label: 'Active this week',
                                                },
                                                {
                                                    data: history.map(
                                                        (h) => h.starterStarted ?? null,
                                                    ),
                                                    label: 'Started the Starter Plan',
                                                },
                                            ]}
                                        />
                                    </CardContent>
                                </Card>
                            )}
                        </Section>
                    </>
                )}
            </Stack>
        </Container>
    );
}

/** The rows of the member table: a count and what its percentage is of. */
const MEMBER_ROWS: {
    label: string;
    value: (g: AdminStatsMemberGroup) => number;
    of?: (g: AdminStatsMemberGroup) => number;
    ofLabel?: string;
}[] = [
    { label: 'Members', value: (g) => g.accounts },
    { label: 'Picked a cohort', value: (g) => g.onboarded, of: (g) => g.accounts },
    { label: 'Active today', value: (g) => g.active1, of: (g) => g.accounts },
    { label: 'Active this week', value: (g) => g.active7, of: (g) => g.accounts },
    { label: 'Active in 30 days', value: (g) => g.active30, of: (g) => g.accounts },
    {
        label: 'Started the Starter Plan',
        value: (g) => g.starterStarted,
        of: (g) => g.onboarded,
        ofLabel: 'of those with a cohort',
    },
    {
        label: 'Finished or skipped it',
        value: (g) => g.starterFinished,
        of: (g) => g.starterStarted,
        ofLabel: 'of those who started',
    },
    {
        label: 'Still on it',
        value: (g) => g.starterStarted - g.starterFinished,
        of: (g) => g.starterStarted,
        ofLabel: 'of those who started',
    },
    {
        label: 'Made a custom plan',
        value: (g) => g.customPlan,
        of: (g) => g.onboarded,
        ofLabel: 'of those with a cohort',
    },
];

function MemberTable({ members }: { members: AdminStatsMembers }) {
    const groups = [members.free, members.paying];
    return (
        <TableContainer component={Card} variant='outlined'>
            <Table size='small'>
                <TableHead>
                    <TableRow>
                        <TableCell />
                        <TableCell align='right'>Free</TableCell>
                        <TableCell align='right'>Paying</TableCell>
                        <TableCell />
                    </TableRow>
                </TableHead>
                <TableBody>
                    {MEMBER_ROWS.map((row) => (
                        <TableRow key={row.label} hover>
                            <TableCell>{row.label}</TableCell>
                            {groups.map((g, i) => (
                                <TableCell key={i} align='right'>
                                    {number(row.value(g))}
                                    {row.of &&
                                        ` (${formatPercent(percent(row.value(g), row.of(g)))})`}
                                </TableCell>
                            ))}
                            <TableCell sx={{ color: 'text.secondary' }}>
                                {row.of && (row.ofLabel ?? 'of members')}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </TableContainer>
    );
}
