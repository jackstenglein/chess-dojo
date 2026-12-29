import { dojoCohorts } from '@/database/user';
import {
    ADMIN_USAGE_OVERALL,
    AdminUsagePeriodRow,
    AdminUsageTaskRow,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import { Alert, Grid, LinearProgress, MenuItem, Stack, TextField } from '@mui/material';
import { useState } from 'react';
import {
    formatHours,
    formatMonth,
    formatPercent,
    formatTaskName,
    PERIOD_UNITS,
    periodKeys,
} from './statsFormat';
import { number, Section } from './StatsLayout';
import { RankCard, RankRow, TrendCard } from './TrendCard';
import {
    lastFullDay,
    rangeName,
    SERIES_COLORS,
    shareOf,
    sum,
    trendOf,
    TrendRange,
    trendWindow,
    Who,
} from './trends';
import { useAdminUsage } from './useAdminUsage';

const hours = (minutes: number) => number(Math.round(minutes / 60));

/** One period of training: minutes by category, and Dojo tasks against members' own. */
interface TrainingRow {
    key: string;
    dojo: number;
    custom: number;
    customMembers: number;
    categories: Record<string, number>;
}

/** Returns the training of the kind of member asked for: free is everyone who does not pay. */
export function trainingRows(
    all: AdminUsagePeriodRow[],
    paying: AdminUsagePeriodRow[],
    who: Who,
): TrainingRow[] {
    const paid = new Map(paying.map((row) => [row.key, row]));
    return all.map((row) => {
        const pays = paid.get(row.key);
        const pick = (value: (row: AdminUsagePeriodRow) => number) => {
            const mine = pays ? value(pays) : 0;
            if (who === 'paid') return mine;
            return who === 'free' ? Math.max(0, value(row) - mine) : value(row);
        };
        return {
            key: row.key,
            dojo: pick((r) => r.dojo.minutes),
            custom: pick((r) => r.custom.minutes),
            customMembers: pick((r) => r.custom.members),
            categories: Object.fromEntries(
                Object.keys(row.categories ?? {}).map((name) => [
                    name,
                    pick((r) => r.categories?.[name] ?? 0),
                ]),
            ),
        };
    });
}

/** The Training view: what members spend their time on. */
export function TrainingStats({ range, who }: { range: TrendRange; who: Who }) {
    const [cohort, setCohort] = useState('');
    const [now] = useState(() => new Date());
    const months = periodKeys('month', 12, now).reverse();
    const [month, setMonth] = useState(months[0]);

    const all = useAdminUsage({ period: range.period, window: 'all', cohort });
    const paying = useAdminUsage({ period: range.period, window: 'all', cohort, tier: 'paying' });
    const tasks = useAdminUsage({
        period: 'month',
        window: month,
        cohort,
        tier: who === 'everyone' ? 'all' : who === 'paid' ? 'paying' : 'free',
    });

    const window =
        all.data?.builtAt && paying.data
            ? trendWindow(
                  trainingRows(all.data.periods, paying.data.periods, who),
                  range,
                  lastFullDay(all.data.builtAt),
              )
            : undefined;
    const shared = window && {
        keys: window.rows.map((row) => row.key),
        period: range.period,
        than: `the ${range.count} ${PERIOD_UNITS[range.period]}s before`,
        unit: `hours ${rangeName(range)}`,
        format: (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: 1 }),
    };
    const total = (value: (row: TrainingRow) => number) => ({
        value: sum((window?.rows ?? []).map(value)),
        before: window?.before && sum(window.before.map(value)),
    });

    const names = new Set(window?.rows.flatMap((row) => Object.keys(row.categories)));
    const categories = [...names]
        .map((name) => ({ name, ...total((row) => row.categories[name] ?? 0) }))
        .filter((category) => category.value > 0)
        .sort((a, b) => b.value - a.value);
    const everything = total((row) => row.dojo + row.custom);

    const breakdown = tasks.data?.window;
    const active = breakdown?.total.all.members ?? 0;
    const taskRows = (list: AdminUsageTaskRow[]): RankRow[] =>
        list.map((task) => ({
            label: formatTaskName(task.name),
            value: task.members,
            text: `${number(task.members)} ${task.members === 1 ? 'member' : 'members'}`,
            detail: `${task.category} · ${formatPercent(shareOf(task.members, active))} of active members · ${formatHours(task.minutes)} hours · completed ${number(task.completed)} times`,
        }));

    return (
        <>
            <TextField
                select
                size='small'
                label='Cohort'
                value={cohort || 'all'}
                onChange={(e) => setCohort(e.target.value === 'all' ? '' : e.target.value)}
                sx={{ width: 180 }}
                data-testid='admin-usage-cohort'
            >
                <MenuItem value='all'>All cohorts</MenuItem>
                {dojoCohorts.map((c) => (
                    <MenuItem key={c} value={c}>
                        {c}
                    </MenuItem>
                ))}
            </TextField>
            {(all.loading || paying.loading) && <LinearProgress />}
            {(all.failed || paying.failed) && (
                <Alert severity='error'>Could not load the training activity.</Alert>
            )}
            {window && shared && (
                <Grid container spacing={2}>
                    <TrendCard
                        {...shared}
                        large
                        title='Hours trained'
                        value={hours(everything.value)}
                        trend={trendOf(everything.value, everything.before)}
                        series={[
                            {
                                label: 'Dojo tasks',
                                color: SERIES_COLORS[0],
                                data: window.rows.map((row) => row.dojo / 60),
                            },
                            {
                                label: 'Members’ own tasks',
                                color: SERIES_COLORS[1],
                                data: window.rows.map((row) => row.custom / 60),
                            },
                        ]}
                        testId='admin-training-hours'
                    />
                    {categories.map(({ name, value, before }) => (
                        <TrendCard
                            key={name}
                            {...shared}
                            title={name}
                            value={hours(value)}
                            trend={trendOf(value, before)}
                            help={`${formatPercent(shareOf(value, everything.value))} of all hours.`}
                            series={[
                                {
                                    label: name,
                                    color: SERIES_COLORS[0],
                                    data: window.rows.map(
                                        (row) => (row.categories[name] ?? 0) / 60,
                                    ),
                                },
                            ]}
                        />
                    ))}
                    <TrendCard
                        {...shared}
                        title='Members who logged their own tasks'
                        value={number(
                            Math.round(
                                total((row) => row.customMembers).value /
                                    Math.max(1, window.rows.length),
                            ),
                        )}
                        unit={`a ${PERIOD_UNITS[range.period]} on average`}
                        trend={trendOf(
                            total((row) => row.customMembers).value,
                            total((row) => row.customMembers).before,
                        )}
                        format={number}
                        series={[
                            {
                                label: 'Members',
                                color: SERIES_COLORS[0],
                                data: window.rows.map((row) => row.customMembers),
                            },
                        ]}
                    />
                </Grid>
            )}

            <Section
                title='Most and least used tasks'
                subtitle={
                    who === 'free'
                        ? 'Free leaves out canceled and complimentary members here.'
                        : undefined
                }
                action={
                    <TextField
                        select
                        size='small'
                        label='Showing'
                        value={month}
                        onChange={(e) => setMonth(e.target.value)}
                        sx={{ minWidth: 180 }}
                        data-testid='admin-usage-window'
                    >
                        {months.map((key, i) => (
                            <MenuItem key={key} value={key}>
                                {formatMonth(key)}
                                {i === 0 && ' so far'}
                            </MenuItem>
                        ))}
                        <MenuItem value={ADMIN_USAGE_OVERALL}>All time</MenuItem>
                    </TextField>
                }
            >
                {tasks.loading && <LinearProgress />}
                {tasks.failed && <Alert severity='error'>Could not load the tasks.</Alert>}
                {breakdown && (
                    <Stack>
                        <Grid container spacing={2}>
                            <RankCard
                                title='Most used'
                                help={`${number(breakdown.dojoTasksUsed)} of ${number(breakdown.dojoTasks)} Dojo tasks were used.`}
                                rows={taskRows(breakdown.topTasks)}
                                testId='admin-training-top'
                            />
                            <RankCard
                                title='Least used'
                                help='Including tasks nobody touched.'
                                rows={taskRows(breakdown.bottomTasks)}
                                maximum={breakdown.topTasks[0]?.members}
                                testId='admin-training-bottom'
                            />
                            <RankCard
                                title='Members’ own tasks'
                                help='Grouped by name.'
                                rows={taskRows(breakdown.topCustomTasks)}
                            />
                            <RankCard
                                title='Hours by cohort'
                                help='The cohort the training was logged in.'
                                rows={breakdown.cohorts
                                    .filter((c) => c.all.members > 0)
                                    .map((c) => ({
                                        label: c.name,
                                        value: c.all.minutes,
                                        text: `${hours(c.all.minutes)} hours`,
                                        detail: `${number(c.all.members)} members · ${formatHours(c.all.minutes / c.all.members)} hours each`,
                                    }))}
                            />
                        </Grid>
                    </Stack>
                )}
            </Section>
        </>
    );
}
