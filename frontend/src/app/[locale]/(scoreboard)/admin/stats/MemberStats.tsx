import {
    ADMIN_PAID_TIERS,
    AdminStatsMemberGroup,
    AdminStatsSnapshot,
    GetAdminStatsResponse,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import { Alert, Grid, LinearProgress } from '@mui/material';
import { formatPercent } from './statsFormat';
import { number } from './StatsLayout';
import { CompareCard, RankCard, TrendCard } from './TrendCard';
import {
    accountsByPeriod,
    dailyWindow,
    FREE_SERIES,
    lastFullDay,
    PAID_SERIES,
    SERIES_COLORS,
    shareOf,
    snapshotRows,
    sum,
    trendOf,
    TrendRange,
    trendWindow,
} from './trends';
import { useAdminUsage } from './useAdminUsage';

/** What the numbers of this view are compared with: they are totals, not amounts per period. */
const THAN = 'the start of this range';

const TIER_LABELS = { BASIC: 'Core', LECTURE: 'Workshop', GAME_REVIEW: 'Sensei Review' };

/** The nightly totals that have a chart. */
const SNAPSHOTS: {
    title: string;
    help?: string;
    value: (snapshot: AdminStatsSnapshot) => number | undefined;
}[] = [
    {
        title: 'Used their account in 7 days',
        help: 'Accounts where anything changed: progress, profile, games.',
        value: (s) => s.active7,
    },
    { title: 'Used their account in 30 days', value: (s) => s.active30 },
    { title: 'Free, used it in 30 days', value: (s) => s.freeActive30 },
    { title: 'Paid, used it in 30 days', value: (s) => s.payingActive30 },
    {
        title: 'Ever paid',
        help: 'Subscribed now or canceled since.',
        value: (s) => s.paid,
    },
];

const COMPARE_ROWS: {
    label: string;
    value: (g: AdminStatsMemberGroup) => number;
    of: (g: AdminStatsMemberGroup) => number;
}[] = [
    { label: 'Picked a cohort', value: (g) => g.onboarded, of: (g) => g.accounts },
    { label: 'Used it today', value: (g) => g.active1, of: (g) => g.accounts },
    { label: 'Used it in 7 days', value: (g) => g.active7, of: (g) => g.accounts },
    { label: 'Used it in 30 days', value: (g) => g.active30, of: (g) => g.accounts },
    {
        label: 'Started the Starter Plan, of those with a cohort',
        value: (g) => g.starterStarted,
        of: (g) => g.onboarded,
    },
    {
        label: 'Made a custom plan, of those with a cohort',
        value: (g) => g.customPlan,
        of: (g) => g.onboarded,
    },
];

/** The Members view: how many accounts there are, of what kind, and how that changed. */
export function MemberStats({ stats, range }: { stats: GetAdminStatsResponse; range: TrendRange }) {
    const { data, loading, failed } = useAdminUsage({ only: 'dashboard' });
    const dashboard = data?.dashboard;
    const { totals, members } = stats;

    const accounts = accountsByPeriod(stats, range.period, new Date(stats.generatedAt), {
        free: totals.accounts - totals.paying,
        paid: totals.paying,
    }).slice(-range.count);

    const free = dashboard && dailyWindow(dashboard.firstDay, dashboard.freeMembers.length, range);
    const freeAt = free?.rows.map((row) => dashboard?.freeMembers[row.to] ?? 0) ?? [];

    const activity = dashboard?.activity[range.period];
    const paid =
        dashboard &&
        activity &&
        trendWindow(
            activity.keys.map((key, i) => ({
                key,
                tiers: ADMIN_PAID_TIERS.map((tier) => activity.members[tier][i]),
            })),
            range,
            lastFullDay(dashboard.builtAt),
        ).rows;

    const snapshots = snapshotRows(stats.history, range);

    return (
        <>
            {loading && <LinearProgress />}
            {failed && (
                <Alert severity='warning'>
                    Could not load the free and paid members over time, so those charts are missing.
                </Alert>
            )}
            <Grid container spacing={2}>
                <TrendCard
                    large
                    title='Accounts'
                    value={number(totals.accounts)}
                    unit='now'
                    trend={trendOf(
                        totals.accounts,
                        accounts[0] && accounts[0].free + accounts[0].paid,
                    )}
                    than={THAN}
                    keys={accounts.map((row) => row.key)}
                    period={range.period}
                    kind='line'
                    series={[
                        {
                            label: 'Accounts',
                            color: SERIES_COLORS[0],
                            data: accounts.map((row) => row.free + row.paid),
                        },
                    ]}
                    testId='admin-members-accounts'
                />
                {paid && paid.length > 0 && (
                    <TrendCard
                        title='Paid members'
                        value={number(sum(paid[paid.length - 1].tiers))}
                        trend={trendOf(sum(paid[paid.length - 1].tiers), sum(paid[0].tiers))}
                        than={THAN}
                        keys={paid.map((row) => row.key)}
                        period={range.period}
                        series={ADMIN_PAID_TIERS.map((tier, i) => ({
                            label: TIER_LABELS[tier],
                            color: SERIES_COLORS[i],
                            data: paid.map((row) => row.tiers[i]),
                        }))}
                        testId='admin-members-paid'
                    />
                )}
                {free && freeAt.length > 0 && (
                    <TrendCard
                        title='Free members'
                        value={number(freeAt[freeAt.length - 1])}
                        trend={trendOf(freeAt[freeAt.length - 1], freeAt[0])}
                        than={THAN}
                        keys={free.rows.map((row) => row.key)}
                        period={free.period}
                        kind='line'
                        series={[{ ...FREE_SERIES, data: freeAt }]}
                        testId='admin-members-free'
                    />
                )}
                {SNAPSHOTS.map(({ title, help, value }) => {
                    const values = snapshots.rows.map((row) => value(row) ?? null);
                    const known = values.filter((v) => v !== null);
                    if (known.length === 0) return null;
                    return (
                        <TrendCard
                            key={title}
                            title={title}
                            help={help}
                            value={number(known[known.length - 1])}
                            trend={
                                known.length > 1
                                    ? trendOf(known[known.length - 1], known[0])
                                    : undefined
                            }
                            than='the first point shown'
                            keys={snapshots.rows.map((row) => row.key)}
                            period={snapshots.period}
                            kind='line'
                            series={[{ label: title, color: SERIES_COLORS[0], data: values }]}
                        />
                    );
                })}
                <RankCard
                    title='Accounts by kind'
                    maximum={totals.accounts}
                    rows={(
                        [
                            ['Free', totals.free],
                            ['Subscribed now', totals.paying],
                            ['Canceled', totals.churned],
                            ['Complimentary', totals.complimentary],
                            ['Never picked a cohort (any kind)', totals.notOnboarded],
                        ] as const
                    ).map(([label, value]) => ({
                        label,
                        value,
                        text: `${number(value)} (${formatPercent(shareOf(value, totals.accounts))})`,
                    }))}
                />
                {members && (
                    <CompareCard
                        title='Free next to paid members'
                        help='Paid means subscribed now.'
                        groups={[FREE_SERIES, PAID_SERIES]}
                        rows={COMPARE_ROWS.map(({ label, value, of }) => ({
                            label,
                            values: [members.free, members.paying].map((g) => ({
                                percent: shareOf(value(g), of(g)) ?? 0,
                                text: `${formatPercent(shareOf(value(g), of(g)))} (${number(value(g))})`,
                            })),
                        }))}
                    />
                )}
                <RankCard
                    title='Accounts by cohort'
                    first={10}
                    rows={stats.cohorts.map((c) => ({
                        label: c.cohort,
                        value: c.free + c.paid,
                        detail: `${number(c.paid)} ever paid · ${number(c.active30)} used it in 30 days`,
                    }))}
                />
            </Grid>
        </>
    );
}
