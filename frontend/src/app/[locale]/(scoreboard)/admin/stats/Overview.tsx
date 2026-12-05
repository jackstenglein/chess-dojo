import { getAdminUsage } from '@/api/userApi';
import {
    ADMIN_PAID_TIERS,
    ADMIN_STARTER_GROUPS,
    AdminCustomPlanUsage,
    AdminDashboard,
    AdminPaidTier,
    AdminPlanAdoption,
    AdminStarterGroup,
    AdminStarterProgress,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import {
    Alert,
    Box,
    Card,
    CardContent,
    Chip,
    LinearProgress,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Theme,
    ToggleButton,
    ToggleButtonGroup,
    Typography,
    useMediaQuery,
    useScrollTrigger,
} from '@mui/material';
import { LineChart } from '@mui/x-charts';
import { ReactNode, useEffect, useMemo, useState } from 'react';
import {
    formatPercent,
    formatPeriod,
    formatPeriodLong,
    Period,
    PERIOD_UNITS,
    periodOf,
} from './statsFormat';
import { number } from './StatsLayout';

const DAY_MS = 24 * 60 * 60 * 1000;

/** A date range: how many days back from today it reaches. 0 is all time. */
interface Range {
    label: string;
    name: string;
    days: number;
    /** The grouping picked when the current one does not suit the range. */
    grouping: Period;
}

export const RANGES: Range[] = [
    { label: '1D', name: 'the last day', days: 1, grouping: 'day' },
    { label: '1W', name: 'the last 7 days', days: 7, grouping: 'day' },
    { label: '1M', name: 'the last 30 days', days: 30, grouping: 'day' },
    { label: '3M', name: 'the last 3 months', days: 91, grouping: 'week' },
    { label: '6M', name: 'the last 6 months', days: 182, grouping: 'week' },
    { label: '1Y', name: 'the last year', days: 365, grouping: 'month' },
    { label: '2Y', name: 'the last 2 years', days: 730, grouping: 'month' },
    { label: '3Y', name: 'the last 3 years', days: 1095, grouping: 'month' },
    { label: 'All', name: 'all time', days: 0, grouping: 'month' },
];

const GROUPINGS: { value: Period; label: string; minDays: number; maxDays: number }[] = [
    { value: 'day', label: 'Day', minDays: 1, maxDays: 366 },
    { value: 'week', label: 'Week', minDays: 14, maxDays: 1100 },
    { value: 'month', label: 'Month', minDays: 60, maxDays: Infinity },
    { value: 'year', label: 'Year', minDays: 700, maxDays: Infinity },
];

/** The membership tiers and plans, each with the one colour it has on every chart. */
export const TIER_INFO: Record<AdminPaidTier, { label: string; color: string }> = {
    BASIC: { label: 'Core', color: '#5b7cfa' },
    LECTURE: { label: 'Workshop', color: '#4fc3a1' },
    GAME_REVIEW: { label: 'Sensei Review', color: '#f5c451' },
};
const FREE_COLOR = '#b8bcc4';
const STARTER_COLOR = '#f08a5d';
const CUSTOM_COLOR = '#b08bf0';
const CONVERTED_COLOR = '#ec6fa8';

export const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
export const share = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : 0);
const oneDecimal = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: 1 });

/** The periods of a date range: each one's key and the daily values it covers. */
export interface Buckets {
    keys: string[];
    /** For each period, the first and last index into the daily arrays, both included. */
    spans: [number, number][];
    /** The first index of the range, and of the range of the same length before it. */
    from: number;
    previousFrom: number;
}

/** Splits the last `days` days of the daily arrays into periods. */
export function bucketDays(
    firstDay: string,
    length: number,
    days: number,
    grouping: Period,
): Buckets {
    const first = Date.parse(`${firstDay}T00:00:00Z`);
    const from = days > 0 ? Math.max(0, length - days) : 0;
    const keys: string[] = [];
    const spans: [number, number][] = [];
    for (let i = from; i < length; i++) {
        const key = periodOf(new Date(first + i * DAY_MS), grouping);
        if (keys[keys.length - 1] === key) {
            spans[spans.length - 1][1] = i;
        } else {
            keys.push(key);
            spans.push([i, i]);
        }
    }
    return { keys, spans, from, previousFrom: days > 0 ? from - days : -1 };
}

