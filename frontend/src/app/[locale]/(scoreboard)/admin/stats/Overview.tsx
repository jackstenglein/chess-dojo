import { getAdminUsage } from '@/api/userApi';
import {
    ADMIN_CONVERSION_DAYS,
    ADMIN_CONVERSION_MONTHS,
    ADMIN_PAID_TIERS,
    ADMIN_STARTER_GROUPS,
    AdminCustomPlanUsage,
    AdminDashboard,
    AdminFirstPaymentMetrics,
    AdminFirstPaymentMonth,
    AdminPaidTier,
    AdminPlanAdoption,
    AdminStarterGroup,
    AdminStarterProgress,
    AdminWebsiteTraffic,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import {
    Alert,
    Box,
    Card,
    CardContent,
    Chip,
    LinearProgress,
    MenuItem,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TextField,
    Theme,
    ToggleButton,
    ToggleButtonGroup,
    Typography,
    useMediaQuery,
    useScrollTrigger,
} from '@mui/material';
import { LineChart } from '@mui/x-charts';
import { Fragment, ReactNode, useEffect, useMemo, useState } from 'react';
import {
    formatPercent,
    formatPeriod,
    formatPeriodLong,
    Period,
    PERIOD_UNITS,
    periodOf,
    starterTrend,
} from './statsFormat';
import { number } from './StatsLayout';
import { TOOLTIP_ABOVE } from './trends';
import { useSetting } from './useSetting';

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
const RATE_COLOR = '#4fd1c5';
const REVENUE_COLOR = '#ec6fa8';

/** Whole US dollars. */
const dollars = (value: number) => `$${number(Math.round(value))}`;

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
    headline?: string;
    tooltip?: (value: number, index: number) => string;
    /** Shown beside the legend button; with one, the buttons are stacked, one line per row. */
    note?: ReactNode;
    /**
     * Set on a line in another unit than the rest (a percentage, dollars): it
     * gets its own scale, on the right, written with this.
     */
    right?: (value: number) => string;
}

/** A total against the same stretch of time before it. With lowerIsBetter, a drop is the good news. */
export function Change({
    current,
    previous,
    lowerIsBetter,
    format = number,
}: {
    current: number;
    previous?: number;
    lowerIsBetter?: boolean;
    /** How the totals are written; plain numbers unless given. */
    format?: (value: number) => string;
}) {
    if (previous === undefined) return null;
    const change = current - previous;
    const good = lowerIsBetter ? change < 0 : change > 0;
    const relative = previous > 0 ? ` (${oneDecimal(Math.abs((change / previous) * 100))}%)` : '';
    return (
        <Typography variant='body2' sx={{ color: 'text.secondary' }}>
            {change !== 0 && (
                <Box
                    component='span'
                    sx={{ fontWeight: 'bold', color: good ? 'success.main' : 'error.main' }}
                >
                    {change > 0 ? '▲' : '▼'} {format(Math.abs(change))}
                    {relative}
                </Box>
            )}
            {change === 0 ? 'No change' : ` vs ${format(previous)} before`}
        </Typography>
    );
}

