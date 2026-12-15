import { getAdminUsage } from '@/api/userApi';
import { dojoCohorts } from '@/database/user';
import {
    ADMIN_USAGE_OVERALL,
    AdminUsageGroupRow,
    AdminUsageMetrics,
    AdminUsageTaskRow,
    AdminUsageTier,
    GetAdminUsageResponse,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import {
    Alert,
    Card,
    CardContent,
    Grid,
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
    ToggleButton,
    ToggleButtonGroup,
    Typography,
} from '@mui/material';
import { BarChart, LineChart } from '@mui/x-charts';
import { ReactNode, useEffect, useState } from 'react';
import {
    formatHours,
    formatPercent,
    formatPeriod,
    formatPeriodLong,
    formatTaskName,
    percent,
    Period,
    PERIOD_UNITS,
    periodOf,
} from './statsFormat';
import { number, Section, Tile } from './StatsLayout';
import { GroupCharts, PeriodCharts, TaskChart } from './UsageCharts';

const TIER_LABELS: Record<AdminUsageTier, string> = {
    all: 'All members',
    free: 'Free',
    paying: 'Paying',
    churned: 'Canceled',
    complimentary: 'Complimentary',
};

/** What the period in progress is called. */
const CURRENT_LABELS: Record<Period, string> = {
    day: 'Today',
    week: 'This week so far',
    month: 'This month so far',
    year: 'This year so far',
};

const tierLabel = (tier: string) => TIER_LABELS[tier as AdminUsageTier] ?? tier;
const points = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 1 });
/** Hours per member who logged anything, or a dash without members. */
const hoursEach = (m: AdminUsageMetrics) =>
    m.members > 0 ? formatHours(m.minutes / m.members) : '–';

/**
 * The Training usage tab: how much members log on their training plan, by
 * period, kind of member, cohort, category and task.
 */