/** Adds up a daily count over each period. */
export const perPeriod = (values: number[], buckets: Buckets) =>
    buckets.spans.map(([a, b]) => sum(values.slice(a, b + 1)));
/** One line of a chart. */
export interface Line {
    key: string;
    label: string;
    color: string;
    /** One value per period; null leaves a gap. */
    data: (number | null)[];
    /** The number shown on the line's legend button. */
    headline: string;
}

/** A total against the same stretch of time before it. */
export function Change({
    current,
    previous,
    label,
}: {
    current: number;
    previous?: number;
    /** What is compared, when a card shows more than one change. */
    label?: string;
}) {
    if (previous === undefined) return null;
    const change = current - previous;
    const relative = previous > 0 ? ` (${oneDecimal(Math.abs((change / previous) * 100))}%)` : '';
    return (
        <Typography
            variant='body2'
            sx={{
                fontWeight: 'bold',
                color: change > 0 ? 'success.main' : change < 0 ? 'error.main' : 'text.secondary',
            }}
        >
            {label ? `${label}: ` : ''}
            {change === 0
                ? `${label ? 'same' : 'Same'} as the period before`
                : `${change > 0 ? '+' : '−'}${number(Math.abs(change))}${relative} vs the period before (${number(previous)})`}
        </Typography>
    );
}

/** A card with a title, a line chart and a legend of buttons that show or hide each line. */
export function LineCard({
    title,
    subtitle,
    lines,
    keys,
    grouping,
    format,
    whole,
    negative,
    headline,
    action,
    testId,
}: {
    title: string;
    subtitle: string;
    lines: Line[];
    keys: string[];
    grouping: Period;
    format: (value: number) => string;
    /** Whether the values are whole numbers, so the axis only marks those. */
    whole?: boolean;
    /** Whether the values can fall below zero. */
    negative?: boolean;
    headline?: ReactNode;
    action?: ReactNode;
    testId: string;
}) {
    const [hidden, setHidden] = useState<string[]>([]);
    const shown = lines.filter((line) => !hidden.includes(line.key));
    const toggle = (key: string) =>
        setHidden((h) => {
            if (h.includes(key)) return h.filter((k) => k !== key);
            return h.length + 1 < lines.length ? [...h, key] : h;
        });
    const step = Math.max(1, Math.ceil(keys.length / 12));

    return (
        <Card variant='outlined' data-testid={testId}>
            <CardContent>
                <Stack direction='row' sx={{ alignItems: 'start', flexWrap: 'wrap', gap: 2 }}>
                    <Box sx={{ mr: 'auto' }}>
                        <Typography variant='h6' sx={{ fontWeight: 'bold' }}>
                            {title}
                        </Typography>
                        <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                            {subtitle}
                        </Typography>
                    </Box>
                    {action}
                </Stack>
                <Stack
                    direction='row'
                    sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1.5, mt: 2 }}
                >
                    {headline}
                    {lines.map((line) => {
                        const on = !hidden.includes(line.key);
                        return (
                            <Chip
                                key={line.key}
                                clickable={lines.length > 1}
                                onClick={lines.length > 1 ? () => toggle(line.key) : undefined}
                                variant={on ? 'filled' : 'outlined'}
                                aria-pressed={on}
                                icon={
                                    <Box
                                        sx={{
                                            width: 10,
                                            height: 10,
                                            borderRadius: '50%',
                                            bgcolor: on ? line.color : 'transparent',
                                            border: `2px solid ${line.color}`,
                                            ml: '8px !important',
                                        }}
                                    />
                                }
                                label={
                                    <>
                                        {line.label} <b>{line.headline}</b>
                                    </>
                                }
                                sx={{ opacity: on ? 1 : 0.6, fontSize: '0.875rem' }}
                                data-testid={`${testId}-${line.key}`}
                            />
                        );
                    })}
                </Stack>
                <LineChart
                    height={300}
                    xAxis={[
                        {
                            data: keys,
                            scaleType: 'point',
                            tickInterval: (_: unknown, index: number) => index % step === 0,
                            valueFormatter: (key: string, context) =>
                                context.location === 'tick'
                                    ? formatPeriod(key, grouping)
                                    : formatPeriodLong(key, grouping),
                        },
                    ]}
                    yAxis={[
                        {
                            min: negative ? undefined : 0,
                            tickMinStep: whole ? 1 : undefined,
                            valueFormatter: (value: number) => format(value),
                        },
                    ]}
                    series={shown.map((line) => ({
                        label: line.label,
                        color: line.color,
                        data: line.data,
                        curve: 'linear' as const,
                        showMark: keys.length <= 62,
                        valueFormatter: (value: number | null) => format(value ?? 0),
                    }))}
                    hideLegend
                />
            </CardContent>
        </Card>
    );
}