/** A percentage against the same stretch of time before it, in percentage points. */
function RateChange({ current, previous }: { current: number; previous?: number }) {
    if (previous === undefined) return null;
    const change = Math.round((current - previous) * 10) / 10;
    return (
        <Typography variant='body2' sx={{ color: 'text.secondary' }}>
            {change !== 0 && (
                <Box
                    component='span'
                    sx={{ fontWeight: 'bold', color: change > 0 ? 'success.main' : 'error.main' }}
                >
                    {change > 0 ? '▲' : '▼'} {oneDecimal(Math.abs(change))} pts
                </Box>
            )}
            {change === 0 ? 'No change' : ` vs ${formatPercent(previous)} before`}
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
    maximum,
    axisLabel,
    rightLabel,
    headline,
    action,
    testId,
    emptyMessage,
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
    maximum?: number;
    /** What the scale on the left counts, written along it. */
    axisLabel?: string;
    /** The same for the scale on the right, when a line has one. */
    rightLabel?: string;
    headline?: ReactNode;
    action?: ReactNode;
    testId: string;
    emptyMessage?: string;
}) {
    const [hidden, setHidden] = useState<string[]>([]);
    const shown = lines.filter((line) => !hidden.includes(line.key));
    const rightFormat = shown.find((line) => line.right)?.right;
    const toggle = (key: string) =>
        setHidden((h) => {
            if (h.includes(key)) return h.filter((k) => k !== key);
            return h.length + 1 < lines.length ? [...h, key] : h;
        });
    const step = Math.max(1, Math.ceil(keys.length / 12));
    const stacked = lines.some((line) => line.note !== undefined);
    /** The button that shows or hides a line. */
    const legend = (line: Line) => {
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
    };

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
                {emptyMessage && <Typography sx={{ mt: 2 }}>{emptyMessage}</Typography>}
                {!emptyMessage &&
                    (stacked ? (
                        <Box
                            sx={{
                                display: 'grid',
                                gridTemplateColumns: 'max-content 1fr',
                                alignItems: 'center',
                                justifyItems: 'start',
                                columnGap: 1.5,
                                rowGap: 1,
                                mt: 2,
                            }}
                        >
                            {lines.map((line) => (
                                <Fragment key={line.key}>
                                    {legend(line)}
                                    <Box>{line.note}</Box>
                                </Fragment>
                            ))}
                        </Box>
                    ) : (
                        <Stack
                            direction='row'
                            sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1.5, mt: 2 }}
                        >
                            {headline}
                            {lines.map(legend)}
                        </Stack>
                    ))}
                {!emptyMessage && (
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
                                id: 'values',
                                ...(axisLabel ? { label: axisLabel, width: 64 } : {}),
                                min: negative ? undefined : 0,
                                max: maximum,
                                // No axis line: the first points sit on it and would overlap it.
                                disableLine: true,
                                disableTicks: true,
                                tickMinStep: whole ? 1 : undefined,
                                valueFormatter: (value: number) => format(value),
                            },
                            // A line in another unit gets its own scale on the right.
                            ...(rightFormat
                                ? [
                                      {
                                          id: 'right',
                                          ...(rightLabel ? { label: rightLabel, width: 76 } : {}),
                                          position: 'right' as const,
                                          min: 0,
                                          disableLine: true,
                                          disableTicks: true,
                                          valueFormatter: (value: number) => rightFormat(value),
                                      },
                                  ]
                                : []),
                        ]}
                        series={shown.map((line) => ({
                            label: line.label,
                            color: line.color,
                            data: line.data,
                            curve: 'linear' as const,
                            showMark: keys.length <= 62,
                            shape: 'circle' as const,
                            yAxisId: line.right ? 'right' : 'values',
                            valueFormatter: (value, { dataIndex }) =>
                                value === null
                                    ? null
                                    : (line.tooltip?.(value, dataIndex) ??
                                      (line.right ?? format)(value)),
                        }))}
                        grid={{ horizontal: true }}
                        sx={{ '& .MuiChartsGrid-line': { strokeOpacity: 0.35 } }}
                        hideLegend
                        slotProps={TOOLTIP_ABOVE}
                    />
                )}
            </CardContent>
        </Card>
    );
}

const PAYMENT_TIERS: Record<AdminPaidTier, string> = {
    BASIC: 'Basic',
    LECTURE: 'Lectures',
    GAME_REVIEW: 'Game Review',
};
const CONVERSION_WINDOWS: {
    label: string;
    color: string;
    count: (row: AdminFirstPaymentMetrics) => number | undefined;
}[] = [
    ...ADMIN_CONVERSION_DAYS.map((days, i) => ({
        label: `Within ${days} ${days === 1 ? 'day' : 'days'}`,
        color: ['#5b7cfa', '#4fc3a1', '#f5c451', '#ec6fa8'][i],
        count: (row: AdminFirstPaymentMetrics) => row.withinDays[days],
    })),
    ...ADMIN_CONVERSION_MONTHS.map((months, i) => ({
        label: months === 24 ? 'Within 2 years' : `Within ${months} months`,
        color: ['#f08a5d', '#b08bf0', '#3dbad7'][i],
        count: (row: AdminFirstPaymentMetrics) => row.withinMonths?.[months],
    })),
    {
        label: '2+ years',
        color: FREE_COLOR,
        count: (row) => row.withinMonths && row.count - row.withinMonths[24],
    },
];
type PaymentMetric = 'averageDays' | 'medianDays' | 'percentage';

