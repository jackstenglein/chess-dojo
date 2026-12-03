import { getAdminUsage } from '@/api/userApi';
import {
    ADMIN_SCORE_WINDOWS,
    AdminScorecard,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import {
    Alert,
    Card,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    ToggleButton,
    ToggleButtonGroup,
    Typography,
} from '@mui/material';
import { SparkLineChart } from '@mui/x-charts';
import { Fragment, useEffect, useState } from 'react';
import { formatHours, formatWeek, scoreChange } from './statsFormat';
import { number } from './StatsLayout';

interface Metric {
    key: string;
    label: string;
    /** What exactly is counted, shown under the label. */
    hint?: string;
    /** Shown indented under the metric above it. */
    sub?: boolean;
    /** A total at the end of the day, rather than something counted over the period. */
    level?: boolean;
    format?: (value: number) => string;
    /** Converts a daily value for the trend line. */
    scale?: (value: number) => number;
}

const hours = (minutes: number) => `${formatHours(minutes)} h`;

const GROUPS: { title: string; metrics: Metric[] }[] = [
    {
        title: 'Members',
        metrics: [
            { key: 'signups', label: 'New sign-ups' },
            { key: 'accounts', label: 'Total accounts', level: true },
            { key: 'paying', label: 'Paying subscribers', level: true },
        ],
    },
    {
        title: 'Training',
        metrics: [
            {
                key: 'activeMembers',
                label: 'Active members',
                hint: 'Logged progress on at least one task',
            },
            { key: 'activeFree', label: 'Free', sub: true },
            { key: 'activePaying', label: 'Paying', sub: true },
            { key: 'tasksCompleted', label: 'Tasks completed' },
            { key: 'minutes', label: 'Hours logged', format: hours, scale: (m) => m / 60 },
        ],
    },
    {
        title: 'Starter and custom plans',
        metrics: [
            {
                key: 'starterMembers',
                label: 'Members on the Starter Plan',
                hint: 'Marked at least one Starter Plan task done',
            },
            { key: 'customPlans', label: 'Custom plans made' },
        ],
    },
];

const WINDOW_LABELS = ['Yesterday', 'Last 7 days', 'Last 30 days'];
const BEFORE_LABELS = ['Day before', '7 days before', '30 days before'];

const DAY_MS = 24 * 60 * 60 * 1000;

/** Formats the days a window covers, e.g. "Dec 2" or "Nov 26 – Dec 2". */
function windowDates(endDay: string, days: number, windowsBack: number): string {
    const end = Date.parse(`${endDay}T00:00:00Z`) - windowsBack * days * DAY_MS;
    const day = (time: number) => formatWeek(new Date(time).toISOString().slice(0, 10));
    return days === 1 ? day(end) : `${day(end - (days - 1) * DAY_MS)} – ${day(end)}`;
}

const CHANGE_COLORS = {
    up: 'success.main',
    down: 'error.main',
    same: 'text.secondary',
    unknown: 'text.secondary',
} as const;

/**
 * The Overview tab: a handful of key metrics for yesterday, the last 7 days or
 * the last 30 days, each against the same number of days before.
 */
export function Overview({ accounts }: { accounts?: AdminScorecard }) {
    const [windowIndex, setWindowIndex] = useState(1);
    const [training, setTraining] = useState<AdminScorecard>();
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let current = true;
        getAdminUsage({ period: 'day', tier: 'all', cohort: '', window: '', only: 'scorecard' })
            .then((resp) => current && setTraining(resp.data.scorecard))
            .catch(() => current && setFailed(true));
        return () => {
            current = false;
        };
    }, []);

    if (!accounts) {
        return <Alert severity='info'>The key metrics are not available yet.</Alert>;
    }

    const days = ADMIN_SCORE_WINDOWS[windowIndex];
    const metrics = { ...accounts.metrics, ...training?.metrics };
    const series = { ...accounts.series, ...training?.series };

    return (
        <Stack spacing={2}>
            <Stack direction='row' sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
                <ToggleButtonGroup
                    size='small'
                    exclusive
                    value={windowIndex}
                    onChange={(_, value: number | null) => value !== null && setWindowIndex(value)}
                    data-testid='admin-overview-window'
                >
                    {WINDOW_LABELS.map((label, i) => (
                        <ToggleButton key={label} value={i}>
                            {label}
                        </ToggleButton>
                    ))}
                </ToggleButtonGroup>
                <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                    {windowDates(accounts.endDay, days, 0)} compared with{' '}
                    {windowDates(accounts.endDay, days, 1)}. Days are in UTC; today is left out
                    until it is over.
                </Typography>
            </Stack>

            {failed && <Alert severity='warning'>The training numbers could not be loaded.</Alert>}

            <TableContainer component={Card} variant='outlined'>
                <Table size='small' data-testid='admin-overview-table'>
                    <TableHead>
                        <TableRow>
                            <TableCell />
                            <TableCell align='right'>{WINDOW_LABELS[windowIndex]}</TableCell>
                            <TableCell align='right'>{BEFORE_LABELS[windowIndex]}</TableCell>
                            <TableCell align='right'>Change</TableCell>
                            <TableCell align='right'>Last 30 days</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {GROUPS.map((group) => (
                            <Fragment key={group.title}>
                                <TableRow>
                                    <TableCell
                                        colSpan={5}
                                        sx={{
                                            fontWeight: 'bold',
                                            color: 'text.secondary',
                                            bgcolor: 'action.hover',
                                        }}
                                    >
                                        {group.title}
                                    </TableCell>
                                </TableRow>
                                {group.metrics.map((metric) => {
                                    const value = metrics[metric.key]?.[windowIndex];
                                    const format = metric.format ?? number;
                                    const show = (v: number | null | undefined) =>
                                        v === null || v === undefined ? '–' : format(v);
                                    const change = scoreChange(
                                        value?.current,
                                        value?.previous,
                                        format,
                                    );
                                    const trend = (series[metric.key] ?? [])
                                        .filter((v): v is number => v !== null)
                                        .map(metric.scale ?? ((v) => v));
                                    return (
                                        <TableRow key={metric.key} hover>
                                            <TableCell sx={{ pl: metric.sub ? 5 : 2 }}>
                                                <Typography
                                                    variant='body2'
                                                    sx={{
                                                        color: metric.sub
                                                            ? 'text.secondary'
                                                            : undefined,
                                                    }}
                                                >
                                                    {metric.label}
                                                    {metric.level && ' (at end of day)'}
                                                </Typography>
                                                {metric.hint && (
                                                    <Typography
                                                        variant='caption'
                                                        sx={{ color: 'text.secondary' }}
                                                    >
                                                        {metric.hint}
                                                    </Typography>
                                                )}
                                            </TableCell>
                                            <TableCell
                                                align='right'
                                                sx={{ fontWeight: 'bold', fontSize: '1rem' }}
                                            >
                                                {show(value?.current)}
                                            </TableCell>
                                            <TableCell
                                                align='right'
                                                sx={{ color: 'text.secondary' }}
                                            >
                                                {show(value?.previous)}
                                            </TableCell>
                                            <TableCell
                                                align='right'
                                                sx={{
                                                    fontWeight: 'bold',
                                                    whiteSpace: 'nowrap',
                                                    color: CHANGE_COLORS[change.direction],
                                                }}
                                            >
                                                {change.text}
                                            </TableCell>
                                            <TableCell align='right' sx={{ width: 160, py: 0.5 }}>
                                                {trend.length > 1 && (
                                                    <SparkLineChart
                                                        data={trend}
                                                        height={32}
                                                        width={140}
                                                        showTooltip
                                                        showHighlight
                                                    />
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </Fragment>
                        ))}
                    </TableBody>
                </Table>
            </TableContainer>
            <Typography variant='caption' sx={{ color: 'text.secondary' }}>
                Totals come from a count saved every night since Nov 26, 2026, so a dash means there
                is no saved total from that far back yet. Training numbers are rebuilt nightly. Free
                and paying are what the account is now.
            </Typography>
        </Stack>
    );
}