/** The date range and grouping buttons, which stay in view while the page scrolls. */
export function RangeControls({
    rangeIndex,
    grouping,
    length,
    builtAt,
    onChange,
}: {
    rangeIndex: number;
    grouping: Period;
    /** How many days of data there are. */
    length: number;
    builtAt: string;
    onChange: (rangeIndex: number, grouping: Period) => void;
}) {
    // The same rule the site header uses to hide itself.
    const isMedium = useMediaQuery((theme: Theme) => theme.breakpoints.up('md'));
    const scrolledDown = useScrollTrigger({ threshold: 20 });
    const headerShown = !scrolledDown || isMedium;

    const daysOf = (index: number) =>
        RANGES[index].days > 0 ? Math.min(RANGES[index].days, length) : length;
    const rangeDays = daysOf(rangeIndex);
    const allowed = (g: (typeof GROUPINGS)[number], days: number) =>
        days >= g.minDays && days <= g.maxDays;
    const pickRange = (index: number) => {
        const current = GROUPINGS.find((g) => g.value === grouping);
        const keep = current && allowed(current, daysOf(index));
        onChange(index, keep ? grouping : RANGES[index].grouping);
    };

    return (
        <Stack
            direction='row'
            sx={{
                alignItems: 'center',
                flexWrap: 'wrap',
                columnGap: 2,
                rowGap: 1,
                position: 'sticky',
                // Below the site header, which is fixed over the page and, on
                // narrow screens, slides away while scrolling down.
                top: headerShown ? 'var(--navbar-height)' : 0,
                transition: 'top 225ms',
                zIndex: 2,
                py: 1,
                bgcolor: 'background.default',
            }}
            data-testid='admin-overview-controls'
        >
            <ToggleButtonGroup
                size='small'
                exclusive
                value={rangeIndex}
                onChange={(_, value: number | null) => value !== null && pickRange(value)}
                data-testid='admin-overview-range'
            >
                {RANGES.map((r, i) => (
                    <ToggleButton key={r.label} value={i}>
                        {r.label}
                    </ToggleButton>
                ))}
            </ToggleButtonGroup>
            <Stack direction='row' sx={{ alignItems: 'center', gap: 1 }}>
                <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                    Group by
                </Typography>
                <ToggleButtonGroup
                    size='small'
                    exclusive
                    value={grouping}
                    onChange={(_, value: Period | null) => value && onChange(rangeIndex, value)}
                    data-testid='admin-overview-grouping'
                >
                    {GROUPINGS.map((g) => (
                        <ToggleButton
                            key={g.value}
                            value={g.value}
                            disabled={!allowed(g, rangeDays)}
                        >
                            {g.label}
                        </ToggleButton>
                    ))}
                </ToggleButtonGroup>
            </Stack>
            <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                Built {formatPeriodLong(builtAt.slice(0, 10), 'day')}; rebuilt every night. Days are
                in UTC.
            </Typography>
        </Stack>
    );
}

/**
 * The Overview tab: free sign-ups, paid sign-ups by tier, how active paid
 * members are, how many free members take up a plan, and a summary of the
 * free tier. One date range and one grouping apply to everything.
 */