export function FirstPaymentChart({
    months,
    builtAt,
}: {
    months?: AdminFirstPaymentMonth[];
    builtAt: string;
}) {
    const end = builtAt.slice(0, 7);
    const initialStart = new Date(`${end}-01T00:00:00Z`);
    initialStart.setUTCMonth(initialStart.getUTCMonth() - 11);
    const [from, setFrom] = useState(initialStart.toISOString().slice(0, 7));
    const [through, setThrough] = useState(end);
    const [tier, setTier] = useSetting<AdminPaidTier | 'all'>(
        'overview.FirstPaymentChart.tier',
        'all',
    );
    const [metric, setMetric] = useSetting<PaymentMetric>(
        'overview.FirstPaymentChart.metric',
        'averageDays',
    );
    const keys: string[] = [];
    const lower = months?.[0]?.month;
    const validRange = Boolean(from && through && from <= through && through <= end);
    if (lower && validRange) {
        const start = from < lower ? lower : from;
        const cursor = new Date(`${start}-01T00:00:00Z`);
        for (let month = start; month <= through; month = cursor.toISOString().slice(0, 7)) {
            keys.push(month);
            cursor.setUTCMonth(cursor.getUTCMonth() + 1);
        }
    }
    const byMonth = new Map(months?.map((month) => [month.month, month]));
    const rows = keys.map((key) => {
        const month = byMonth.get(key);
        return tier === 'all' ? month?.all : month?.tiers[tier];
    });
    const format = (value: number) =>
        metric === 'percentage' ? formatPercent(value) : `${oneDecimal(value)} days`;
    const precise = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: 6 });
    const lines: Line[] =
        metric === 'percentage'
            ? CONVERSION_WINDOWS.map(({ label, color, count }) => ({
                  key: label,
                  label,
                  color,
                  data: rows.map((row) => {
                      const converted = row && count(row);
                      return row && converted !== undefined ? share(converted, row.count) : null;
                  }),
                  tooltip: (value, index) => {
                      const row = rows[index];
                      const converted = row && count(row);
                      return row && converted !== undefined
                          ? `${precise(value)}% (${number(converted)} of ${number(row.count)} subscribers)`
                          : '';
                  },
              }))
            : [
                  {
                      key: metric,
                      label: metric === 'averageDays' ? 'Average' : 'Median',
                      color: tier === 'all' ? CONVERTED_COLOR : TIER_INFO[tier].color,
                      data: rows.map((row) => row?.[metric] ?? null),
                      tooltip: (value, index) =>
                          `${precise(value)} days (n = ${number(rows[index]?.count ?? 0)})`,
                  },
              ];

    return (
        <LineCard
            key={metric}
            title='Time to first paid subscription'
            subtitle='Time from account creation to first successful Stripe subscription payment, by payment month (UTC). The 2+ years series shows payments made after the two-year anniversary.'
            action={
                <Stack sx={{ gap: 1.5 }}>
                    <Stack direction='row' sx={{ flexWrap: 'wrap', gap: 1 }}>
                        <TextField
                            select
                            label='Subscription tier'
                            size='small'
                            value={tier}
                            onChange={(event) => setTier(event.target.value as typeof tier)}
                            sx={{ minWidth: 145 }}
                        >
                            <MenuItem value='all'>All tiers</MenuItem>
                            {ADMIN_PAID_TIERS.map((value) => (
                                <MenuItem key={value} value={value}>
                                    {PAYMENT_TIERS[value]}
                                </MenuItem>
                            ))}
                        </TextField>
                        <TextField
                            label='From month'
                            size='small'
                            type='month'
                            value={from}
                            onChange={(event) => setFrom(event.target.value)}
                            slotProps={{
                                inputLabel: { shrink: true },
                                htmlInput: { max: through || end },
                            }}
                        />
                        <TextField
                            label='Through month'
                            size='small'
                            type='month'
                            value={through}
                            onChange={(event) => setThrough(event.target.value)}
                            slotProps={{
                                inputLabel: { shrink: true },
                                htmlInput: { min: from, max: end },
                            }}
                        />
                    </Stack>
                    <ToggleButtonGroup
                        size='small'
                        exclusive
                        aria-label='First payment metric'
                        value={metric}
                        onChange={(_, value: PaymentMetric | null) => value && setMetric(value)}
                        sx={{ flexWrap: 'wrap' }}
                    >
                        <ToggleButton value='averageDays'>Average</ToggleButton>
                        <ToggleButton value='medianDays'>Median</ToggleButton>
                        <ToggleButton value='percentage'>Conversion percentages</ToggleButton>
                    </ToggleButtonGroup>
                </Stack>
            }
            emptyMessage={
                !months
                    ? 'First-payment data is unavailable for this snapshot.'
                    : !validRange
                      ? 'Select a valid month range.'
                      : !rows.some(Boolean)
                        ? 'No first payments match these filters.'
                        : undefined
            }
            keys={keys}
            grouping='month'
            format={format}
            maximum={metric === 'percentage' ? 100 : undefined}
            lines={lines}
            testId='admin-overview-first-payments'
        />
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
                Counted through {formatPeriodLong(builtAt.slice(0, 10), 'day')}; rebuilt every
                night. Days are in UTC.
            </Typography>
        </Stack>
    );
}

