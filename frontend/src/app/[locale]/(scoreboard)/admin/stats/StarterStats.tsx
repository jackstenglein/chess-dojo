import {
    AdminStarterProgress,
    AdminStatsStarterGroup,
    GetAdminStatsResponse,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import { Alert, Grid, LinearProgress, Typography } from '@mui/material';
import {
    formatHours,
    formatPercent,
    formatWeek,
    STARTER_PLAN_LAUNCH_DAY,
    starterRows,
    weekOf,
} from './statsFormat';
import { number } from './StatsLayout';
import { CompareCard, RankCard, TrendCard } from './TrendCard';
import {
    addGroups,
    dailyWindow,
    FREE_SERIES,
    lastFullDay,
    PAID_SERIES,
    shareOf,
    sum,
    TierKey,
    tiersOf,
    trendOf,
    TrendRange,
    trendWindow,
    Who,
} from './trends';
import { useAdminUsage } from './useAdminUsage';

const DISTRIBUTION_LABELS = ['0%', '1–24%', '25–49%', '50–74%', '75–99%', '100%'];
const SERIES = { free: FREE_SERIES, paid: PAID_SERIES };
const percent = (value: number) => `${Math.round(value * 10) / 10}%`;

const COMPARE_ROWS: { label: string; value: (g: AdminStatsStarterGroup) => number }[] = [
    { label: 'Completed every task', value: (g) => g.completed },
    { label: 'Left it with tasks undone', value: (g) => g.finished - g.completed },
    { label: 'Still on it', value: (g) => g.started - g.finished },
];

/** The Starter Plan view: how many members use it, how far they get and where they stop. */
export function StarterStats({
    stats,
    range,
    who,
}: {
    stats: GetAdminStatsResponse;
    range: TrendRange;
    who: Who;
}) {
    const { data, loading, failed } = useAdminUsage({ only: 'dashboard' });
    const { starter } = stats;
    const progress = data?.dashboard?.starterProgress;
    const tiers = tiersOf(who);

    const weeks = trendWindow(
        starterRows(
            stats.starterWeeks ?? [],
            0,
            new Date(stats.generatedAt),
            weekOf(new Date(`${STARTER_PLAN_LAUNCH_DAY}T00:00:00Z`)),
        ).map(({ week, free, paying }) => ({ key: week, free, paid: paying })),
        { period: 'week', count: 0 },
        lastFullDay(stats.generatedAt),
    ).rows;
    const active = (row?: Record<TierKey, number>) => row && sum(tiers.map((tier) => row[tier]));

    const group =
        starter && { everyone: starter.all, free: starter.free, paid: starter.paying }[who];

    return (
        <>
            <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                Since the Starter Plan went live on {formatWeek(STARTER_PLAN_LAUNCH_DAY, true)}. The
                Dojo Rush step is not counted.
            </Typography>
            {loading && <LinearProgress />}
            {failed && (
                <Alert severity='warning'>
                    Could not load the Starter Plan over time, so those charts are missing.
                </Alert>
            )}
            <Grid container spacing={2}>
                {progress && progress.series.free['0-500'].members.length > 1 && (
                    <ProgressCards progress={progress} range={range} who={who} />
                )}
                <TrendCard
                    title='Members doing Starter Plan tasks'
                    help='Marked at least one task done that week. Always by week.'
                    value={number(active(weeks[weeks.length - 1]) ?? 0)}
                    unit='last week'
                    trend={trendOf(
                        active(weeks[weeks.length - 1]) ?? null,
                        active(weeks[weeks.length - 2]),
                    )}
                    than='the week before'
                    keys={weeks.map((row) => row.key)}
                    period='week'
                    series={tiers.map((tier) => ({
                        ...SERIES[tier],
                        data: weeks.map((row) => row[tier]),
                    }))}
                    testId='admin-starter-weekly'
                />
                {starter && group && (
                    <>
                        <RankCard
                            title='How far members get'
                            help='Members by the share of their tasks done.'
                            rows={DISTRIBUTION_LABELS.map((label, i) => ({
                                label,
                                value: group.distribution[i],
                                text: `${number(group.distribution[i])} (${formatPercent(shareOf(group.distribution[i], group.started))})`,
                            }))}
                        />
                        <CompareCard
                            title='Where they are now'
                            help={`Of the ${number(starter.free.started)} free and ${number(starter.paying.started)} paid members who started. Hours logged on it: ${formatHours(starter.free.minutes)} free, ${formatHours(starter.paying.minutes)} paid.`}
                            groups={[FREE_SERIES, PAID_SERIES]}
                            rows={COMPARE_ROWS.map(({ label, value }) => ({
                                label,
                                values: [starter.free, starter.paying].map((g) => ({
                                    percent: shareOf(value(g), g.started) ?? 0,
                                    text: `${formatPercent(shareOf(value(g), g.started))} (${number(value(g))})`,
                                })),
                            }))}
                        />
                        <RankCard
                            title='Where they stop'
                            help={`The share of ${who === 'free' ? 'free ' : ''}members who did each step, in plan order.${who === 'paid' ? ' Every member, not only paid.' : ''}`}
                            first={20}
                            maximum={100}
                            rows={starter.steps.map((step) => {
                                const [done, members] =
                                    who === 'free'
                                        ? [step.freeDone, step.freeMembers]
                                        : [step.done, step.members];
                                return {
                                    label: step.name,
                                    value: shareOf(done, members) ?? 0,
                                    text: `${formatPercent(shareOf(done, members))} (${number(done)} of ${number(members)})`,
                                };
                            })}
                            testId='admin-starter-steps'
                        />
                    </>
                )}
            </Grid>
            {!starter && (
                <Alert severity='info'>The Starter Plan stats are not available yet.</Alert>
            )}
        </>
    );
}

function ProgressCards({
    progress,
    range,
    who,
}: {
    progress: AdminStarterProgress;
    range: TrendRange;
    who: Who;
}) {
    const tiers = tiersOf(who);
    const daily = { free: addGroups(progress.series.free), paid: addGroups(progress.series.paid) };
    const length = daily.free.members.length;
    const { rows, before, period } = dailyWindow(progress.firstDay, length, range);
    if (rows.length === 0) return null;

    const last = rows[rows.length - 1].to;
    const tasksIn = (from: number, to: number) =>
        sum(tiers.map((tier) => sum(daily[tier].tasks.slice(Math.max(0, from), to + 1))));
    const tasks = tasksIn(rows[0].from, last);
    const at = (field: 'members' | 'started' | 'percentSum', i: number) =>
        i < 0 ? 0 : sum(tiers.map((tier) => daily[tier][field][i]));
    const startedShare = (i: number) => shareOf(at('started', i), at('members', i));
    const completion = (i: number) =>
        at('started', i) > 0 ? at('percentSum', i) / at('started', i) : null;
    const shared = { keys: rows.map((row) => row.key), period };
    // Too young for a range before this one, so the last week is compared instead.
    const week = last >= 13;
    const tasksTrend = before
        ? {
              trend: trendOf(tasks, tasksIn(before[0].from, before[before.length - 1].to)),
              than: 'the same time before',
          }
        : {
              trend: week
                  ? trendOf(tasksIn(last - 6, last), tasksIn(last - 13, last - 7))
                  : undefined,
              than: 'the week before, in the last 7 days',
          };
    const weekAgo = <T,>(value: (i: number) => T) => (last >= 7 ? value(last - 7) : undefined);
    const lines = (value: (tier: TierKey, i: number) => number | null) =>
        tiers.map((tier) => ({ ...SERIES[tier], data: rows.map((row) => value(tier, row.to)) }));

    return (
        <>
            <TrendCard
                {...shared}
                {...tasksTrend}
                large
                title='Starter Plan tasks completed'
                value={number(tasks)}
                series={tiers.map((tier) => ({
                    ...SERIES[tier],
                    data: rows.map((row) => sum(daily[tier].tasks.slice(row.from, row.to + 1))),
                }))}
                testId='admin-starter-tasks'
            />
            <TrendCard
                {...shared}
                title='Members who started it'
                help='In total, of those who joined since it launched.'
                value={number(at('started', last))}
                trend={trendOf(
                    at('started', last) - at('started', last - 7),
                    last >= 14 ? at('started', last - 7) - at('started', last - 14) : undefined,
                )}
                than='the week before, in new starts'
                kind='line'
                series={lines((tier, i) => daily[tier].started[i])}
                testId='admin-starter-started'
            />
            <TrendCard
                {...shared}
                title='Share of new members who start it'
                value={formatPercent(startedShare(last))}
                trend={trendOf(startedShare(last), weekAgo(startedShare), true)}
                than='a week earlier'
                kind='line'
                series={lines((tier, i) => shareOf(daily[tier].started[i], daily[tier].members[i]))}
                format={percent}
            />
            <TrendCard
                {...shared}
                title='Average share of it done'
                help='Over the members who started it.'
                value={formatPercent(completion(last))}
                trend={trendOf(completion(last), weekAgo(completion), true)}
                than='a week earlier'
                kind='line'
                series={lines((tier, i) =>
                    daily[tier].started[i] > 0
                        ? daily[tier].percentSum[i] / daily[tier].started[i]
                        : null,
                )}
                format={percent}
            />
        </>
    );
}