export function Overview() {
    const [rangeIndex, setRangeIndex] = useState(5);
    const [grouping, setGrouping] = useState<Period>(RANGES[5].grouping);
    const [activityMetric, setActivityMetric] = useState<'percent' | 'count'>('percent');
    const [dashboard, setDashboard] = useState<AdminDashboard>();
    const [failed, setFailed] = useState(false);
    const range = RANGES[rangeIndex];

    useEffect(() => {
        let current = true;
        getAdminUsage({ period: 'day', tier: 'all', cohort: '', window: '', only: 'dashboard' })
            .then((resp) => {
                if (!current) return;
                setDashboard(resp.data.dashboard);
                setFailed(!resp.data.dashboard);
            })
            .catch(() => current && setFailed(true));
        return () => {
            current = false;
        };
    }, []);

    const length = dashboard?.freeSignups.length ?? 0;

    const buckets = useMemo(
        () =>
            dashboard
                ? bucketDays(dashboard.firstDay, dashboard.freeSignups.length, range.days, grouping)
                : undefined,
        [dashboard, range, grouping],
    );

    if (failed) {
        return (
            <Alert severity='warning'>
                The overview numbers could not be loaded. They are built every night.
            </Alert>
        );
    }
    if (!dashboard || !buckets) return <LinearProgress />;

    const { keys, from, previousFrom } = buckets;
    /** A daily count added up over the range, and over the same stretch before it. */
    const totals = (values: number[]) => ({
        current: sum(values.slice(from)),
        previous: previousFrom >= 0 ? sum(values.slice(previousFrom, from)) : undefined,
    });
    const unit = PERIOD_UNITS[grouping];
    const last = length - 1;

    const free = totals(dashboard.freeSignups);
    const paid = totals(
        ADMIN_PAID_TIERS.map((tier) => dashboard.paidSignups[tier]).reduce(
            (all, tier) => all.map((value, i) => value + tier[i]),
            new Array<number>(length).fill(0),
        ),
    );

    // Paid member activity is counted per period, so it is read by period key.
    const activity = dashboard.activity[grouping];
    const activityIndex = new Map(activity.keys.map((key, i) => [key, i]));
    const activityValue = (tier: AdminPaidTier, key: string) => {
        const i = activityIndex.get(key);
        if (i === undefined) return 0;
        const active = activity.active[tier][i];
        return activityMetric === 'count' ? active : share(active, activity.members[tier][i]);
    };
    const formatActivity =
        activityMetric === 'count' ? number : (value: number) => formatPercent(value);
    const lastKey = keys[keys.length - 1];

    const cohort = {
        signups: sum(dashboard.freeSignups.slice(from)),
        converted: sum(dashboard.freeConverted.slice(from)),
        starters: sum(dashboard.freeStarters.slice(from)),
        starterPercent: sum(dashboard.freeStarterPercent.slice(from)),
    };

    return (
        <Stack spacing={3}>
            <RangeControls
                rangeIndex={rangeIndex}
                grouping={grouping}
                length={length}
                builtAt={dashboard.builtAt}
                onChange={(index, g) => {
                    setRangeIndex(index);
                    setGrouping(g);
                }}
            />

            <LineCard
                title='Free sign-ups'
                subtitle={`New accounts per ${unit}, leaving out members who subscribed the day they joined, and how many of each ${unit}'s sign-ups have since started a paid subscription.`}
                keys={keys}
                grouping={grouping}
                format={number}
                whole
                lines={[
                    {
                        key: 'free',
                        label: `Free sign-ups in ${range.name}`,
                        color: FREE_COLOR,
                        data: perPeriod(dashboard.freeSignups, buckets),
                        headline: number(free.current),
                    },
                    {
                        key: 'converted',
                        label: 'Converted to paid',
                        color: CONVERTED_COLOR,
                        data: perPeriod(dashboard.freeConverted, buckets),
                        headline: `${number(cohort.converted)} (${formatPercent(share(cohort.converted, cohort.signups))})`,
                    },
                ]}
                headline={
                    <Stack>
                        <Change label='Sign-ups' {...free} />
                        <Change label='Converted' {...totals(dashboard.freeConverted)} />
                    </Stack>
                }
                testId='admin-overview-free-signups'
            />

            <LineCard
                title='Paid sign-ups'
                subtitle={`Paid subscriptions started per ${unit}, by tier. ${number(paid.current)} in ${range.name}.`}
                keys={keys}
                grouping={grouping}
                format={number}
                whole
                lines={ADMIN_PAID_TIERS.map((tier) => ({
                    key: tier,
                    ...TIER_INFO[tier],
                    data: perPeriod(dashboard.paidSignups[tier], buckets),
                    headline: number(sum(dashboard.paidSignups[tier].slice(from))),
                }))}
                headline={<Change {...paid} />}
                testId='admin-overview-paid-signups'
            />

            <LineCard
                title='Paid member activity'
                subtitle={
                    activityMetric === 'count'
                        ? `Paid members who logged progress on at least one training task in the ${unit}, by tier.`
                        : `The share of each tier's members who logged progress on at least one training task in the ${unit}.`
                }
                keys={keys}
                grouping={grouping}
                format={formatActivity}
                whole={activityMetric === 'count'}
                lines={ADMIN_PAID_TIERS.map((tier) => ({
                    key: tier,
                    ...TIER_INFO[tier],
                    data: keys.map((key) => activityValue(tier, key)),
                    headline: formatActivity(activityValue(tier, lastKey)),
                }))}
                headline={
                    <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                        Latest {unit}:
                    </Typography>
                }
                action={
                    <ToggleButtonGroup
                        size='small'
                        exclusive
                        value={activityMetric}
                        onChange={(_, value: 'percent' | 'count' | null) =>
                            value && setActivityMetric(value)
                        }
                        data-testid='admin-overview-activity-metric'
                    >
                        <ToggleButton value='percent'>% of tier</ToggleButton>
                        <ToggleButton value='count'>Number</ToggleButton>
                    </ToggleButtonGroup>
                }
                testId='admin-overview-activity'
            />

            {dashboard.planAdoption && (
                <PlanAdoptionCard
                    adoption={dashboard.planAdoption}
                    range={range}
                    grouping={grouping}
                />
            )}

            {dashboard.starterProgress && (
                <StarterProgressCard
                    progress={dashboard.starterProgress}
                    range={range}
                    grouping={grouping}
                />
            )}

            {dashboard.customPlanUsage && (
                <CustomPlanUsageCard
                    usage={dashboard.customPlanUsage}
                    range={range}
                    grouping={grouping}
                />
            )}

            <Box>
                <Typography variant='h6' sx={{ fontWeight: 'bold' }}>
                    Free tier summary
                </Typography>
                <Typography variant='body2' sx={{ color: 'text.secondary', mb: 1.5 }}>
                    Completion and conversion are for members who signed up free in {range.name}.
                </Typography>
                <TableContainer component={Card} variant='outlined'>
                    <Table data-testid='admin-overview-summary'>
                        <TableHead>
                            <TableRow>
                                <TableCell>Metric</TableCell>
                                <TableCell align='right'>Value</TableCell>
                                <TableCell>What it counts</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            <SummaryRow
                                metric='Total free members'
                                value={number(dashboard.freeMembers[last])}
                                detail={`Members without a paid subscription today. ${number(cohort.signups)} of them signed up in ${range.name}.`}
                            />
                            <SummaryRow
                                metric='Average Starter Plan completion'
                                value={
                                    cohort.starters
                                        ? formatPercent(cohort.starterPercent / cohort.starters)
                                        : '–'
                                }
                                detail={`The average share of Starter Plan tasks done, over the ${number(cohort.starters)} free members who signed up in ${range.name} and began the plan.`}
                            />
                            <SummaryRow
                                metric='Free-to-paid conversion rate'
                                value={
                                    cohort.signups
                                        ? formatPercent(share(cohort.converted, cohort.signups))
                                        : '–'
                                }
                                detail={`${number(cohort.converted)} of the ${number(cohort.signups)} members who signed up free in ${range.name} later started a paid subscription, in any tier.`}
                            />
                        </TableBody>
                    </Table>
                </TableContainer>
            </Box>
        </Stack>
    );
}

