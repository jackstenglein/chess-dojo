import {
    AdminCustomPlanUsage,
    AdminStatsCustomPlanGroup,
    AdminStatsCustomPlans,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import { Alert, Grid, LinearProgress, Typography } from '@mui/material';
import { formatPercent, formatTaskName } from './statsFormat';
import { number } from './StatsLayout';
import { CompareCard, RankCard, TrendCard } from './TrendCard';
import {
    addGroups,
    dailyWindow,
    FREE_SERIES,
    PAID_SERIES,
    SERIES_COLORS,
    shareOf,
    sum,
    trendOf,
    TrendRange,
} from './trends';
import { useAdminUsage } from './useAdminUsage';

const SIZE_LABELS = ['No tasks', '1–3 tasks', '4–6', '7–10', '11–15', '16 or more'];

const COMPARE_ROWS: {
    label: string;
    value: (g: AdminStatsCustomPlanGroup) => number;
    of: (g: AdminStatsCustomPlanGroup) => number;
}[] = [
    { label: 'Training on their plan now', value: (g) => g.usingPlan, of: (g) => g.members },
    { label: 'Used their account in 30 days', value: (g) => g.active30, of: (g) => g.members },
    { label: 'Tasks from the Dojo program', value: (g) => g.dojoTasks, of: (g) => g.tasks },
    { label: 'Tasks they wrote themselves', value: (g) => g.customTasks, of: (g) => g.tasks },
];

/** The Custom plans view: how many members make their own training plan, and what is in it. */
export function CustomPlanStats({
    stats,
    range,
}: {
    stats?: AdminStatsCustomPlans;
    range: TrendRange;
}) {
    const { data, loading, failed } = useAdminUsage({ only: 'dashboard' });
    const usage = data?.dashboard?.customPlanUsage;

    return (
        <>
            <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                Plans that exist now; deleted ones are not counted. Members who subscribe keep their
                plans but train on the Dojo plan.
            </Typography>
            {loading && <LinearProgress />}
            {failed && (
                <Alert severity='warning'>
                    Could not load the custom plans over time, so those charts are missing.
                </Alert>
            )}
            <Grid container spacing={2}>
                {usage && usage.series.free['0-500'].members.length > 1 && (
                    <PlanCards usage={usage} range={range} />
                )}
                {stats && (
                    <>
                        <CompareCard
                            title='Free next to paid members'
                            help={`${number(stats.free.members)} free and ${number(stats.paying.members)} paid members have a plan.`}
                            groups={[FREE_SERIES, PAID_SERIES]}
                            rows={COMPARE_ROWS.map(({ label, value, of }) => ({
                                label,
                                values: [stats.free, stats.paying].map((g) => ({
                                    percent: shareOf(value(g), of(g)) ?? 0,
                                    text: `${formatPercent(shareOf(value(g), of(g)))} (${number(value(g))})`,
                                })),
                            }))}
                        />
                        <RankCard
                            title='Plans by size'
                            rows={stats.sizes.map((value, i) => ({ label: SIZE_LABELS[i], value }))}
                        />
                        <RankCard
                            title='What plans are made of'
                            help='Tasks by the Dojo category of their bucket.'
                            rows={stats.buckets.map((bucket) => ({
                                label: bucket.name,
                                value: bucket.tasks,
                                text: `${number(bucket.tasks)} tasks`,
                                detail: `${number(bucket.buckets)} buckets`,
                            }))}
                        />
                        <RankCard
                            title='Dojo tasks in the most plans'
                            rows={stats.topTasks.map((task) => ({
                                label: formatTaskName(task.name),
                                value: task.plans,
                                text: `${number(task.plans)} plans`,
                                detail: task.category,
                            }))}
                        />
                    </>
                )}
            </Grid>
            {!stats && <Alert severity='info'>The custom plan stats are not available yet.</Alert>}
        </>
    );
}

function PlanCards({ usage, range }: { usage: AdminCustomPlanUsage; range: TrendRange }) {
    const free = addGroups(usage.series.free);
    const paid = addGroups(usage.series.paid);
    const { rows, before, period } = dailyWindow(usage.firstDay, free.members.length, range);
    if (rows.length === 0) return null;

    const last = rows[rows.length - 1].to;
    const shared = { keys: rows.map((row) => row.key), period };
    /** A card for something that is counted per day. */
    const amount = (label: string, field: 'plans' | 'firstPlans') => {
        const values = free[field].map((n, i) => n + paid[field][i]);
        const total = (from: number, to: number) => sum(values.slice(from, to + 1));
        const current = total(rows[0].from, last);
        return {
            ...shared,
            title: label,
            value: number(current),
            trend: before
                ? trendOf(current, total(before[0].from, before[before.length - 1].to))
                : last >= 13
                  ? trendOf(total(last - 6, last), total(last - 13, last - 7))
                  : undefined,
            than: before ? 'the same time before' : 'the week before, in the last 7 days',
            series: [
                {
                    label,
                    color: SERIES_COLORS[0],
                    data: rows.map((row) => total(row.from, row.to)),
                },
            ],
        };
    };
    const withPlan = (i: number) => free.withPlan[i] + paid.withPlan[i];
    const planShare = (i: number) => shareOf(free.withPlan[i], free.members[i]);
    const start = rows[0].to;

    return (
        <>
            <TrendCard
                large
                {...amount('Custom plans made', 'plans')}
                testId='admin-custom-plans'
            />
            <TrendCard {...amount('Members making their first plan', 'firstPlans')} />
            <TrendCard
                {...shared}
                title='Members with a plan'
                value={number(withPlan(last))}
                trend={trendOf(withPlan(last), withPlan(start))}
                than='the start of this range'
                kind='line'
                series={[
                    {
                        label: 'Members with a plan',
                        color: SERIES_COLORS[0],
                        data: rows.map((row) => withPlan(row.to)),
                    },
                ]}
            />
            <TrendCard
                {...shared}
                title='Share of free members with a plan'
                value={formatPercent(planShare(last))}
                trend={trendOf(planShare(last), planShare(start), true)}
                than='the start of this range'
                kind='line'
                series={[{ ...FREE_SERIES, data: rows.map((row) => planShare(row.to)) }]}
                format={(value) => `${Math.round(value * 10) / 10}%`}
            />
        </>
    );
}