export function WebsiteTrafficChart({
    traffic,
    firstDay,
    buckets,
    grouping,
}: {
    traffic?: AdminWebsiteTraffic;
    firstDay: string;
    buckets: Buckets;
    grouping: Period;
}) {
    const [channel, setChannel] = useState('');
    const days = channel ? traffic?.channels[channel] : traffic?.all;
    const byDate = new Map(days?.map((row) => [row.date, row]));
    const first = Date.parse(`${firstDay}T00:00:00Z`);
    const starts = traffic?.all[0]?.date;
    const ends = traffic?.all.at(-1)?.date;
    const metrics = [
        { key: 'sessions', label: 'Sessions', color: '#5b7cfa' },
        { key: 'newUsers', label: 'New visitors', color: '#4fc3a1' },
        { key: 'checkoutStarts', label: 'Checkout starts', color: '#ec6fa8', right: number },
    ] as const;
    const lines: Line[] = metrics.map((metric) => {
        const data = buckets.spans.map(([from, through]) => {
            let total: number | null = null;
            for (let index = from; index <= through; index++) {
                const date = new Date(first + index * DAY_MS).toISOString().slice(0, 10);
                if (starts && ends && date >= starts && date <= ends) {
                    total = (total ?? 0) + (byDate.get(date)?.[metric.key] ?? 0);
                }
            }
            return total;
        });
        return {
            ...metric,
            data,
            headline: number(data.reduce<number>((total, value) => total + (value ?? 0), 0)),
        };
    });
    if (!traffic || !lines[0].data.some((value) => value !== null)) {
        return (
            <Alert severity='info' data-testid='admin-overview-website-visits'>
                {traffic
                    ? 'No dates with website traffic data in this range.'
                    : 'Website traffic is unavailable in this snapshot.'}
            </Alert>
        );
    }

    return (
        <LineCard
            title='Website visits'
            subtitle={`Google Analytics sessions and new visitors. Checkout starts use the right-hand scale.${traffic.timeZone ? ` Dates use ${traffic.timeZone}.` : ''} Data through ${ends}.`}
            action={
                <TextField
                    select
                    label='Traffic source'
                    size='small'
                    value={channel}
                    onChange={(event) => setChannel(event.target.value)}
                    sx={{ minWidth: 170 }}
                >
                    <MenuItem value=''>All traffic sources</MenuItem>
                    {Object.keys(traffic.channels)
                        .sort()
                        .map((source) => (
                            <MenuItem key={source} value={source}>
                                {source}
                            </MenuItem>
                        ))}
                </TextField>
            }
            keys={buckets.keys}
            grouping={grouping}
            lines={lines}
            axisLabel='Visits and new visitors'
            rightLabel='Checkout starts'
            format={number}
            whole
            testId='admin-overview-website-visits'
        />
    );
}

/**
 * The Overview tab: free sign-ups, paid sign-ups by tier, how active paid
 * members are, how many free members take up a plan, and a summary of the
 * free tier. One date range and one grouping apply to everything.
 */