function SummaryRow({ metric, value, detail }: { metric: string; value: string; detail: string }) {
    return (
        <TableRow>
            <TableCell sx={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}>{metric}</TableCell>
            <TableCell align='right' sx={{ fontWeight: 'bold', fontSize: '1.1rem' }}>
                {value}
            </TableCell>
            <TableCell sx={{ color: 'text.secondary' }}>{detail}</TableCell>
        </TableRow>
    );
}

type PlanGroup = AdminStarterGroup | 'all';

/** The next finer grouping, for when a grouping leaves too few points to draw. */
const FINER_GROUPING: Partial<Record<Period, Period>> = {
    year: 'month',
    month: 'week',
    week: 'day',
};
/** Small shares keep a second decimal so they do not all read 0.0%. */
const formatSmallPercent = (value: number) =>
    value > 0 && value < 1 ? `${value.toFixed(2)}%` : formatPercent(value);
const groupName = (group: AdminStarterGroup) => group.replace('-', '–');
const inCohorts = (group: PlanGroup) =>
    group === 'all' ? '' : ` in the ${groupName(group)} cohorts`;

/** Adds up the daily numbers of one tier over the cohort groups picked. */
function pickSeries<S extends { [K in keyof S]: number[] }>(
    series: Record<AdminStarterGroup, S>,
    group: PlanGroup,
): S {
    const all = (group === 'all' ? ADMIN_STARTER_GROUPS : [group]).map((g) => series[g]);
    return Object.fromEntries(
        (Object.keys(all[0]) as (keyof S)[]).map((field) => [
            field,
            all[0][field].map((_, i) => sum(all.map((one) => one[field][i]))),
        ]),
    ) as S;
}

