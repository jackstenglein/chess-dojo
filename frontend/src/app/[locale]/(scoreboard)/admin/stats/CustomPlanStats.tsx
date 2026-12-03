import {
    AdminStatsCustomPlanGroup,
    AdminStatsCustomPlans,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import {
    Alert,
    Card,
    Grid,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
} from '@mui/material';
import { BarChart } from '@mui/x-charts';
import {
    customPlanRows,
    formatPercent,
    formatPeriod,
    formatTaskName,
    percent,
    Period,
    PERIOD_UNITS,
} from './statsFormat';
import { number, Section, Tile } from './StatsLayout';
import { ChartCard } from './UsageCharts';

const SIZE_LABELS = ['0', '1–3', '4–6', '7–10', '11–15', '16+'];

const average = (sum: number, count: number) =>
    count > 0 ? (sum / count).toLocaleString('en-US', { maximumFractionDigits: 1 }) : '–';
const withPercent = (count: number, whole: number) =>
    `${number(count)} (${formatPercent(percent(count, whole))})`;

/** The rows comparing the plans of each kind of member. */
const GROUP_ROWS: { label: string; value: (g: AdminStatsCustomPlanGroup) => string }[] = [
    { label: 'Members with a custom plan', value: (g) => number(g.members) },
    { label: 'Custom plans', value: (g) => number(g.plans) },
    { label: 'Plans per member', value: (g) => average(g.plans, g.members) },
    { label: 'Training on a custom plan now', value: (g) => withPercent(g.usingPlan, g.members) },
    { label: 'Active in the last 30 days', value: (g) => withPercent(g.active30, g.members) },
    { label: 'Buckets per plan', value: (g) => average(g.buckets, g.plans) },
    { label: 'Tasks per plan', value: (g) => average(g.tasks, g.plans) },
    { label: 'Tasks from the Dojo program', value: (g) => withPercent(g.dojoTasks, g.tasks) },
    { label: 'Tasks members wrote', value: (g) => withPercent(g.customTasks, g.tasks) },
];

/**
 * The Custom plans view: how many members made a custom training plan, whether
 * they train on it, what they put in it and when the plans were made.
 */
export function CustomPlanStats({
    stats,
    period,
    now,
}: {
    stats?: AdminStatsCustomPlans;
    period: Period;
    now: Date;
}) {
    if (!stats) {
        return <Alert severity='info'>The custom plan stats are not available yet.</Alert>;
    }

    const { all, free, paying, sizes, buckets, topTasks } = stats;
    const groups = [all, free, paying];
    const rows = customPlanRows(stats.created, period, now);

    return (
        <>
            <Section
                title='Custom plans'
                subtitle='Custom training plans saved on accounts now, by what the account is now. A deleted plan is not counted. Custom plans are for free members: a member who subscribes keeps their plans but trains on the Dojo plan.'
            >
                <Grid container spacing={2}>
                    <Tile
                        label='Members with a plan'
                        value={number(all.members)}
                        detail={`${number(free.members)} free · ${number(paying.members)} paying now`}
                    />
                    <Tile
                        label='Custom plans'
                        value={number(all.plans)}
                        detail={`${average(all.plans, all.members)} per member`}
                    />
                    <Tile
                        label='Training on one now'
                        value={number(all.usingPlan)}
                        detail={`${formatPercent(percent(all.usingPlan, all.members))} of members with a plan`}
                    />
                    <Tile
                        label='Active in the last 30 days'
                        value={number(all.active30)}
                        detail={`${formatPercent(percent(all.active30, all.members))} of members with a plan`}
                    />
                    <Tile
                        label='Tasks per plan'
                        value={average(all.tasks, all.plans)}
                        detail={`${formatPercent(percent(all.customTasks, all.tasks))} written by the member`}
                    />
                </Grid>
                <TableContainer component={Card} variant='outlined'>
                    <Table size='small'>
                        <TableHead>
                            <TableRow>
                                <TableCell />
                                <TableCell align='right'>All members</TableCell>
                                <TableCell align='right'>Free</TableCell>
                                <TableCell align='right'>Paying now</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {GROUP_ROWS.map((row) => (
                                <TableRow key={row.label} hover>
                                    <TableCell>{row.label}</TableCell>
                                    {groups.map((group, i) => (
                                        <TableCell key={i} align='right'>
                                            {row.value(group)}
                                        </TableCell>
                                    ))}
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            </Section>

            <Section
                title={`Custom plans made by ${PERIOD_UNITS[period]}`}
                subtitle='When the plans that exist now were made (UTC). New members are those making their first plan.'
            >
                <Grid container spacing={2}>
                    <ChartCard title='Plans made'>
                        <BarChart
                            height={300}
                            xAxis={[
                                {
                                    data: rows.map((row) => formatPeriod(row.key, period)),
                                    scaleType: 'band',
                                },
                            ]}
                            series={[
                                {
                                    data: rows.map((row) => row.members),
                                    label: 'First plan of a member',
                                    stack: 'plans',
                                },
                                {
                                    data: rows.map((row) => row.plans - row.members),
                                    label: 'Further plans',
                                    stack: 'plans',
                                },
                            ]}
                        />
                    </ChartCard>
                    <ChartCard title='Plans by number of tasks'>
                        <BarChart
                            height={300}
                            xAxis={[{ data: SIZE_LABELS, scaleType: 'band', label: 'Tasks' }]}
                            series={[{ data: sizes, label: 'Plans' }]}
                        />
                    </ChartCard>
                </Grid>
            </Section>

            <Section
                title='What members put in their plans'
                subtitle='Left: buckets by the Dojo category they stand for; a bucket with its own name counts as an own bucket. Right: the Dojo tasks in the most plans.'
            >
                <Grid container spacing={2}>
                    <ChartCard title='Tasks by bucket'>
                        <BarChart
                            height={320}
                            layout='horizontal'
                            yAxis={[
                                {
                                    data: buckets.map((bucket) => bucket.name),
                                    scaleType: 'band',
                                    width: 150,
                                },
                            ]}
                            series={[
                                { data: buckets.map((bucket) => bucket.tasks), label: 'Tasks' },
                                { data: buckets.map((bucket) => bucket.buckets), label: 'Buckets' },
                            ]}
                        />
                    </ChartCard>
                    <Grid size={{ xs: 12, lg: 6 }}>
                        <TableContainer component={Card} variant='outlined' sx={{ maxHeight: 400 }}>
                            <Table size='small' stickyHeader>
                                <TableHead>
                                    <TableRow>
                                        <TableCell>Dojo task</TableCell>
                                        <TableCell>Category</TableCell>
                                        <TableCell align='right'>Plans</TableCell>
                                        <TableCell align='right'>Members</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {topTasks.length === 0 && (
                                        <TableRow>
                                            <TableCell colSpan={4} sx={{ color: 'text.secondary' }}>
                                                No Dojo tasks in custom plans yet
                                            </TableCell>
                                        </TableRow>
                                    )}
                                    {topTasks.map((task) => (
                                        <TableRow key={`${task.category}:${task.name}`} hover>
                                            <TableCell>{formatTaskName(task.name)}</TableCell>
                                            <TableCell>{task.category}</TableCell>
                                            <TableCell align='right'>
                                                {number(task.plans)}
                                            </TableCell>
                                            <TableCell align='right'>
                                                {number(task.members)}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    </Grid>
                </Grid>
            </Section>
        </>
    );
}
