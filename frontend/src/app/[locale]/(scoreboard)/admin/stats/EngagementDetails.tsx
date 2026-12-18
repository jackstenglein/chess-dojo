import { getAdminUsage } from '@/api/userApi';
import {
    ADMIN_RETENTION_WINDOWS,
    AdminEngagement,
    AdminEngagementPeriod,
    AdminEngagementRow,
    AdminEngagementTier,
    AdminLifetime,
    AdminRetentionRow,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import {
    Alert,
    Box,
    Card,
    CardContent,
    Chip,
    Grid,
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
import { BarChart, LineChart } from '@mui/x-charts';
import { ReactNode, useEffect, useMemo, useState } from 'react';
import {
    dayBucketLabels,
    engagementRows,
    formatHours,
    formatMonth,
    formatPercent,
    formatPeriod,
    formatPeriodLong,
    percent,
    Period,
    SignupPeriods,
    signupRows,
} from './statsFormat';
import { number, Section, Tile } from './StatsLayout';
import { useSetting } from './useSetting';

interface Range {
    label: string;
    /** What one bar covers. */
    period: AdminEngagementPeriod;
    /** How many bars, up to and including the current one. 0 goes back to the start. */
    count: number;
    /** The same stretch in weeks or months, for the charts a single day says little on. */
    coarse: { period: 'week' | 'month'; count: number };
    /** How many sign-up months the retention table lists. 0 lists every month. */
    months: number;
}

const RANGES: Range[] = [
    { label: '1W', period: 'day', count: 7, coarse: { period: 'week', count: 4 }, months: 6 },
    { label: '1M', period: 'day', count: 30, coarse: { period: 'week', count: 5 }, months: 6 },
    { label: '3M', period: 'week', count: 13, coarse: { period: 'week', count: 13 }, months: 6 },
    { label: '6M', period: 'week', count: 26, coarse: { period: 'week', count: 26 }, months: 6 },
    { label: '1Y', period: 'month', count: 12, coarse: { period: 'month', count: 12 }, months: 12 },
    { label: '2Y', period: 'month', count: 24, coarse: { period: 'month', count: 24 }, months: 24 },
    { label: '3Y', period: 'month', count: 36, coarse: { period: 'month', count: 36 }, months: 36 },
    { label: 'All', period: 'month', count: 0, coarse: { period: 'month', count: 0 }, months: 0 },
];

const UNITS: Record<AdminEngagementPeriod, string> = {
    day: 'day',
    week: 'week',
    month: 'month',
    year: 'year',
};

/** Describes the bars of a chart, e.g. "Last 13 weeks, by week". */
function describe(period: AdminEngagementPeriod, count: number): string {
    const unit = UNITS[period];
    return count > 0 ? `Last ${count} ${unit}s, by ${unit}` : `All time, by ${unit}`;
}

export type TierKey = 'free' | 'paid';

/** The kinds of member; each can be switched off. */
const TIERS: { key: TierKey; label: string; color: string }[] = [
    { key: 'free', label: 'Free', color: '#5b7cfa' },
    { key: 'paid', label: 'Paid', color: '#f5c451' },
];

const COLORS = ['#5b7cfa', '#4fc3a1', '#f5c451', '#f08a5d'];
/** From once to most often: grey for a single day, then stronger greens. */
const BUCKET_COLORS = ['#8a8f98', '#7fd6bb', '#4fc3a1', '#2a9d7c'];
const LAPSED_COLOR = '#8a8f98';

/** A series of a chart: its name, colour and the value of each bar. */
interface Series {
    label: string;
    color: string;
    data: number[];
}

/** A stacked bar chart of the given periods. */
function PeriodChart({
    keys,
    period,
    series,
    format,
    stacked = true,
    legend = false,
    testId,
}: {
    keys: string[];
    period: Period;
    series: Series[];
    format?: (value: number) => string;
    /** Whether the series sit on top of each other rather than side by side. */
    stacked?: boolean;
    /** Whether to name the series above the chart; not needed when the header buttons do. */
    legend?: boolean;
    testId: string;
}) {
    return (
        <BarChart
            height={300}
            xAxis={[
                {
                    data: keys,
                    scaleType: 'band',
                    valueFormatter: (key: string, context) =>
                        context.location === 'tick'
                            ? formatPeriod(key, period)
                            : formatPeriodLong(key, period),
                },
            ]}
            yAxis={[
                format ? { valueFormatter: (value: number) => format(value) } : { tickMinStep: 1 },
            ]}
            series={series.map((s) => ({
                ...s,
                stack: stacked ? 'total' : undefined,
                valueFormatter: (value: number | null) => (format ?? number)(Math.abs(value ?? 0)),
            }))}
            hideLegend={!legend}
            data-testid={testId}
        />
    );
}

/** A button that shows or hides a kind of member everywhere on the page. */
function TierChip({
    tier,
    on,
    onClick,
    testId,
    children,
}: {
    tier: (typeof TIERS)[number];
    on: boolean;
    onClick: () => void;
    testId?: string;
    children: ReactNode;
}) {
    return (
        <Chip
            clickable
            onClick={onClick}
            variant={on ? 'filled' : 'outlined'}
            aria-pressed={on}
            icon={
                <Box
                    sx={{
                        width: 10,
                        height: 10,
                        borderRadius: '50%',
                        bgcolor: on ? tier.color : 'transparent',
                        border: `2px solid ${tier.color}`,
                        ml: '8px !important',
                    }}
                />
            }
            label={children}
            sx={{ opacity: on ? 1 : 0.6, fontSize: '0.875rem' }}
            data-testid={testId}
        />
    );
}

/** A headline number of a section. One for a kind of member is a button that shows or hides it. */
interface Headline {
    label: string;
    value: string;
    detail?: string;
    tier?: (typeof TIERS)[number];
    on?: boolean;
}

/** A card with a few headline numbers, a note on what the bars cover, and a chart or table. */
function ChartCard({
    totals,
    note,
    onToggle,
    children,
}: {
    totals: Headline[];
    note: string;
    /** Shows or hides a kind of member when its number is clicked. */
    onToggle?: (tier: TierKey) => void;
    children: ReactNode;
}) {
    return (
        <Card variant='outlined'>
            <CardContent>
                <Stack direction='row' sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
                    {totals.map((total) => {
                        const { tier } = total;
                        if (!tier) {
                            return (
                                <Stack
                                    key={total.label}
                                    direction='row'
                                    sx={{ alignItems: 'baseline', gap: 1, mr: 1 }}
                                >
                                    <Typography variant='h5' sx={{ fontWeight: 'bold' }}>
                                        {total.value}
                                    </Typography>
                                    <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                                        {total.label}
                                        <Box component='span' sx={{ color: 'text.primary', ml: 1 }}>
                                            {total.detail}
                                        </Box>
                                    </Typography>
                                </Stack>
                            );
                        }
                        return (
                            <TierChip
                                key={total.label}
                                tier={tier}
                                on={!!total.on}
                                onClick={() => onToggle?.(tier.key)}
                            >
                                {total.label} <b>{total.value}</b>
                                {total.detail && ` · ${total.detail}`}
                            </TierChip>
                        );
                    })}
                    <Typography variant='body2' sx={{ color: 'text.secondary', ml: 'auto' }}>
                        {note}
                    </Typography>
                </Stack>
                {children}
            </CardContent>
        </Card>
    );
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const average = (values: number[]) => (values.length ? sum(values) / values.length : 0);
const oneDecimal = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: 1 });
const share = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : 0);
const percentAxis = (value: number) => `${oneDecimal(value)}%`;