/**
 * Splits a range into periods. Data that began only recently can leave a
 * coarse grouping with a single point, so a finer one is used until it does not.
 */
function fitBuckets(firstDay: string, length: number, days: number, grouping: Period) {
    let shown = grouping;
    let buckets = bucketDays(firstDay, length, days, shown);
    while (buckets.keys.length < 2 && FINER_GROUPING[shown]) {
        shown = FINER_GROUPING[shown] ?? 'day';
        buckets = bucketDays(firstDay, length, days, shown);
    }
    return { buckets, grouping: shown };
}

/** The buttons picking a metric and a group of training cohorts. */
function PlanFilters<M extends string>({
    metrics,
    metric,
    group,
    onMetric,
    onGroup,
    testId,
}: {
    metrics: Record<M, string>;
    metric: M;
    group: PlanGroup;
    onMetric: (metric: M) => void;
    onGroup: (group: PlanGroup) => void;
    testId: string;
}) {
    const button = { textTransform: 'none' };
    return (
        <Stack direction='row' sx={{ width: 1, alignItems: 'center', flexWrap: 'wrap', gap: 1.5 }}>
            <ToggleButtonGroup
                size='small'
                exclusive
                value={metric}
                onChange={(_, value: M | null) => value && onMetric(value)}
                sx={{ mr: 'auto' }}
                data-testid={`${testId}-metric`}
            >
                {Object.entries<string>(metrics).map(([value, label]) => (
                    <ToggleButton key={value} value={value} sx={button}>
                        {label}
                    </ToggleButton>
                ))}
            </ToggleButtonGroup>
            <ToggleButtonGroup
                size='small'
                exclusive
                value={group}
                onChange={(_, value: PlanGroup | null) => value && onGroup(value)}
                data-testid={`${testId}-group`}
            >
                <ToggleButton value='all' sx={button}>
                    All cohorts
                </ToggleButton>
                {ADMIN_STARTER_GROUPS.map((g) => (
                    <ToggleButton key={g} value={g} sx={button}>
                        {groupName(g)}
                    </ToggleButton>
                ))}
            </ToggleButtonGroup>
        </Stack>
    );
}

/**
 * How many of the free members who signed up once each plan was live took it
 * up. Members who joined before a plan existed are left out, so the shares
 * are of the sign-ups the plans were offered to.
 */
