import {
    AdminUsageGroupRow,
    AdminUsagePeriodRow,
    AdminUsageTaskRow,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import { Card, CardContent, Grid, Typography } from '@mui/material';
import { BarChart, LineChart, PieChart } from '@mui/x-charts';
import { ReactNode } from 'react';
import { formatHours, formatTaskName } from './statsFormat';

/** The kinds of member in the order they are stacked, with their names. */
const TIERS: [string, string][] = [
    ['free', 'Free'],
    ['paying', 'Paying'],
    ['churned', 'Canceled'],
    ['complimentary', 'Complimentary'],
];

const hours = (v: number | null) => formatHours((v ?? 0) * 60);
const round1 = (v: number | null) => (v ?? 0).toLocaleString('en-US', { maximumFractionDigits: 1 });

/** A titled card holding one chart, half the page wide on large screens. */
export function ChartCard({
    title,
    caption,
    children,
}: {
    title: string;
    caption?: string;
    children: ReactNode;
}) {
    return (
        <Grid size={{ xs: 12, lg: 6 }}>
            <Card variant='outlined' sx={{ height: 1 }}>
                <CardContent>
                    <Typography variant='subtitle2'>{title}</Typography>
                    {caption && (
                        <Typography variant='caption' sx={{ color: 'text.secondary' }}>
                            {caption}
                        </Typography>
                    )}
                    {children}
                </CardContent>
            </Card>
        </Grid>
    );
}

/** Returns the categories with hours in any period, most hours first. */
export function periodCategories(periods: AdminUsagePeriodRow[]): string[] {
    const totals = new Map<string, number>();
    for (const period of periods) {
        for (const [category, minutes] of Object.entries(period.categories ?? {})) {
            totals.set(category, (totals.get(category) ?? 0) + minutes);
        }
    }
    return [...totals.entries()].sort((a, b) => b[1] - a[1]).map(([category]) => category);
}

/** The charts of activity over time, one point or bar per period. */
export function PeriodCharts({
    periods,
    label,
}: {
    periods: AdminUsagePeriodRow[];
    /** Formats a period key for the axis. */
    label: (key: string) => string;
}) {
    const band = [
        { data: periods.map((p) => p.key), scaleType: 'band' as const, valueFormatter: label },
    ];
    const point = [
        { data: periods.map((p) => p.key), scaleType: 'point' as const, valueFormatter: label },
    ];
    const hasTiers = periods.some((p) => p.tiers);
    const categories = periodCategories(periods);
    const perMember = (minutes: number, members: number) =>
        members > 0 ? minutes / 60 / members : null;

    return (
        <>
            {hasTiers && (
                <ChartCard
                    title='Active members by member type'
                    caption='Every kind of member, whichever is picked above.'
                >
                    <BarChart
                        height={280}
                        xAxis={band}
                        series={TIERS.map(([tier, name]) => ({
                            data: periods.map((p) => p.tiers?.[tier]?.members ?? 0),
                            label: name,
                            stack: 'members',
                        }))}
                    />
                </ChartCard>
            )}
            {hasTiers && (
                <ChartCard
                    title='Hours by member type'
                    caption='Every kind of member, whichever is picked above.'
                >
                    <BarChart
                        height={280}
                        xAxis={band}
                        series={TIERS.map(([tier, name]) => ({
                            data: periods.map((p) => (p.tiers?.[tier]?.minutes ?? 0) / 60),
                            label: name,
                            stack: 'hours',
                            valueFormatter: hours,
                        }))}
                    />
                </ChartCard>
            )}
            {categories.length > 0 && (
                <ChartCard title='Hours by category'>
                    <BarChart
                        height={300}
                        xAxis={band}
                        series={categories.map((category) => ({
                            data: periods.map((p) => (p.categories?.[category] ?? 0) / 60),
                            label: category,
                            stack: 'hours',
                            valueFormatter: hours,
                        }))}
                    />
                </ChartCard>
            )}
            <ChartCard
                title='Hours per active member'
                caption={
                    hasTiers
                        ? 'Free and paying are every such member, whichever is picked above.'
                        : undefined
                }
            >
                <LineChart
                    height={300}
                    xAxis={point}
                    series={[
                        {
                            data: periods.map((p) => perMember(p.all.minutes, p.all.members)),
                            label: 'Shown members',
                            showMark: false,
                            curve: 'linear' as const,
                            connectNulls: true,
                            valueFormatter: round1,
                        },
                        ...(hasTiers
                            ? TIERS.slice(0, 2).map(([tier, name]) => ({
                                  data: periods.map((p) =>
                                      perMember(
                                          p.tiers?.[tier]?.minutes ?? 0,
                                          p.tiers?.[tier]?.members ?? 0,
                                      ),
                                  ),
                                  label: name,
                                  showMark: false,
                                  curve: 'linear' as const,
                                  connectNulls: true,
                                  valueFormatter: round1,
                              }))
                            : []),
                    ]}
                />
            </ChartCard>
            <ChartCard title='Progress updates and tasks completed'>
                <BarChart
                    height={280}
                    xAxis={band}
                    series={[
                        { data: periods.map((p) => p.all.updates), label: 'Progress updates' },
                        { data: periods.map((p) => p.all.completed), label: 'Tasks completed' },
                    ]}
                />
            </ChartCard>
            <ChartCard title='Dojo points earned'>
                <BarChart
                    height={280}
                    xAxis={band}
                    series={[
                        {
                            data: periods.map((p) => p.all.points),
                            label: 'Dojo points',
                            valueFormatter: round1,
                        },
                    ]}
                />
            </ChartCard>
        </>
    );
}

/** A pie of hours and a bar of active members for the groups of one breakdown. */
export function GroupCharts({
    rows,
    name = (row) => row.name,
}: {
    rows: AdminUsageGroupRow[];
    name?: (row: AdminUsageGroupRow) => string;
}) {
    const used = rows.filter((row) => row.all.updates > 0);
    if (used.length === 0) return null;
    return (
        <Grid container spacing={2}>
            <ChartCard title='Share of hours'>
                <PieChart
                    height={280}
                    series={[
                        {
                            data: used.map((row, id) => ({
                                id,
                                value: row.all.minutes / 60,
                                label: name(row),
                            })),
                            valueFormatter: (item) => formatHours(item.value * 60),
                            innerRadius: 50,
                        },
                    ]}
                />
            </ChartCard>
            <ChartCard title='Active members'>
                <BarChart
                    height={280}
                    layout='horizontal'
                    yAxis={[{ data: used.map(name), scaleType: 'band', width: 170 }]}
                    series={[
                        { data: used.map((row) => row.dojo.members), label: 'On Dojo tasks' },
                        { data: used.map((row) => row.custom.members), label: 'On custom tasks' },
                    ]}
                />
            </ChartCard>
        </Grid>
    );
}

/** A bar per task of how many members logged it, for the first few tasks of a ranking. */
export function TaskChart({ tasks, count = 12 }: { tasks: AdminUsageTaskRow[]; count?: number }) {
    const top = tasks.slice(0, count);
    if (top.length === 0) return null;
    const short = (name: string) => (name.length > 34 ? `${name.slice(0, 33)}…` : name);
    return (
        <Card variant='outlined'>
            <CardContent>
                <BarChart
                    height={Math.max(160, 60 + top.length * 28)}
                    layout='horizontal'
                    yAxis={[
                        {
                            data: top.map(
                                (task, i) => `${i + 1}. ${short(formatTaskName(task.name))}`,
                            ),
                            scaleType: 'band',
                            width: 260,
                        },
                    ]}
                    series={[{ data: top.map((task) => task.members), label: 'Active members' }]}
                />
            </CardContent>
        </Card>
    );
}