/** The sections held back until they get a tab of their own. */
const SHOW_HELD_BACK = false as boolean;

type Mode = 'count' | 'percent';
export type Members = Record<TierKey, number>;

/**
 * Returns how many free and paid members there were at the end of each period,
 * by period key: the totals now, less everyone who signed up later. Free and
 * paid are what the account is now.
 */
export function membersByPeriod(
    stats: SignupPeriods,
    period: AdminEngagementPeriod,
    now: Date,
    membersNow: Members,
): Map<string, Members> {
    const rows = signupRows(stats, period, 0, now);
    const result = new Map<string, Members>();
    let { free, paid } = membersNow;
    for (let i = rows.length - 1; i >= 0; i--) {
        result.set(rows[i].key, { free, paid });
        free -= rows[i].signups - rows[i].paying;
        paid -= rows[i].paying;
    }
    return result;
}

const hours = (minutes: number) => `${formatHours(minutes)} h`;

/**
 * The Engagement view of the Details tab: new members, and how many members log training, how
 * often, for how long and whether they keep coming back. One range and one
 * free/paid filter apply to everything.
 */
export function EngagementDetails({
    stats,
    totals,
    now,
}: {
    stats: SignupPeriods;
    /** How many accounts there are now, and how many of them have a paid subscription. */
    totals: { accounts: number; paying: number };
    now: Date;
}) {
    const [rangeIndex, setRangeIndex] = useSetting(
        'engagement.EngagementDetails.rangeIndex',
        1,
        RANGES.map((_, i) => i),
    );
    const [mode, setMode] = useSetting<Mode>('engagement.EngagementDetails.mode', 'count');
    const [hidden, setHidden] = useState<TierKey[]>([]);
    const [engagement, setEngagement] = useState<AdminEngagement>();
    const [lifetime, setLifetime] = useState<AdminLifetime>();
    const [failed, setFailed] = useState(false);
    const range = RANGES[rangeIndex];
    // The same rule the site header uses to hide itself.
    const isMedium = useMediaQuery((theme: Theme) => theme.breakpoints.up('md'));
    const scrolledDown = useScrollTrigger({ threshold: 20 });
    const headerShown = !scrolledDown || isMedium;

    useEffect(() => {
        let current = true;
        getAdminUsage({ period: 'day', tier: 'all', cohort: '', window: '', only: 'engagement' })
            .then((resp) => {
                if (!current) return;
                setEngagement(resp.data.engagement);
                setLifetime(resp.data.lifetime);
                setFailed(!resp.data.engagement);
            })
            .catch(() => current && setFailed(true));
        return () => {
            current = false;
        };
    }, []);

    const shown = TIERS.filter((tier) => !hidden.includes(tier.key));
    const both = shown.length === TIERS.length;

    /** Shows or hides a kind of member, keeping at least one on. */
    const toggle = (key: TierKey) =>
        setHidden((h) => {
            if (h.includes(key)) return h.filter((k) => k !== key);
            return h.length + 1 < TIERS.length ? [...h, key] : h;
        });

    const signups = useMemo(
        () => signupRows(stats, range.period, range.count, now),
        [stats, range, now],
    );
    const signupValue = (key: TierKey) => (row: (typeof signups)[number]) =>
        key === 'paid' ? row.paying : row.signups - row.paying;

    const rows = useMemo(
        () => (engagement ? engagementRows(engagement, range.period, range.count) : []),
        [engagement, range],
    );
    const coarse = useMemo(
        () =>
            engagement ? engagementRows(engagement, range.coarse.period, range.coarse.count) : [],
        [engagement, range],
    );

    /** Adds up a number over the kinds of member shown. */
    const pick = (row: AdminEngagementRow, value: (tier: AdminEngagementTier) => number) =>
        sum(shown.map((tier) => value(row[tier.key])));
    const medianMinutes = (row: AdminEngagementRow) =>
        both ? row.medianMinutes : row[shown[0].key].medianMinutes;

    const membersNow = useMemo<Members>(
        () => ({ free: totals.accounts - totals.paying, paid: totals.paying }),
        [totals],
    );
    const membersAt = useMemo(
        () => membersByPeriod(stats, range.period, now, membersNow),
        [stats, range, now, membersNow],
    );

    /** The three headline numbers of a section: everyone, free and paid, each with its share. */
    const headline = (value: (tier: TierKey) => number, decimals = false): Headline[] => {
        const show = decimals ? oneDecimal : number;
        const everyone = sum(TIERS.map((tier) => value(tier.key)));
        const total = sum(shown.map((tier) => value(tier.key)));
        const members = sum(shown.map((tier) => membersNow[tier.key]));
        return [
            {
                label: both ? 'All members' : `${shown[0].label} members`,
                value: show(total),
                detail: `${formatPercent(share(total, members))} of ${number(members)} members`,
            },
            // Free and paid as parts of the whole: together they are 100%.
            ...TIERS.map((tier) => ({
                label: tier.label,
                value: show(value(tier.key)),
                detail: formatPercent(share(value(tier.key), everyone)),
                tier,
                on: !hidden.includes(tier.key),
            })),
        ];
    };

    /**
     * The series of a chart, one per kind of member shown: the counts, or each
     * count as a share of all members at the time, so the stack is the share
     * of members the kinds shown make up together.
     */
    const tierSeries = <Row extends { key: string }>(
        list: Row[],
        value: (row: Row, tier: TierKey) => number,
        members: Map<string, Members>,
    ): Series[] =>
        shown.map((tier) => ({
            label: tier.label,
            color: tier.color,
            data: list.map((row) =>
                mode === 'count'
                    ? value(row, tier.key)
                    : share(value(row, tier.key), allMembers(members.get(row.key) ?? membersNow)),
            ),
        }));
    const allMembers = (members: Members) => members.free + members.paid;
    const chartFormat = mode === 'percent' ? percentAxis : undefined;

    const unit = UNITS[range.period];
    const coarseUnit = UNITS[range.coarse.period];
    const coarseNote = describe(range.coarse.period, range.coarse.count);
    const bucketLabels = dayBucketLabels(range.coarse.period);
    const coarseActive = sum(coarse.map((row) => pick(row, (t) => t.active)));
    /** The days an active member of the given kinds logged training on, per period. */
    const daysPerMember = (tiers: TierKey[]) => {
        const active = sum(coarse.map((row) => sum(tiers.map((tier) => row[tier].active))));
        const days = sum(coarse.map((row) => sum(tiers.map((tier) => row[tier].activeDays))));
        return active ? days / active : 0;
    };

    return (
        <Stack spacing={4}>
            <Stack
                direction='row'
                sx={{
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 2,
                    position: 'sticky',
                    // Below the site header, which is fixed over the page and, on
                    // narrow screens, slides away while scrolling down.
                    top: headerShown ? 'var(--navbar-height)' : 0,
                    transition: 'top 225ms',
                    zIndex: 2,
                    py: 1,
                    bgcolor: 'background.default',
                }}
            >
                <Stack direction='row' sx={{ gap: 1 }}>
                    {TIERS.map((tier) => (
                        <TierChip
                            key={tier.key}
                            tier={tier}
                            on={!hidden.includes(tier.key)}
                            onClick={() => toggle(tier.key)}
                            testId={`admin-engagement-filter-${tier.key}`}
                        >
                            {tier.label}
                        </TierChip>
                    ))}
                </Stack>
                <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                    {number(totals.accounts)} members: {number(membersNow.free)} free,{' '}
                    {number(membersNow.paid)} paid. Paid means a paid subscription now; everyone
                    else counts as free.
                </Typography>
                <ToggleButtonGroup
                    size='small'
                    exclusive
                    value={mode}
                    onChange={(_, value: Mode | null) => value && setMode(value)}
                    sx={{ ml: 'auto' }}
                    data-testid='admin-engagement-mode'
                >
                    <ToggleButton value='count'>Numbers</ToggleButton>
                    <ToggleButton value='percent'>% of members</ToggleButton>
                </ToggleButtonGroup>
                <ToggleButtonGroup
                    size='small'
                    exclusive
                    value={rangeIndex}
                    onChange={(_, value: number | null) => value !== null && setRangeIndex(value)}
                    data-testid='admin-engagement-range'
                >
                    {RANGES.map((r, i) => (
                        <ToggleButton key={r.label} value={i}>
                            {r.label}
                        </ToggleButton>
                    ))}
                </ToggleButtonGroup>
            </Stack>

            {SHOW_HELD_BACK && lifetime && <LifetimeTotals lifetime={lifetime} />}

            <Section
                title='New members'
                subtitle='Accounts created, in total and as a share of all members.'
            >
                <ChartCard
                    onToggle={toggle}
                    totals={headline((tier) => sum(signups.map(signupValue(tier))))}
                    note={describe(range.period, range.count)}
                >
                    <PeriodChart
                        keys={signups.map((row) => row.key)}
                        period={range.period}
                        series={tierSeries(
                            signups,
                            (row, tier) => signupValue(tier)(row),
                            membersAt,
                        )}
                        format={chartFormat}
                        testId='admin-engagement-chart'
                    />
                </ChartCard>
            </Section>

            {failed && (
                <Alert severity='warning'>
                    The training activity could not be loaded, so the charts below are missing.
                </Alert>
            )}
            {!engagement && !failed && <LinearProgress />}

            {engagement && (
                <>
                    <Section
                        title='Active members'
                        subtitle={`Members who logged progress on at least one task in the ${unit}. Counted up to ${formatPeriodLong(engagement.endDay, 'day')}; training activity is rebuilt every night.`}
                    >
                        <ChartCard
                            onToggle={toggle}
                            totals={headline(
                                (tier) => average(rows.map((row) => row[tier].active)),
                                true,
                            )}
                            note={`Average per ${unit}. ${describe(range.period, range.count)}`}
                        >
                            <PeriodChart
                                keys={rows.map((row) => row.key)}
                                period={range.period}
                                series={tierSeries(
                                    rows,
                                    (row, tier) => row[tier].active,
                                    membersAt,
                                )}
                                format={chartFormat}
                                testId='admin-engagement-active'
                            />
                        </ChartCard>
                    </Section>

                    <Section
                        title='How often members come back'
                        subtitle={`On how many days of the ${coarseUnit} an active member logged training. Someone who logs on one day did not come back that ${coarseUnit}.`}
                    >
                        <ChartCard
                            onToggle={toggle}
                            totals={[
                                {
                                    label: `days per ${coarseUnit}, for a ${both ? '' : `${shown[0].label.toLowerCase()} `}member who is active`,
                                    value: oneDecimal(daysPerMember(shown.map((tier) => tier.key))),
                                },
                                ...TIERS.map((tier) => ({
                                    label: tier.label,
                                    value: oneDecimal(daysPerMember([tier.key])),
                                    detail: 'days',
                                    tier,
                                    on: !hidden.includes(tier.key),
                                })),
                            ]}
                            note={`Average per ${coarseUnit}. ${coarseNote}`}
                        >
                            <Table
                                size='small'
                                sx={{ mt: 2 }}
                                data-testid='admin-engagement-frequency'
                            >
                                <TableHead>
                                    <TableRow>
                                        <TableCell>Logged training on</TableCell>
                                        <TableCell sx={{ width: '40%' }}>
                                            Share of active members
                                        </TableCell>
                                        <TableCell align='right'>
                                            Members per {coarseUnit}
                                        </TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {bucketLabels.map((label, bucket) => {
                                        const members = sum(
                                            coarse.map((row) =>
                                                pick(row, (t) => t.days[bucket] ?? 0),
                                            ),
                                        );
                                        const part = share(members, coarseActive);
                                        return (
                                            <TableRow key={label}>
                                                <TableCell>
                                                    {label}
                                                    {bucket === 0 && (
                                                        <Typography
                                                            component='span'
                                                            variant='body2'
                                                            sx={{ color: 'text.secondary' }}
                                                        >
                                                            {' '}
                                                            (did not come back)
                                                        </Typography>
                                                    )}
                                                </TableCell>
                                                <TableCell>
                                                    <Stack
                                                        direction='row'
                                                        sx={{ alignItems: 'center', gap: 1.5 }}
                                                    >
                                                        <Box
                                                            sx={{
                                                                flexGrow: 1,
                                                                height: 10,
                                                                borderRadius: 1,
                                                                bgcolor: 'action.hover',
                                                            }}
                                                        >
                                                            <Box
                                                                sx={{
                                                                    width: `${part}%`,
                                                                    height: 1,
                                                                    borderRadius: 1,
                                                                    bgcolor:
                                                                        BUCKET_COLORS[
                                                                            bucket %
                                                                                BUCKET_COLORS.length
                                                                        ],
                                                                }}
                                                            />
                                                        </Box>
                                                        <Typography
                                                            variant='body2'
                                                            sx={{
                                                                fontWeight: 'bold',
                                                                minWidth: 52,
                                                                textAlign: 'right',
                                                            }}
                                                        >
                                                            {formatPercent(part)}
                                                        </Typography>
                                                    </Stack>
                                                </TableCell>
                                                <TableCell align='right'>
                                                    {oneDecimal(
                                                        coarse.length ? members / coarse.length : 0,
                                                    )}
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })}
                                </TableBody>
                            </Table>
                            <Typography
                                variant='body2'
                                sx={{ color: 'text.secondary', mt: 3, mb: -1 }}
                            >
                                Days per {coarseUnit} for an active member, over time
                            </Typography>
                            <LineChart
                                height={200}
                                xAxis={[
                                    {
                                        data: coarse.map((row) => row.key),
                                        scaleType: 'point',
                                        valueFormatter: (key: string, context) =>
                                            context.location === 'tick'
                                                ? formatPeriod(key, range.coarse.period)
                                                : formatPeriodLong(key, range.coarse.period),
                                    },
                                ]}
                                yAxis={[{ min: 0, tickMinStep: 1 }]}
                                series={shown.map((tier) => ({
                                    label: tier.label,
                                    color: tier.color,
                                    data: coarse.map((row) =>
                                        row[tier.key].active
                                            ? row[tier.key].activeDays / row[tier.key].active
                                            : null,
                                    ),
                                    connectNulls: true,
                                    curve: 'linear' as const,
                                    valueFormatter: (value: number | null) =>
                                        value === null
                                            ? 'nobody active'
                                            : `${oneDecimal(value)} days`,
                                }))}
                                hideLegend
                                data-testid='admin-engagement-frequency-trend'
                            />
                        </ChartCard>
                    </Section>

                    <Section
                        title='Retention by sign-up month'
                        subtitle='Of the members who signed up in a month, the share who logged training in their first week, and in their 2nd, 3rd, 6th and 12th month. A dash means that stretch has not passed yet for everyone who signed up that month.'
                    >
                        <RetentionTable
                            rows={engagement.retention}
                            months={range.months}
                            tiers={shown.map((tier) => tier.key)}
                        />
                    </Section>

                    {SHOW_HELD_BACK && (
                        <>
                            <Section
                                title='Time logged'
                                subtitle={`The hours a typical active member logged in the ${unit}: half logged more, half less.`}
                            >
                                <ChartCard
                                    onToggle={toggle}
                                    totals={[
                                        {
                                            label: 'logged in total',
                                            value: hours(
                                                sum(rows.map((row) => pick(row, (t) => t.minutes))),
                                            ),
                                        },
                                        {
                                            label: `per active member per ${unit}, typical`,
                                            value: hours(
                                                average(
                                                    rows
                                                        .filter(
                                                            (row) => pick(row, (t) => t.active) > 0,
                                                        )
                                                        .map(medianMinutes),
                                                ),
                                            ),
                                        },
                                    ]}
                                    note={describe(range.period, range.count)}
                                >
                                    <PeriodChart
                                        keys={rows.map((row) => row.key)}
                                        period={range.period}
                                        series={[
                                            {
                                                label: 'Hours per active member',
                                                color: both ? COLORS[1] : shown[0].color,
                                                data: rows.map((row) => medianMinutes(row) / 60),
                                            },
                                        ]}
                                        format={(value) => `${oneDecimal(value)} h`}
                                        testId='admin-engagement-time'
                                    />
                                </ChartCard>
                            </Section>

                            <Section
                                title='New, returning and lapsed'
                                subtitle={`Each ${coarseUnit}'s active members: logging training for the first time, also active the ${coarseUnit} before, or back after a gap. Below the line, members who were active the ${coarseUnit} before and did not come back.`}
                            >
                                <ChartCard
                                    onToggle={toggle}
                                    totals={[
                                        {
                                            label: `of active members were also active the ${coarseUnit} before`,
                                            value: formatPercent(
                                                percent(
                                                    sum(
                                                        coarse.map((row) =>
                                                            pick(row, (t) => t.returning),
                                                        ),
                                                    ),
                                                    coarseActive,
                                                ),
                                            ),
                                        },
                                    ]}
                                    note={coarseNote}
                                >
                                    <PeriodChart
                                        keys={coarse.map((row) => row.key)}
                                        period={range.coarse.period}
                                        series={[
                                            {
                                                label: 'Returning',
                                                color: COLORS[0],
                                                data: coarse.map((row) =>
                                                    pick(row, (t) => t.returning),
                                                ),
                                            },
                                            {
                                                label: 'Back after a gap',
                                                color: COLORS[1],
                                                data: coarse.map((row) => pick(row, (t) => t.back)),
                                            },
                                            {
                                                label: 'First time',
                                                color: COLORS[2],
                                                data: coarse.map((row) =>
                                                    pick(row, (t) => t.fresh),
                                                ),
                                            },
                                            {
                                                label: 'Lapsed',
                                                color: LAPSED_COLOR,
                                                data: coarse.map(
                                                    (row) => -pick(row, (t) => t.lapsed),
                                                ),
                                            },
                                        ]}
                                        legend
                                        testId='admin-engagement-returning'
                                    />
                                </ChartCard>
                            </Section>
                        </>
                    )}
                </>
            )}
        </Stack>
    );
}

function RetentionTable({
    rows,
    months,
    tiers,
}: {
    rows: AdminRetentionRow[];
    months: number;
    tiers: TierKey[];
}) {
    if (rows.length === 0) {
        return (
            <Alert severity='info'>
                Retention shows up after the next nightly rebuild of the training activity.
            </Alert>
        );
    }

    const listed = (months > 0 ? rows.slice(-months) : rows).slice().reverse();
    return (
        <TableContainer component={Card} variant='outlined'>
            <Table size='small' data-testid='admin-engagement-retention'>
                <TableHead>
                    <TableRow>
                        <TableCell>Signed up</TableCell>
                        <TableCell align='right'>Members</TableCell>
                        {ADMIN_RETENTION_WINDOWS.map((window) => (
                            <TableCell key={window.label} align='right'>
                                {window.label}
                            </TableCell>
                        ))}
                    </TableRow>
                </TableHead>
                <TableBody>
                    {listed.map((row) => {
                        const members = sum(tiers.map((tier) => row[tier].members));
                        return (
                            <TableRow key={row.month} hover>
                                <TableCell>{formatMonth(row.month)}</TableCell>
                                <TableCell align='right'>{number(members)}</TableCell>
                                {ADMIN_RETENTION_WINDOWS.map((window, w) => {
                                    const counts = tiers.map((tier) => row[tier].active[w]);
                                    if (counts.some((count) => count === null) || members === 0) {
                                        return (
                                            <TableCell
                                                key={window.label}
                                                align='right'
                                                sx={{ color: 'text.secondary' }}
                                            >
                                                –
                                            </TableCell>
                                        );
                                    }
                                    const active = sum(counts.map((count) => count ?? 0));
                                    const share = active / members;
                                    return (
                                        <TableCell
                                            key={window.label}
                                            align='right'
                                            title={`${number(active)} of ${number(members)}`}
                                            sx={{
                                                bgcolor: `rgba(79, 195, 161, ${(Math.min(share, 0.6) / 0.6) * 0.45})`,
                                            }}
                                        >
                                            {formatPercent(share * 100)}
                                        </TableCell>
                                    );
                                })}
                            </TableRow>
                        );
                    })}
                </TableBody>
            </Table>
        </TableContainer>
    );
}

/** The names of the rating systems, by the key saved on the account. */
const RATING_SYSTEMS: Record<string, string> = {
    CHESSCOM: 'Chess.com',
    LICHESS: 'Lichess',
    FIDE: 'FIDE',
    USCF: 'USCF',
    ECF: 'ECF',
    CFC: 'CFC',
    DWZ: 'DWZ',
    ACF: 'ACF',
    KNSB: 'KNSB',
    CUSTOM: 'Custom',
};

const count = (value: number, noun: string) => `${number(value)} ${noun}${value === 1 ? '' : 's'}`;
const signed = (value: number) => `${value > 0 ? '+' : ''}${number(value)}`;

/** Everything members did while they had a paid subscription, since the Dojo began. */
function LifetimeTotals({ lifetime }: { lifetime: AdminLifetime }) {
    const systems = Object.entries(lifetime.ratingBySystem).sort((a, b) => b[1] - a[1]);
    const units = Object.entries(lifetime.units).sort((a, b) => b[1] - a[1]);
    const { stripe, estimated, unknown } = lifetime.sources;

    return (
        <Section
            title='All time, while subscribed'
            subtitle={`What members did while they had a paid subscription, since the Dojo began. Not affected by the range or the Free and Paid filters. Rebuilt every night; counted through ${formatPeriodLong(lifetime.builtAt.slice(0, 10), 'day')}.`}
        >
            <Grid container spacing={2} data-testid='admin-engagement-lifetime'>
                <Tile
                    label='Rating points gained'
                    value={signed(lifetime.ratingPoints)}
                    detail={`Gains minus losses over every rating system, for ${count(lifetime.ratingMembers, 'member')} with a rating history`}
                />
                <Tile label='Hours logged' value={formatHours(lifetime.minutes)} />
                <Tile label='Tasks completed' value={number(lifetime.tasksCompleted)} />
                <Tile label='Graduations' value={number(lifetime.graduations)} />
                <Tile
                    label='Members who subscribed'
                    value={number(lifetime.members)}
                    detail={`${count(Math.round(lifetime.memberDays / 365), 'year')} of membership in total`}
                />
            </Grid>
            {units.length > 0 && (
                <Grid container spacing={2}>
                    {units.slice(0, 6).map(([unit, count]) => (
                        <Tile key={unit} label={`${unit} logged`} value={number(count)} />
                    ))}
                </Grid>
            )}
            <Typography variant='caption' sx={{ color: 'text.secondary' }}>
                {systems.length > 0 &&
                    `Rating points by system: ${systems
                        .map(
                            ([system, points]) =>
                                `${RATING_SYSTEMS[system] ?? system} ${signed(points)}`,
                        )
                        .join(', ')}. `}
                Subscription dates come from Stripe for {number(stripe)} members.{' '}
                {estimated > 0 &&
                    `${number(estimated)} paid through Wix, so theirs are estimated as from sign-up until their subscription last changed. `}
                {unknown > 0 &&
                    `${number(unknown)} members marked as having paid have no dates in Stripe and are left out.`}
            </Typography>
        </Section>
    );
}