function PlanAdoptionCard({
    adoption,
    range,
    grouping,
}: {
    adoption: { starter: AdminPlanAdoption; custom: AdminPlanAdoption };
    range: Range;
    grouping: Period;
}) {
    const plans = [
        { key: 'starter', label: 'Starter Plan', color: STARTER_COLOR, ...adoption.starter },
        { key: 'custom', label: 'Custom plan', color: CUSTOM_COLOR, ...adoption.custom },
    ];
    // The chart starts at the earlier launch; the other plan has no value until its own.
    const length = Math.max(...plans.map((plan) => plan.members.length));
    if (length === 0) return null;
    const earliest = plans.find((plan) => plan.members.length === length) ?? plans[0];
    const fit = fitBuckets(earliest.firstDay, length, range.days, grouping);
    const unit = PERIOD_UNITS[fit.grouping];
    const launched = (plan: AdminPlanAdoption) => formatPeriodLong(plan.firstDay, 'day');

    return (
        <LineCard
            title='Free member plan adoption'
            subtitle={`The share of free members who had started each plan by the end of the ${unit}, counting only members who signed up since the plan went live for the free tier: ${launched(adoption.custom)} for custom plans, ${launched(adoption.starter)} for the Starter Plan. Starting a plan counts; logging training is not needed.${fit.grouping === grouping ? '' : ` Shown by ${unit} until there is more history.`}`}
            keys={fit.buckets.keys}
            grouping={fit.grouping}
            format={(value) => formatPercent(value)}
            lines={plans.map(({ key, label, color, members, adopted }) => {
                const offset = length - members.length;
                const now = members.length - 1;
                return {
                    key,
                    label,
                    color,
                    data: fit.buckets.spans.map(([, b]) =>
                        b < offset ? null : share(adopted[b - offset], members[b - offset]),
                    ),
                    headline:
                        now < 0
                            ? '–'
                            : `${formatPercent(share(adopted[now], members[now]))} (${number(adopted[now])} of ${number(members[now])})`,
                };
            })}
            headline={
                <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                    Now:
                </Typography>
            }
            testId='admin-overview-adoption'
        />
    );
}

const STARTER_METRICS = {
    tasks: 'Tasks completed',
    percent: 'Average completion %',
    started: 'Started %',
};
const STARTER_TIERS = [
    { key: 'free', label: 'Free', color: FREE_COLOR },
    { key: 'paid', label: 'Paid', color: TIER_INFO.BASIC.color },
] as const;

/**
 * Starter Plan progress since the plan launched, free and paid members side
 * by side: tasks completed, the average share of the plan done and the share
 * of members who began it, for one group of training cohorts. Nothing before
 * the launch is shown, whatever the date range.
 */
function StarterProgressCard({
    progress,
    range,
    grouping,
}: {
    progress: AdminStarterProgress;
    range: Range;
    grouping: Period;
}) {
    const [metric, setMetric] = useState<keyof typeof STARTER_METRICS>('tasks');
    const [group, setGroup] = useState<PlanGroup>('all');
    const picked = useMemo(
        () => ({
            free: pickSeries(progress.series.free, group),
            paid: pickSeries(progress.series.paid, group),
        }),
        [progress, group],
    );

    const length = picked.free.members.length;
    if (length === 0) return null;

    const fit = fitBuckets(progress.firstDay, length, range.days, grouping);
    const { buckets } = fit;
    const unit = PERIOD_UNITS[fit.grouping];
    const launch = formatPeriodLong(progress.firstDay, 'day');
    const last = length - 1;

    const lines: Line[] = STARTER_TIERS.map((tier) => {
        const { members, started, percentSum, tasks } = picked[tier.key];
        if (metric === 'tasks') {
            return {
                ...tier,
                data: perPeriod(tasks, buckets),
                headline: number(sum(tasks.slice(buckets.from))),
            };
        }
        if (metric === 'percent') {
            const average = (i: number) => (members[i] ? percentSum[i] / members[i] : 0);
            return {
                ...tier,
                data: buckets.spans.map(([, b]) => average(b)),
                headline: `${formatSmallPercent(average(last))} (of ${number(members[last])})`,
            };
        }
        return {
            ...tier,
            data: buckets.spans.map(([, b]) => share(started[b], members[b])),
            headline: `${formatSmallPercent(share(started[last], members[last]))} (${number(started[last])} of ${number(members[last])})`,
        };
    });

    const who = `free and paid members${inCohorts(group)}`;
    const subtitle = {
        tasks: `Starter Plan tasks marked done per ${unit} by ${who}.`,
        percent: `The average share of the Starter Plan done at the end of each ${unit}, over all ${who}. Members who have not begun count as 0%.`,
        started: `The share of ${who} who had begun the Starter Plan by the end of each ${unit}. Beginning it counts; no task needs to be done.`,
    }[metric];
    const notes = [
        `Counts only members who joined since the launch, ${launch}; paid means subscribed that day.`,
        fit.grouping === grouping ? '' : `Shown by ${unit} until there is more history.`,
        'Cohort groups use the training cohort a member is in now.',
    ].filter(Boolean);

    return (
        <LineCard
            title='Starter Plan progress'
            subtitle={`${subtitle} ${notes.join(' ')}`}
            keys={buckets.keys}
            grouping={fit.grouping}
            format={metric === 'tasks' ? number : formatSmallPercent}
            whole={metric === 'tasks'}
            lines={lines}
            headline={
                <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                    {metric === 'tasks'
                        ? range.days === 0 || range.days >= length
                            ? 'Since the launch:'
                            : `In ${range.name}:`
                        : 'Now:'}
                </Typography>
            }
            action={
                <PlanFilters
                    metrics={STARTER_METRICS}
                    metric={metric}
                    group={group}
                    onMetric={setMetric}
                    onGroup={setGroup}
                    testId='admin-overview-starter'
                />
            }
            testId='admin-overview-starter-progress'
        />
    );
}

