import {
    ADMIN_RETENTION_WINDOWS,
    AdminEngagement,
    AdminEngagementRow,
    AdminUsageMetrics,
    GetAdminStatsResponse,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import { Alert, Grid, LinearProgress, Stack, Typography } from '@mui/material';
import { ReactNode, useState } from 'react';
import { dayBucketLabels, engagementRows, formatPercent, PERIOD_UNITS } from './statsFormat';
import { number, Section } from './StatsLayout';
import { RankCard, TrendCard } from './TrendCard';
import { TrendControls, WhoToggle } from './TrendControls';
import {
    accountsByPeriod,
    ActivityRow,
    activityRows,
    FREE_SERIES,
    lastFullDay,
    PAID_SERIES,
    rangeName,
    SERIES_COLORS,
    shareOf,
    shareOfAccounts,
    sum,
    TierKey,
    tiersOf,
    TREND_RANGES,
    trendOf,
    TrendRange,
    TrendWindow,
    trendWindow,
    Who,
} from './trends';
import { useAdminUsage } from './useAdminUsage';
import { useSetting } from './useSetting';

const SERIES = { free: FREE_SERIES, paid: PAID_SERIES };
const oneDecimal = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: 1 });
const whole = (value: number) => number(Math.round(value));

/** The range and kind of member picked, which the views share. */
export function useTrendSettings() {
    const [rangeIndex, setRangeIndex] = useSetting(
        'trends.rangeIndex',
        1,
        TREND_RANGES.map((_, i) => i),
    );
    const [who, setWho] = useSetting<Who>('trends.who', 'everyone', ['everyone', 'free', 'paid']);
    return { rangeIndex, setRangeIndex, who, setWho, range: TREND_RANGES[rangeIndex] };
}

/**
 * The Activity tab: whether members train more or less than before. Every
 * number has a chart and a comparison with the same stretch of time before it.
 */
export function ActivityStats({ stats }: { stats: GetAdminStatsResponse }) {
    const { rangeIndex, setRangeIndex, who, setWho, range } = useTrendSettings();
    const all = useAdminUsage({ period: range.period, window: 'all' });
    const paying = useAdminUsage({ period: range.period, window: 'all', tier: 'paying' });
    const engagement = useAdminUsage({ only: 'engagement' });

    const loading = all.loading || paying.loading;
    const failed = all.failed || paying.failed;
    const builtAt = all.data?.builtAt;

    return (
        <Stack spacing={2}>
            <TrendControls
                rangeIndex={rangeIndex}
                onRange={setRangeIndex}
                who={who}
                onWho={setWho}
            />
            {loading && <LinearProgress />}
            {failed && <Alert severity='error'>Could not load the training activity.</Alert>}
            {!loading && !failed && !builtAt && (
                <Alert severity='info'>The training activity is built every night.</Alert>
            )}
            {builtAt && all.data && paying.data && (
                <>
                    <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                        Training logged on the site {rangeName(range)}, by{' '}
                        {PERIOD_UNITS[range.period]}. The {PERIOD_UNITS[range.period]} that is still
                        running is left out. Paid means subscribed now.
                    </Typography>
                    <ActivityCards
                        rows={activityRows(all.data.periods, paying.data.periods)}
                        stats={stats}
                        range={range}
                        who={who}
                        endDay={lastFullDay(builtAt)}
                    />
                </>
            )}
            {engagement.failed && (
                <Alert severity='warning'>
                    Could not load how often members come back, so those charts are missing.
                </Alert>
            )}
            {engagement.loading && !loading && <LinearProgress />}
            {engagement.data?.engagement && (
                <ReturnCards engagement={engagement.data.engagement} range={range} who={who} />
            )}
        </Stack>
    );
}

/**
 * Shows cards that can each be switched between everyone, free and paid members. The switch at
 * the top of the page sets all of them.
 */