export function UsageStats({ period }: { period: Period }) {
    const [tier, setTier] = useState<AdminUsageTier>('all');
    const [cohort, setCohort] = useState('');
    const [window, setWindow] = useState<{ period: Period; key: string }>();
    const [now] = useState(() => new Date());
    const [usage, setUsage] = useState<GetAdminUsageResponse>();
    /** The request that last finished, and whether it failed. */
    const [settled, setSettled] = useState({ key: '', failed: false });

    // The tiles and breakdowns show the current day, week, month or year of the
    // grouping picked at the top of the page, until another one (or overall) is picked.
    const windowKey = window?.period === period ? window.key : periodOf(now, period);

    const requestKey = [period, tier, cohort, windowKey].join('|');
    const loading = settled.key !== requestKey;
    const error = !loading && settled.failed;

    useEffect(() => {
        let current = true;
        getAdminUsage({ period, tier, cohort, window: windowKey })
            .then((resp) => {
                if (!current) return;
                setUsage(resp.data);
                setSettled({ key: requestKey, failed: false });
            })
            .catch(() => {
                if (current) setSettled({ key: requestKey, failed: true });
            });
        return () => {
            current = false;
        };
    }, [period, tier, cohort, windowKey, requestKey]);

    const filters = (
        <Stack direction='row' sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
            <ToggleButtonGroup
                size='small'
                exclusive
                value={tier}
                onChange={(_, value: AdminUsageTier | null) => value && setTier(value)}
                data-testid='admin-usage-tier'
            >
                {Object.entries(TIER_LABELS).map(([value, label]) => (
                    <ToggleButton key={value} value={value}>
                        {label}
                    </ToggleButton>
                ))}
            </ToggleButtonGroup>
            <TextField
                select
                size='small'
                label='Cohort'
                value={cohort || 'all'}
                onChange={(e) => setCohort(e.target.value === 'all' ? '' : e.target.value)}
                sx={{ minWidth: 160 }}
                data-testid='admin-usage-cohort'
            >
                <MenuItem value='all'>All cohorts</MenuItem>
                {dojoCohorts.map((c) => (
                    <MenuItem key={c} value={c}>
                        {c}
                    </MenuItem>
                ))}
            </TextField>
        </Stack>
    );

    if (!usage) {
        return (
            <Stack spacing={2}>
                {filters}
                {error ? (
                    <Alert severity='error'>Could not load the usage stats.</Alert>
                ) : (
                    <LinearProgress />
                )}
            </Stack>
        );
    }

    if (!usage.builtAt) {
        return (
            <Alert severity='info'>
                The usage data has not been built yet. It is rebuilt from the timeline every night
                shortly after midnight UTC.
            </Alert>
        );
    }

    const unit = PERIOD_UNITS[period];
    // The response can be for the grouping picked before this one while the new one loads.
    const shown = usage.period;
    const label = (key: string) => formatPeriod(key, shown);
    const { periods, window: breakdown } = usage;
    const windowName = (key: string) => {
        if (key === ADMIN_USAGE_OVERALL) return 'Overall';
        const name = formatPeriodLong(key, shown);
        return key === periodOf(now, shown) ? `${CURRENT_LABELS[shown]} (${name})` : name;
    };
    const windowLabel = windowName(breakdown.key);
    const windowLower = windowLabel[0].toLowerCase() + windowLabel.slice(1);
    const scope = [tierLabel(usage.tier), usage.cohort || 'all cohorts', windowLower].join(' · ');
    const { total } = breakdown;

    const windowSelect = (
        <TextField
            select
            size='small'
            label='Showing'
            value={windowKey}
            onChange={(e) => setWindow({ period, key: e.target.value })}
            sx={{ minWidth: 220 }}
            data-testid='admin-usage-window'
        >
            <MenuItem value={ADMIN_USAGE_OVERALL}>Overall</MenuItem>
            {[...periods].reverse().map((p) => (
                <MenuItem key={p.key} value={p.key}>
                    {windowName(p.key)}
                </MenuItem>
            ))}
        </TextField>
    );

    return (
        <>
            <Stack spacing={1}>
                {filters}
                <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                    From every progress update on the training plan since{' '}
                    {formatPeriod(usage.firstDay, 'day', true)}, rebuilt nightly (counted through{' '}
                    {formatPeriod(usage.builtAt.slice(0, 10), 'day', true)}). Members are counted by
                    what their account is now, so progress a member logged while free counts as
                    paying once they subscribe. Days are in UTC.
                </Typography>
                {loading && <LinearProgress />}
                {error && <Alert severity='error'>Could not load the usage stats.</Alert>}
            </Stack>

            <Section
                title={`Usage: ${windowLabel}`}
                subtitle='Active members logged progress at least once; each counts once however often they log. Tasks completed are the times a task was taken to its full count.'
                action={windowSelect}
            >
                <Grid container spacing={2}>
                    <Tile
                        label='Active members'
                        value={number(total.all.members)}
                        detail={`${number(total.dojo.members)} on Dojo tasks · ${number(total.custom.members)} on custom tasks`}
                    />
                    <Tile
                        label='Progress updates'
                        value={number(total.all.updates)}
                        detail={`${number(total.dojo.updates)} Dojo · ${number(total.custom.updates)} custom`}
                    />
                    <Tile
                        label='Tasks completed'
                        value={number(total.all.completed)}
                        detail={`${number(total.dojo.completed)} Dojo · ${number(total.custom.completed)} custom`}
                    />
                    <Tile
                        label='Hours logged'
                        value={formatHours(total.all.minutes)}
                        detail={`${formatHours(total.dojo.minutes)} Dojo · ${formatHours(total.custom.minutes)} custom · ${hoursEach(total.all)} per member`}
                    />
                    <Tile
                        label='Dojo points earned'
                        value={points(total.all.points)}
                        detail={
                            total.all.members > 0
                                ? `${points(total.all.points / total.all.members)} per member`
                                : undefined
                        }
                    />
                </Grid>
            </Section>

            <Section
                title={`Usage by ${unit}`}
                subtitle={`${tierLabel(usage.tier)} · ${usage.cohort || 'all cohorts'}. Click a row to show that ${unit} above and in the breakdowns below; pick Overall for all time.${shown === 'day' || shown === 'week' ? ` Only the last ${periods.length} ${unit}s are kept here.` : ''}`}
            >
                <Grid container spacing={2}>
                    <Grid size={{ xs: 12, lg: 6 }}>
                        <Card variant='outlined'>
                            <CardContent>
                                <Typography variant='subtitle2'>Hours logged</Typography>
                                <BarChart
                                    height={280}
                                    xAxis={[
                                        {
                                            data: periods.map((p) => p.key),
                                            scaleType: 'band',
                                            valueFormatter: label,
                                        },
                                    ]}
                                    series={[
                                        {
                                            data: periods.map((p) => p.dojo.minutes / 60),
                                            label: 'Dojo tasks',
                                            stack: 'hours',
                                            valueFormatter: (v) => formatHours((v ?? 0) * 60),
                                        },
                                        {
                                            data: periods.map((p) => p.custom.minutes / 60),
                                            label: 'Custom tasks',
                                            stack: 'hours',
                                            valueFormatter: (v) => formatHours((v ?? 0) * 60),
                                        },
                                    ]}
                                />
                            </CardContent>
                        </Card>
                    </Grid>
                    <Grid size={{ xs: 12, lg: 6 }}>
                        <Card variant='outlined'>
                            <CardContent>
                                <Typography variant='subtitle2'>Active members</Typography>
                                <LineChart
                                    height={280}
                                    xAxis={[
                                        {
                                            data: periods.map((p) => p.key),
                                            scaleType: 'point',
                                            valueFormatter: label,
                                        },
                                    ]}
                                    series={[
                                        {
                                            data: periods.map((p) => p.all.members),
                                            label: 'Any task',
                                            showMark: false,
                                            curve: 'linear',
                                        },
                                        {
                                            data: periods.map((p) => p.dojo.members),
                                            label: 'Dojo tasks',
                                            showMark: false,
                                            curve: 'linear',
                                        },
                                        {
                                            data: periods.map((p) => p.custom.members),
                                            label: 'Custom tasks',
                                            showMark: false,
                                            curve: 'linear',
                                        },
                                    ]}
                                />
                            </CardContent>
                        </Card>
                    </Grid>
                    <PeriodCharts periods={periods} label={label} />
                </Grid>
                <SplitTable
                    title={unit[0].toUpperCase() + unit.slice(1)}
                    rows={[...periods].reverse().map((p) => ({
                        ...p,
                        name: p.key,
                        label: formatPeriodLong(p.key, shown),
                    }))}
                    selected={breakdown.key}
                    onSelect={(key) =>
                        setWindow({
                            period,
                            key: key === windowKey ? ADMIN_USAGE_OVERALL : key,
                        })
                    }
                    maxHeight={520}
                />
            </Section>

            <Section
                title='Free and paying members'
                subtitle={`${usage.cohort || 'All cohorts'} · ${windowLower}. Every kind of member, whichever is picked above.`}
            >
                <GroupCharts rows={breakdown.tiers} name={(row) => tierLabel(row.name)} />
                <SplitTable
                    title='Members'
                    rows={breakdown.tiers.map((t) => ({ ...t, label: tierLabel(t.name) }))}
                />
            </Section>

            <Section title='By category' subtitle={`${scope}. Most hours first.`}>
                <GroupCharts rows={breakdown.categories} />
                <SplitTable title='Category' rows={breakdown.categories} />
            </Section>

            <Section
                title='By cohort'
                subtitle={`${tierLabel(usage.tier)} · ${windowLower}. The cohort the progress was logged in; every cohort, whichever is picked above.`}
            >
                {breakdown.cohorts.some((c) => c.all.updates > 0) && (
                    <Card variant='outlined'>
                        <CardContent>
                            <BarChart
                                height={300}
                                xAxis={[
                                    {
                                        data: breakdown.cohorts.map((c) => c.name),
                                        scaleType: 'band',
                                        tickLabelStyle: { angle: -45, textAnchor: 'end' },
                                        height: 80,
                                    },
                                ]}
                                yAxis={[{ width: 60 }]}
                                series={[
                                    {
                                        data: breakdown.cohorts.map((c) => c.dojo.minutes / 60),
                                        label: 'Dojo task hours',
                                        stack: 'hours',
                                        valueFormatter: (v) => formatHours((v ?? 0) * 60),
                                    },
                                    {
                                        data: breakdown.cohorts.map((c) => c.custom.minutes / 60),
                                        label: 'Custom task hours',
                                        stack: 'hours',
                                        valueFormatter: (v) => formatHours((v ?? 0) * 60),
                                    },
                                ]}
                            />
                        </CardContent>
                    </Card>
                )}
                <SplitTable title='Cohort' rows={breakdown.cohorts} maxHeight={520} />
            </Section>

            <Section
                title='Most popular tasks'
                subtitle={`${scope}. Dojo tasks by how many members logged them. ${number(breakdown.dojoTasksUsed)} of ${number(breakdown.dojoTasks)} current tasks were logged (${formatPercent(percent(breakdown.dojoTasksUsed, breakdown.dojoTasks))}).`}
            >
                <TaskChart tasks={breakdown.topTasks} />
                <TaskTable tasks={breakdown.topTasks} members={total.all.members} />
            </Section>

            <Section
                title='Least popular tasks'
                subtitle={`${scope}. Current Dojo tasks${usage.cohort ? ' open to this cohort' : ''}, fewest members first, including tasks nobody logged.`}
            >
                <TaskTable tasks={breakdown.bottomTasks} members={total.all.members} />
            </Section>

            <Section
                title='Most popular custom tasks'
                subtitle={`${scope}. Members’ own tasks, grouped by name and category.`}
            >
                <TaskChart tasks={breakdown.topCustomTasks} />
                <TaskTable tasks={breakdown.topCustomTasks} members={total.all.members} />
            </Section>
        </>
    );
}