const CUSTOM_PLAN_METRICS = {
    plans: 'Plans created',
    firstPlans: 'New plan makers',
    withPlan: 'Have a plan %',
};

/**
 * Custom plan usage by free members, the only ones who can make a plan, since
 * the first plan was made: plans created, members making their first plan and
 * the share of free members who have one, for one group of training cohorts.
 */
function CustomPlanUsageCard({
    usage,
    range,
    grouping,
}: {
    usage: AdminCustomPlanUsage;
    range: Range;
    grouping: Period;
}) {
    const [metric, setMetric] = useState<keyof typeof CUSTOM_PLAN_METRICS>('plans');
    const [group, setGroup] = useState<PlanGroup>('all');
    const picked = useMemo(() => pickSeries(usage.series.free, group), [usage, group]);

    const length = picked.members.length;
    if (length === 0) return null;

    const fit = fitBuckets(usage.firstDay, length, range.days, grouping);
    const { buckets } = fit;
    const unit = PERIOD_UNITS[fit.grouping];
    const first = formatPeriodLong(usage.firstDay, 'day');
    const span =
        range.days === 0 || range.days >= length ? 'since the first plan' : `in ${range.name}`;
    const who = `free members${inCohorts(group)}`;
    const last = length - 1;
    const members = picked.members[last];

    let line: Pick<Line, 'label' | 'data' | 'headline'>;
    let subtitle: string;
    if (metric === 'withPlan') {
        line = {
            label: 'Have a plan now',
            data: buckets.spans.map(([, b]) => share(picked.withPlan[b], picked.members[b])),
            headline: `${formatSmallPercent(share(picked.withPlan[last], members))} (${number(picked.withPlan[last])} of ${number(members)})`,
        };
        subtitle = `The share of all ${who} who had made a custom plan by the end of each ${unit}.`;
    } else {
        const values = picked[metric];
        line = {
            label: `${metric === 'plans' ? 'Plans created' : 'Members who made their first plan'} ${span}`,
            data: perPeriod(values, buckets),
            headline: number(sum(values.slice(buckets.from))),
        };
        subtitle =
            metric === 'plans'
                ? `Custom plans made per ${unit} by ${who}.`
                : `Members making their first custom plan per ${unit}, among ${who}.`;
    }
    const notes = [
        `Only free members can make a custom plan. Starts with the first plan, ${first}.`,
        fit.grouping === grouping ? '' : `Shown by ${unit} until there is more history.`,
        'Deleted plans are not counted. Cohort groups use the training cohort a member is in now.',
    ].filter(Boolean);

    return (
        <LineCard
            title='Custom plan usage'
            subtitle={`${subtitle} ${notes.join(' ')}`}
            keys={buckets.keys}
            grouping={fit.grouping}
            format={metric === 'withPlan' ? formatSmallPercent : number}
            whole={metric !== 'withPlan'}
            lines={[{ key: metric, color: CUSTOM_COLOR, ...line }]}
            action={
                <PlanFilters
                    metrics={CUSTOM_PLAN_METRICS}
                    metric={metric}
                    group={group}
                    onMetric={setMetric}
                    onGroup={setGroup}
                    testId='admin-overview-custom'
                />
            }
            testId='admin-overview-custom-usage'
        />
    );
}