function OwnWhoCards<K extends string>({
    who,
    cardsFor,
}: {
    who: Who;
    /** Returns the cards by name, for one kind of member and with the switch of the card. */
    cardsFor: (who: Who, action: ReactNode) => Record<K, ReactNode>;
}) {
    const names = Object.keys(cardsFor(who, null)) as K[];
    return names.map((name) => (
        <OwnWho key={name} who={who}>
            {(own, action) => cardsFor(own, action)[name]}
        </OwnWho>
    ));
}

function OwnWho({
    who,
    children,
}: {
    who: Who;
    children: (own: Who, action: ReactNode) => ReactNode;
}) {
    const [picked, setPicked] = useState({ page: who, own: who });
    const own = picked.page === who ? picked.own : who;
    return children(
        own,
        <WhoToggle who={own} onWho={(value) => setPicked({ page: who, own: value })} compact />,
    );
}

function ActivityCards({
    rows,
    stats,
    range,
    who,
    endDay,
}: {
    rows: ActivityRow[];
    stats: GetAdminStatsResponse;
    range: TrendRange;
    who: Who;
    endDay: string;
}) {
    const window = trendWindow(rows, range, endDay);
    const unit = PERIOD_UNITS[range.period];
    const shared = {
        keys: window.rows.map((row) => row.key),
        period: range.period,
        than: `the ${range.count} ${unit}s before`,
    };

    /** Every card, for one kind of member. */
    const cardsFor = (shown: Who, action: ReactNode) => {
        const tiers = tiersOf(shown);
        const total = (list: ActivityRow[], metric: keyof AdminUsageMetrics) =>
            sum(list.map((row) => sum(tiers.map((tier) => row[tier][metric]))));
        const series = (value: (row: ActivityRow, tier: TierKey) => number | null) =>
            tiers.map((tier) => ({
                ...SERIES[tier],
                data: window.rows.map((row) => value(row, tier)),
            }));
        /** Compares a number worked out over the range with the same over the rows before it. */
        const trend = (value: (list: ActivityRow[]) => number | null, points = false) =>
            trendOf(value(window.rows), window.before && value(window.before), points);
        /** A card for an amount that adds up over the range. */
        const amount = (
            metric: keyof AdminUsageMetrics,
            /** What to divide by, e.g. 60 for hours out of minutes. */
            by = 1,
        ) => ({
            ...shared,
            value: whole(total(window.rows, metric) / by),
            unit: rangeName(range),
            trend: trend((list) => total(list, metric)),
            series: series((row, tier) => row[tier][metric] / by),
            format: by === 1 ? whole : oneDecimal,
        });

        const accounts = new Map(
            accountsByPeriod(stats, range.period, new Date(stats.generatedAt), {
                free: stats.totals.accounts - stats.totals.paying,
                paid: stats.totals.paying,
            }).map((row) => [row.key, row]),
        );
        const activeShare = (list: ActivityRow[]) =>
            shareOfAccounts(
                total(list, 'members'),
                sum(
                    list.map((row) => sum(tiers.map((tier) => accounts.get(row.key)?.[tier] ?? 0))),
                ),
            );
        const perMember = (list: ActivityRow[]) => {
            const members = total(list, 'members');
            return members > 0 ? total(list, 'minutes') / 60 / members : null;
        };
        const members = (list: ActivityRow[]) => total(list, 'members') / Math.max(1, list.length);
        const each = perMember(window.rows);

        return {
            members: (
                <TrendCard
                    action={action}
                    {...shared}
                    large
                    title='Active members'
                    help='Members who logged training at least once.'
                    value={whole(members(window.rows))}
                    unit={`a ${unit} on average`}
                    trend={trend(members)}
                    series={series((row, tier) => row[tier].members)}
                    testId='admin-activity-members'
                />
            ),
            share: (
                <TrendCard
                    action={action}
                    {...shared}
                    title='Share of members who are active'
                    help='Active members out of all the accounts there were.'
                    value={formatPercent(activeShare(window.rows))}
                    unit={`a ${unit}`}
                    trend={trend(activeShare, true)}
                    kind='line'
                    series={series((row, tier) =>
                        shareOfAccounts(row[tier].members, accounts.get(row.key)?.[tier] ?? 0),
                    )}
                    format={(value) => `${oneDecimal(value)}%`}
                    testId='admin-activity-share'
                />
            ),
            hours: (
                <TrendCard
                    action={action}
                    {...amount('minutes', 60)}
                    title='Hours trained'
                    testId='admin-activity-hours'
                />
            ),
            'hours-each': (
                <TrendCard
                    action={action}
                    {...shared}
                    title='Hours per active member'
                    value={each === null ? '–' : oneDecimal(each)}
                    unit={`a ${unit}`}
                    trend={trend(perMember)}
                    kind='line'
                    series={series((row, tier) =>
                        row[tier].members > 0 ? row[tier].minutes / 60 / row[tier].members : null,
                    )}
                    format={oneDecimal}
                    testId='admin-activity-hours-each'
                />
            ),
            completed: (
                <TrendCard
                    action={action}
                    {...amount('completed')}
                    title='Tasks completed'
                    help='Times a task was taken to its full count.'
                    testId='admin-activity-completed'
                />
            ),
            updates: (
                <TrendCard
                    action={action}
                    {...amount('updates')}
                    title='Progress updates'
                    help='Times a member logged progress on a task.'
                    testId='admin-activity-updates'
                />
            ),
            points: (
                <TrendCard
                    action={action}
                    {...amount('points')}
                    title='Dojo points earned'
                    testId='admin-activity-points'
                />
            ),
        };
    };

    return (
        <Grid container spacing={2}>
            <OwnWhoCards who={who} cardsFor={cardsFor} />
        </Grid>
    );
}