/** A table of activity per group, with custom tasks counted apart. */
function SplitTable({
    title,
    rows,
    selected,
    onSelect,
    maxHeight,
}: {
    title: string;
    rows: (AdminUsageGroupRow & { label?: string })[];
    /** The name of the highlighted row. */
    selected?: string;
    onSelect?: (name: string) => void;
    maxHeight?: number;
}) {
    const head = (children: ReactNode, group?: boolean) => (
        <TableCell align='right' sx={group ? { borderLeft: 1, borderColor: 'divider' } : undefined}>
            {children}
        </TableCell>
    );
    return (
        <TableContainer component={Card} variant='outlined' sx={{ maxHeight }}>
            <Table size='small' stickyHeader>
                <TableHead>
                    <TableRow>
                        <TableCell>{title}</TableCell>
                        {head('Active members')}
                        {head('Progress updates')}
                        {head('Tasks completed')}
                        {head('Hours')}
                        {head('Hours per member')}
                        {head('Dojo points')}
                        {head('Custom: members', true)}
                        {head('Custom: updates')}
                        {head('Custom: completed')}
                        {head('Custom: hours')}
                    </TableRow>
                </TableHead>
                <TableBody>
                    {rows.length === 0 && (
                        <TableRow>
                            <TableCell colSpan={11} sx={{ color: 'text.secondary' }}>
                                Nothing logged
                            </TableCell>
                        </TableRow>
                    )}
                    {rows.map((row) => (
                        <TableRow
                            key={row.name}
                            hover
                            selected={selected === row.name}
                            onClick={onSelect && (() => onSelect(row.name))}
                            sx={onSelect ? { cursor: 'pointer' } : undefined}
                        >
                            <TableCell sx={{ whiteSpace: 'nowrap' }}>
                                {row.label ?? row.name}
                            </TableCell>
                            <TableCell align='right'>{number(row.all.members)}</TableCell>
                            <TableCell align='right'>{number(row.all.updates)}</TableCell>
                            <TableCell align='right'>{number(row.all.completed)}</TableCell>
                            <TableCell align='right'>{formatHours(row.all.minutes)}</TableCell>
                            <TableCell align='right'>{hoursEach(row.all)}</TableCell>
                            <TableCell align='right'>{points(row.all.points)}</TableCell>
                            <TableCell
                                align='right'
                                sx={{ borderLeft: 1, borderLeftColor: 'divider' }}
                            >
                                {number(row.custom.members)}
                            </TableCell>
                            <TableCell align='right'>{number(row.custom.updates)}</TableCell>
                            <TableCell align='right'>{number(row.custom.completed)}</TableCell>
                            <TableCell align='right'>{formatHours(row.custom.minutes)}</TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </TableContainer>
    );
}

/** A ranked table of tasks. */
function TaskTable({
    tasks,
    members,
}: {
    tasks: AdminUsageTaskRow[];
    /** The members who logged anything, which the share is a percentage of. */
    members: number;
}) {
    return (
        <TableContainer component={Card} variant='outlined' sx={{ maxHeight: 520 }}>
            <Table size='small' stickyHeader>
                <TableHead>
                    <TableRow>
                        <TableCell>#</TableCell>
                        <TableCell>Task</TableCell>
                        <TableCell>Category</TableCell>
                        <TableCell align='right'>Members</TableCell>
                        <TableCell align='right'>Share of active members</TableCell>
                        <TableCell align='right'>Progress updates</TableCell>
                        <TableCell align='right'>Times completed</TableCell>
                        <TableCell align='right'>Hours</TableCell>
                        <TableCell align='right'>Dojo points</TableCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    {tasks.length === 0 && (
                        <TableRow>
                            <TableCell colSpan={9} sx={{ color: 'text.secondary' }}>
                                Nothing logged
                            </TableCell>
                        </TableRow>
                    )}
                    {tasks.map((task, i) => (
                        <TableRow key={task.id} hover>
                            <TableCell>{i + 1}</TableCell>
                            <TableCell>{formatTaskName(task.name)}</TableCell>
                            <TableCell>{task.category}</TableCell>
                            <TableCell align='right'>{number(task.members)}</TableCell>
                            <TableCell align='right'>
                                {formatPercent(percent(task.members, members))}
                            </TableCell>
                            <TableCell align='right'>{number(task.updates)}</TableCell>
                            <TableCell align='right'>{number(task.completed)}</TableCell>
                            <TableCell align='right'>{formatHours(task.minutes)}</TableCell>
                            <TableCell align='right'>{points(task.points)}</TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </TableContainer>
    );
}