export function Overview() {
    const [rangeIndex, setRangeIndex] = useSetting(
        'overview.Overview.rangeIndex',
        5,
        RANGES.map((_, i) => i),
    );
    const [grouping, setGrouping] = useSetting<Period>(
        'overview.Overview.grouping',
        RANGES[5].grouping,
    );
    const [activityMetric, setActivityMetric] = useSetting<'percent' | 'count'>(
        'overview.Overview.activityMetric',
        'percent',
    );
    const [cancelMetric, setCancelMetric] = useSetting<'percent' | 'count'>(
        'overview.Overview.cancelMetric',
        'count',
    );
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
    const cancellations = dashboard.paidCancellations;
    const revenue = dashboard.revenue;
    /** A daily count added up over the range, and over the same stretch before it. */
    const totals = (values: number[]) => ({
        current: sum(values.slice(from)),
        previous: previousFrom >= 0 ? sum(values.slice(previousFrom, from)) : undefined,
    });
    const unit = PERIOD_UNITS[grouping];
    const last = length - 1;

    const free = totals(dashboard.freeSignups);
    // Paid member activity is counted per period, so it is read by period key.
    const activity = dashboard.activity[grouping];
    const activityIndex = new Map(activity.keys.map((key, i) => [key, i]));
    const activityValue = (tier: AdminPaidTier, key: string) => {
        const i = activityIndex.get(key);
        if (i === undefined) return 0;
        const active = activity.active[tier][i];
        return activityMetric === 'count' ? active : share(active, activity.members[tier][i]);
    };
    /** Each period's cancellations as a share of the tier's paid members in that period. */
    const cancelRates = (tier: AdminPaidTier) => {
        const counts = perPeriod(cancellations?.[tier] ?? [], buckets);
        return keys.map((key, k) => {
            const i = activityIndex.get(key);
            return i === undefined ? 0 : share(counts[k], activity.members[tier][i]);
        });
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

    /** The share of free sign-ups who converted, in the range and in the stretch before it. */
    const conversionRate = {
        current: share(cohort.converted, cohort.signups),
        previous:
            previousFrom >= 0
                ? share(
                      sum(dashboard.freeConverted.slice(previousFrom, from)),
                      sum(dashboard.freeSignups.slice(previousFrom, from)),
                  )
                : undefined,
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

            <WebsiteTrafficChart
                traffic={dashboard.websiteTraffic}
                firstDay={dashboard.firstDay}
                buckets={buckets}
                grouping={grouping}
            />

            <LineCard
                title='Free sign-ups'
                axisLabel='Sign-ups'
                rightLabel='Conversion rate'
                subtitle={`New free accounts per ${unit}, and how many of them later converted to paid. The conversion rate uses the scale on the right.`}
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
                        note: <Change {...free} />,
                    },
                    {
                        key: 'converted',
                        label: 'Converted to paid',
                        color: CONVERTED_COLOR,
                        data: perPeriod(dashboard.freeConverted, buckets),
                        headline: number(cohort.converted),
                        note: <Change {...totals(dashboard.freeConverted)} />,
                    },
                    {
                        key: 'rate',
                        label: 'Conversion rate',
                        color: RATE_COLOR,
                        right: formatPercent,
                        data: buckets.spans.map(([a, b]) =>
                            share(
                                sum(dashboard.freeConverted.slice(a, b + 1)),
                                sum(dashboard.freeSignups.slice(a, b + 1)),
                            ),
                        ),
                        headline: formatPercent(conversionRate.current),
                        note: <RateChange {...conversionRate} />,
                    },
                ]}
                testId='admin-overview-free-signups'
            />

            <LineCard
                title='Paid sign-ups'
                axisLabel='Sign-ups'
                rightLabel='Revenue'
                subtitle={
                    revenue
                        ? `New paid subscriptions per ${unit}, by tier. Revenue is all Stripe revenue in the ${unit}, on the right-hand scale.`
                        : `New paid subscriptions per ${unit}, by tier.`
                }
                keys={keys}
                grouping={grouping}
                format={number}
                whole
                lines={[
                    ...ADMIN_PAID_TIERS.map((tier) => ({
                        key: tier,
                        ...TIER_INFO[tier],
                        data: perPeriod(dashboard.paidSignups[tier], buckets),
                        headline: number(sum(dashboard.paidSignups[tier].slice(from))),
                        note: <Change {...totals(dashboard.paidSignups[tier])} />,
                    })),
                    ...(revenue
                        ? [
                              {
                                  key: 'revenue',
                                  label: 'Revenue',
                                  color: REVENUE_COLOR,
                                  right: dollars,
                                  data: perPeriod(revenue, buckets),
                                  headline: dollars(sum(revenue.slice(from))),
                                  note: <Change {...totals(revenue)} format={dollars} />,
                              },
                          ]
                        : []),
                ]}
                testId='admin-overview-paid-signups'
            />

            <FirstPaymentChart months={dashboard.firstPayments} builtAt={dashboard.builtAt} />
            {cancellations && (
                <LineCard
                    title='Cancellations'
                    subtitle={
                        cancelMetric === 'count'
                            ? `Paid subscriptions that ended per ${unit}, by tier.`
                            : `Share of each tier's paid members whose subscription ended in the ${unit}.`
                    }
                    keys={keys}
                    grouping={grouping}
                    format={cancelMetric === 'count' ? number : (value) => formatPercent(value)}
                    whole={cancelMetric === 'count'}
                    lines={ADMIN_PAID_TIERS.map((tier) => {
                        if (cancelMetric === 'count') {
                            return {
                                key: tier,
                                ...TIER_INFO[tier],
                                data: perPeriod(cancellations[tier], buckets),
                                headline: number(sum(cancellations[tier].slice(from))),
                                note: <Change {...totals(cancellations[tier])} lowerIsBetter />,
                            };
                        }
                        const rates = cancelRates(tier);
                        return {
                            key: tier,
                            ...TIER_INFO[tier],
                            data: rates,
                            headline: formatPercent(rates[rates.length - 1] ?? 0),
                        };
                    })}
                    headline={
                        cancelMetric === 'percent' ? (
                            <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                                Latest {unit}:
                            </Typography>
                        ) : undefined
                    }
                    action={
                        <ToggleButtonGroup
                            size='small'
                            exclusive
                            value={cancelMetric}
                            onChange={(_, value: 'percent' | 'count' | null) =>
                                value && setCancelMetric(value)
                            }
                            data-testid='admin-overview-cancellations-metric'
                        >
                            <ToggleButton value='count'>Number</ToggleButton>
                            <ToggleButton value='percent'>% of tier</ToggleButton>
                        </ToggleButtonGroup>
                    }
                    testId='admin-overview-cancellations'
                />
            )}

            <LineCard
                title='Paid member activity'
                subtitle={
                    activityMetric === 'count'
                        ? `Paid members who logged training in the ${unit}, by tier.`
                        : `Share of each tier's members who logged training in the ${unit}.`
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
    const launched = (plan: AdminPlanAdoption) => formatPeriodLong(plan.firstDay, 'day');

    return (
        <LineCard
            title='Free member plan adoption'
            subtitle={`Free members who started each plan, out of those who signed up since it went live (custom plans ${launched(adoption.custom)}, Starter Plan ${launched(adoption.starter)}).`}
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
const TREND_COLORS = { up: 'success.main', down: 'error.main', flat: 'text.primary' };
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
    const [metric, setMetric] = useSetting<keyof typeof STARTER_METRICS>(
        'overview.StarterProgressCard.metric',
        'tasks',
    );
    const [group, setGroup] = useSetting<PlanGroup>('overview.StarterProgressCard.group', 'all');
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

    const trend = starterTrend(
        picked.free.tasks.map((n, i) => n + picked.paid.tasks[i]),
        picked.free.started.map((n, i) => n + picked.paid.started[i]),
    );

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

    const subtitle = {
        tasks: `Starter Plan tasks completed per ${unit}${inCohorts(group)}.`,
        percent: `Average share of the Starter Plan done${inCohorts(group)}. Members who have not started count as 0%.`,
        started: `Share of members${inCohorts(group)} who started the Starter Plan.`,
    }[metric];
    const notes = [`Members who joined since the launch, ${launch}.`];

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
                <>
                    {trend && (
                        <Box sx={{ width: 1 }} data-testid='admin-overview-starter-trend'>
                            <Typography
                                sx={{ fontWeight: 'bold', color: TREND_COLORS[trend.direction] }}
                            >
                                {trend.title}
                            </Typography>
                            <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                                {trend.detail}
                            </Typography>
                        </Box>
                    )}
                    <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                        {metric === 'tasks'
                            ? range.days === 0 || range.days >= length
                                ? 'Since the launch:'
                                : `In ${range.name}:`
                            : 'Now:'}
                    </Typography>
                </>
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
    const [metric, setMetric] = useSetting<keyof typeof CUSTOM_PLAN_METRICS>(
        'overview.CustomPlanUsageCard.metric',
        'plans',
    );
    const [group, setGroup] = useSetting<PlanGroup>('overview.CustomPlanUsageCard.group', 'all');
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
        subtitle = `Share of ${who} who have a custom plan.`;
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
                : `Free members${inCohorts(group)} making their first custom plan, per ${unit}.`;
    }
    const notes = [`Since the first plan, ${first}.`, 'Deleted plans are not counted.'];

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
