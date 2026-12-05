import {
    AdminStatsStarter,
    AdminStatsStarterGroup,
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
import { ReactNode } from 'react';
import { formatHours, formatPercent, percent } from './statsFormat';
import { number, Section, Tile } from './StatsLayout';
import { ChartCard } from './UsageCharts';

const DISTRIBUTION_LABELS = ['0%', '1–24%', '25–49%', '50–74%', '75–99%', '100%'];

const average = (sum: number, count: number) => (count > 0 ? sum / count : null);
const decimal = (value: number | null) =>
    value === null ? '–' : value.toLocaleString('en-US', { maximumFractionDigits: 1 });
const withPercent = (count: number, whole: number) =>
    `${number(count)} (${formatPercent(percent(count, whole))})`;

/** The rows comparing how far each kind of member got. */
const GROUP_ROWS: { label: string; value: (g: AdminStatsStarterGroup) => string }[] = [
    { label: 'Started the Starter Plan', value: (g) => number(g.started) },
    { label: 'Finished or skipped it', value: (g) => withPercent(g.finished, g.started) },
    {
        label: 'Completed every task',
        value: (g) => withPercent(g.completed, g.started),
    },
    {
        label: 'Left it with tasks undone',
        value: (g) => withPercent(g.finished - g.completed, g.started),
    },
    { label: 'Still on it', value: (g) => withPercent(g.started - g.finished, g.started) },
    {
        label: 'Average completion',
        value: (g) => formatPercent(average(g.percentSum, g.started)),
    },
    {
        label: 'Average tasks done',
        value: (g) =>
            `${decimal(average(g.tasksDone, g.started))} of ${decimal(average(g.tasksTotal, g.started))}`,
    },
    { label: 'Hours logged on it', value: (g) => formatHours(g.minutes) },
    {
        label: 'Hours per member',
        value: (g) => (g.started > 0 ? formatHours(g.minutes / g.started) : '–'),
    },
];

/**
 * The Starter Plan tab: how many members began, finished and completed the
 * Dojo Starter Plan, how much of it they did, and where they stop.
 */
export function StarterStats({
    starter,
    weekly,
}: {
    starter?: AdminStatsStarter;
    /** The chart of Starter Plan activity by week. */
    weekly?: ReactNode;
}) {
    if (!starter) {
        return <Alert severity='info'>The Starter Plan stats are not available yet.</Alert>;
    }

    const { all, free, paying, steps } = starter;
    const groups = [all, free, paying];

    return (
        <>
            <Section
                title='Dojo Starter Plan'
                subtitle='Members who began the Starter Plan since it went live for new sign-ups on Dec 2, 2026 (joined, or marked a starter task done, from then on), by what their account is now. A task counts as done if it was marked done on the Starter Plan or the member already had progress on it. The Dojo Rush step is not counted, since runs are not saved on the account.'
            >
                <Grid container spacing={2}>
                    <Tile
                        label='Started'
                        value={number(all.started)}
                        detail={`${number(free.started)} free · ${number(paying.started)} paying`}
                    />
                    <Tile
                        label='Completed every task'
                        value={number(all.completed)}
                        detail={`${formatPercent(percent(all.completed, all.started))} of those who started`}
                    />
                    <Tile
                        label='Left it with tasks undone'
                        value={number(all.finished - all.completed)}
                        detail='Skipped the rest, or finished without a task'
                    />
                    <Tile
                        label='Still on it'
                        value={number(all.started - all.finished)}
                        detail={`${formatPercent(percent(all.started - all.finished, all.started))} of those who started`}
                    />
                    <Tile
                        label='Average completion'
                        value={formatPercent(average(all.percentSum, all.started))}
                        detail={`${decimal(average(all.tasksDone, all.started))} of ${decimal(average(all.tasksTotal, all.started))} tasks on average`}
                    />
                </Grid>
                <TableContainer component={Card} variant='outlined'>
                    <Table size='small'>
                        <TableHead>
                            <TableRow>
                                <TableCell />
                                <TableCell align='right'>All members</TableCell>
                                <TableCell align='right'>Free</TableCell>
                                <TableCell align='right'>Paying</TableCell>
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
                title='How much of it members do'
                subtitle='Left: members by the share of their Starter Plan tasks done. Right: the share of members who did each step, in plan order.'
            >
                <Grid container spacing={2}>
                    <ChartCard title='Members by completion'>
                        <BarChart
                            height={300}
                            xAxis={[{ data: DISTRIBUTION_LABELS, scaleType: 'band' }]}
                            series={[
                                { data: free.distribution, label: 'Free', stack: 'members' },
                                { data: paying.distribution, label: 'Paying', stack: 'members' },
                                {
                                    data: all.distribution.map(
                                        (count, i) =>
                                            count - free.distribution[i] - paying.distribution[i],
                                    ),
                                    label: 'Canceled or complimentary',
                                    stack: 'members',
                                },
                            ]}
                        />
                    </ChartCard>
                    <ChartCard title='Members who did each step'>
                        <BarChart
                            height={300}
                            layout='horizontal'
                            xAxis={[{ min: 0, max: 100, valueFormatter: (v: number) => `${v}%` }]}
                            yAxis={[
                                {
                                    data: steps.map((step) => step.name),
                                    scaleType: 'band',
                                    width: 250,
                                },
                            ]}
                            series={[
                                {
                                    data: steps.map((step) => percent(step.done, step.members)),
                                    label: 'All members',
                                    valueFormatter: formatPercent,
                                },
                                {
                                    data: steps.map((step) =>
                                        percent(step.freeDone, step.freeMembers),
                                    ),
                                    label: 'Free',
                                    valueFormatter: formatPercent,
                                },
                            ]}
                        />
                    </ChartCard>
                </Grid>
                <TableContainer component={Card} variant='outlined'>
                    <Table size='small'>
                        <TableHead>
                            <TableRow>
                                <TableCell>Step</TableCell>
                                <TableCell align='right'>Members with it on their plan</TableCell>
                                <TableCell align='right'>Did it</TableCell>
                                <TableCell align='right'>Free members with it</TableCell>
                                <TableCell align='right'>Free who did it</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {steps.length === 0 && (
                                <TableRow>
                                    <TableCell colSpan={5} sx={{ color: 'text.secondary' }}>
                                        Nobody has started the Starter Plan
                                    </TableCell>
                                </TableRow>
                            )}
                            {steps.map((step) => (
                                <TableRow key={step.name} hover>
                                    <TableCell>{step.name}</TableCell>
                                    <TableCell align='right'>{number(step.members)}</TableCell>
                                    <TableCell align='right'>
                                        {withPercent(step.done, step.members)}
                                    </TableCell>
                                    <TableCell align='right'>{number(step.freeMembers)}</TableCell>
                                    <TableCell align='right'>
                                        {withPercent(step.freeDone, step.freeMembers)}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            </Section>

            {weekly}
        </>
    );
}