function ReturnCards({
    engagement,
    range,
    who,
}: {
    engagement: AdminEngagement;
    range: TrendRange;
    who: Who;
}) {
    // Whether someone comes back says little from one day to the next.
    const coarse: TrendRange =
        range.period === 'day' ? { ...range, period: 'week', count: 4 } : range;
    const { period } = coarse;
    const unit = PERIOD_UNITS[period];
    const window: TrendWindow<AdminEngagementRow> = trendWindow(
        engagementRows(engagement, period, 0),
        coarse,
        engagement.endDay,
    );
    type Count = 'active' | 'activeDays' | 'fresh' | 'returning' | 'back' | 'lapsed';
    /** Every card, for one kind of member. */
    const cardsFor = (shown: Who, action: ReactNode) => {
        const tiers = tiersOf(shown);
        const total = (list: AdminEngagementRow[], count: Count) =>
            sum(list.map((row) => sum(tiers.map((tier) => row[tier][count]))));
        const trend = (value: (list: AdminEngagementRow[]) => number | null, points = false) =>
            trendOf(value(window.rows), window.before && value(window.before), points);
        const series = (value: (row: AdminEngagementRow, tier: TierKey) => number | null) =>
            tiers.map((tier) => ({
                ...SERIES[tier],
                data: window.rows.map((row) => value(row, tier)),
            }));
        const shared = {
            keys: window.rows.map((row) => row.key),
            period,
            than: `the ${coarse.count} ${unit}s before`,
        };
        const amount = (count: Count) => ({
            ...shared,
            value: number(total(window.rows, count)),
            unit: rangeName(coarse),
            trend: trend((list) => total(list, count)),
            series: series((row, tier) => row[tier][count]),
        });

        const daysEach = (list: AdminEngagementRow[]) => {
            const active = total(list, 'active');
            return active > 0 ? total(list, 'activeDays') / active : null;
        };
        const cameBack = (list: AdminEngagementRow[]) => {
            const returning = total(list, 'returning');
            return shareOf(returning, returning + total(list, 'lapsed'));
        };
        const days = daysEach(window.rows);

        const active = total(window.rows, 'active');
        const buckets = dayBucketLabels(period).map((label, i) => {
            const members = sum(
                window.rows.map((row) => sum(tiers.map((tier) => row[tier].days[i] ?? 0))),
            );
            const share = shareOf(members, active);
            return { label, value: share ?? 0, text: formatPercent(share) };
        });

        // The newest months have nothing to show until everyone in them had a full week.
        const months = engagement.retention
            .filter((row) => row.free.active[0] !== null)
            .slice(range.period === 'month' ? -range.count : -6);
        /** The share of a month's sign-ups who trained in a stretch after signing up. */
        const kept = (list: typeof months, w: number) => {
            const known = list.filter((row) => tiers.every((tier) => row[tier].active[w] !== null));
            return shareOf(
                sum(known.map((row) => sum(tiers.map((tier) => row[tier].active[w] ?? 0)))),
                sum(known.map((row) => sum(tiers.map((tier) => row[tier].members)))),
            );
        };

        return {
            'came-back': (
                <TrendCard
                    action={action}
                    {...shared}
                    title={`Came back the next ${unit}`}
                    help={`Of the members active in one ${unit}, how many were active in the next.`}
                    value={formatPercent(cameBack(window.rows))}
                    trend={trend(cameBack, true)}
                    kind='line'
                    series={series((row, tier) =>
                        shareOf(row[tier].returning, row[tier].returning + row[tier].lapsed),
                    )}
                    format={(value) => `${oneDecimal(value)}%`}
                    testId='admin-activity-came-back'
                />
            ),
            days: (
                <TrendCard
                    action={action}
                    {...shared}
                    title='Training days per active member'
                    value={days === null ? '–' : oneDecimal(days)}
                    unit={`days a ${unit}`}
                    trend={trend(daysEach)}
                    kind='line'
                    series={series((row, tier) =>
                        row[tier].active > 0 ? row[tier].activeDays / row[tier].active : null,
                    )}
                    format={oneDecimal}
                    testId='admin-activity-days'
                />
            ),
            fresh: (
                <TrendCard
                    action={action}
                    {...amount('fresh')}
                    title='Trained for the first time'
                    testId='admin-activity-fresh'
                />
            ),
            back: (
                <TrendCard
                    action={action}
                    {...amount('back')}
                    title='Returned after a break'
                    help={`Trained before, but not in the ${unit} before.`}
                    testId='admin-activity-back'
                />
            ),
            lapsed: (
                <TrendCard
                    action={action}
                    {...amount('lapsed')}
                    title='Stopped training'
                    help={`Active in one ${unit} and not in the next.`}
                    lowerIsBetter
                    testId='admin-activity-lapsed'
                />
            ),
            buckets: (
                <RankCard
                    action={action}
                    title={`How many days they train in a ${unit}`}
                    help={`Share of active members, ${rangeName(coarse)}.`}
                    rows={buckets}
                    maximum={100}
                    testId='admin-activity-buckets'
                />
            ),
            retention: (
                <TrendCard
                    action={action}
                    large
                    title='Still training after signing up'
                    help='By sign-up month: the share who trained in their first week, and in later months. Newer months stop where that time has not passed yet.'
                    value={formatPercent(kept(months, 0))}
                    unit='trained in their first week'
                    keys={months.map((row) => row.month)}
                    period='month'
                    kind='line'
                    series={ADMIN_RETENTION_WINDOWS.map(({ label }, w) => ({
                        label,
                        color: SERIES_COLORS[w],
                        data: months.map((row) => kept([row], w)),
                    })).filter((line) => line.data.some((value) => value !== null))}
                    format={(value) => `${oneDecimal(value)}%`}
                    testId='admin-activity-retention'
                />
            ),
        };
    };

    return (
        <Section
            title='Do members come back?'
            subtitle={range.period === 'day' ? 'By week, whichever range is picked.' : undefined}
        >
            <Grid container spacing={2}>
                <OwnWhoCards who={who} cardsFor={cardsFor} />
            </Grid>
        </Section>
    );
}
