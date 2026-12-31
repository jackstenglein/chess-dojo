import { ArrowDownward, ArrowUpward, BarChart as ChartIcon, TableRows } from '@mui/icons-material';
import {
    Box,
    Button,
    Card,
    CardContent,
    Grid,
    IconButton,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Tooltip,
    Typography,
} from '@mui/material';
import { BarChart, LineChart } from '@mui/x-charts';
import { ReactNode, useState } from 'react';
import { formatPeriod, formatPeriodLong, Period } from './statsFormat';
import { number } from './StatsLayout';
import { SERIES_COLORS, TOOLTIP_ABOVE, Trend } from './trends';

export interface TrendSeries {
    label: string;
    color: string;
    /** One value per key; null leaves a gap. */
    data: (number | null)[];
}

/** Says whether a number went up or down, in words, colour and an arrow. */
export function TrendLabel({
    trend,
    than,
    lowerIsBetter,
}: {
    trend?: Trend;
    /** What it is compared with, e.g. "the 13 weeks before". */
    than: string;
    lowerIsBetter?: boolean;
}) {
    if (!trend) return null;
    if (trend.direction === 'flat') {
        return (
            <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                Same as {than}
            </Typography>
        );
    }
    const up = trend.direction === 'up';
    const Arrow = up ? ArrowUpward : ArrowDownward;
    return (
        <Typography variant='body2' sx={{ color: 'text.secondary' }}>
            <Box
                component='span'
                sx={{
                    fontWeight: 'bold',
                    color: up === !lowerIsBetter ? 'success.main' : 'error.main',
                    whiteSpace: 'nowrap',
                }}
            >
                <Arrow sx={{ fontSize: '1rem', verticalAlign: '-2px' }} /> {up ? 'Up' : 'Down'}{' '}
                {trend.size}
            </Box>{' '}
            from {than}
        </Typography>
    );
}

/** The names of the series beside their colours. */
function Legend({ series }: { series: Omit<TrendSeries, 'data'>[] }) {
    return (
        <Stack direction='row' sx={{ flexWrap: 'wrap', columnGap: 2, rowGap: 0.5, mt: 1 }}>
            {series.map((s) => (
                <Stack key={s.label} direction='row' sx={{ alignItems: 'center', gap: 0.75 }}>
                    <Box sx={{ width: 10, height: 10, borderRadius: '2px', bgcolor: s.color }} />
                    <Typography variant='caption'>{s.label}</Typography>
                </Stack>
            ))}
        </Stack>
    );
}

/**
 * One number of the stats page: what it is, how high it is, whether it went up
 * or down, and a chart of it over time. The button swaps the chart for a table.
 */
export function TrendCard({
    title,
    help,
    value,
    unit,
    trend,
    than,
    lowerIsBetter,
    keys,
    period,
    series,
    kind = 'bar',
    format = number,
    maximum,
    large,
    action,
    testId,
}: {
    title: string;
    /** What the number counts, in a sentence. */
    help?: string;
    value: string;
    /** What the number is per, e.g. "a week on average". */
    unit?: string;
    trend?: Trend;
    than?: string;
    lowerIsBetter?: boolean;
    keys: string[];
    period: Period;
    series: TrendSeries[];
    /** Stacked bars for amounts that add up, lines for everything else. */
    kind?: 'bar' | 'line';
    format?: (value: number) => string;
    maximum?: number;
    /** Whether the card takes the whole width of the page. */
    large?: boolean;
    /** Controls of this card alone, above its chart. */
    action?: ReactNode;
    testId?: string;
}) {
    const [table, setTable] = useState(false);
    const empty = !series.some((s) => s.data.some((v) => v !== null));
    const write = (v: number | null) => (v === null ? '–' : format(v));
    const step = Math.max(1, Math.ceil(keys.length / 6));
    const height = large ? 280 : 200;

    const axis = {
        data: keys,
        height: 24,
        disableTicks: true,
        tickInterval: (_: unknown, index: number) => (keys.length - 1 - index) % step === 0,
        valueFormatter: (key: string, context: { location: string }) =>
            context.location === 'tick' ? formatPeriod(key, period) : formatPeriodLong(key, period),
    };
    const shared = {
        height,
        hideLegend: true,
        slotProps: TOOLTIP_ABOVE,
        // Room for the last date, which is centred under the last bar or point.
        margin: { left: 0, right: 28, top: 12, bottom: 0 },
        grid: { horizontal: true },
        yAxis: [
            {
                min: 0,
                max: maximum,
                width: 48,
                disableLine: true,
                disableTicks: true,
                tickNumber: 4,
                valueFormatter: (v: number) => format(v),
            },
        ],
        sx: { '& .MuiChartsGrid-line': { strokeOpacity: 0.35 } },
    };

    return (
        <Grid size={{ xs: 12, md: large ? 12 : 6 }}>
            <Card variant='outlined' sx={{ height: 1 }} data-testid={testId}>
                <CardContent>
                    <Stack direction='row' sx={{ alignItems: 'start', gap: 1 }}>
                        <Typography sx={{ fontWeight: 'bold', mr: 'auto' }}>{title}</Typography>
                        <Tooltip title={table ? 'Show the chart' : 'Show the numbers'}>
                            <IconButton
                                size='small'
                                sx={{ mt: -0.5, mr: -1 }}
                                onClick={() => setTable((t) => !t)}
                                aria-label={`${title}: ${table ? 'show the chart' : 'show the numbers'}`}
                            >
                                {table ? (
                                    <ChartIcon fontSize='small' />
                                ) : (
                                    <TableRows fontSize='small' />
                                )}
                            </IconButton>
                        </Tooltip>
                    </Stack>
                    <Stack
                        direction='row'
                        sx={{ alignItems: 'baseline', flexWrap: 'wrap', columnGap: 1 }}
                    >
                        <Typography
                            variant={large ? 'h3' : 'h4'}
                            component='p'
                            sx={{ fontWeight: 'bold' }}
                        >
                            {value}
                        </Typography>
                        {unit && <Typography sx={{ color: 'text.secondary' }}>{unit}</Typography>}
                    </Stack>
                    {than && <TrendLabel trend={trend} than={than} lowerIsBetter={lowerIsBetter} />}
                    {help && (
                        <Typography variant='body2' sx={{ color: 'text.secondary', mt: 0.5 }}>
                            {help}
                        </Typography>
                    )}
                    {action}
                    {series.length > 1 && !table && <Legend series={series} />}

                    {empty ? (
                        <Typography sx={{ color: 'text.secondary', py: 6, textAlign: 'center' }}>
                            Nothing to show for this range yet.
                        </Typography>
                    ) : table ? (
                        <TableContainer sx={{ maxHeight: height + 40, mt: 1 }}>
                            <Table size='small' stickyHeader>
                                <TableHead>
                                    <TableRow>
                                        <TableCell />
                                        {series.map((s) => (
                                            <TableCell key={s.label} align='right'>
                                                {s.label}
                                            </TableCell>
                                        ))}
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {keys
                                        .map((key, i) => (
                                            <TableRow key={key}>
                                                <TableCell sx={{ whiteSpace: 'nowrap' }}>
                                                    {formatPeriodLong(key, period)}
                                                </TableCell>
                                                {series.map((s) => (
                                                    <TableCell key={s.label} align='right'>
                                                        {write(s.data[i])}
                                                    </TableCell>
                                                ))}
                                            </TableRow>
                                        ))
                                        .reverse()}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    ) : kind === 'bar' ? (
                        <BarChart
                            {...shared}
                            borderRadius={3}
                            xAxis={[
                                { ...axis, scaleType: 'band' as const, categoryGapRatio: 0.35 },
                            ]}
                            series={series.map((s) => ({
                                ...s,
                                stack: 'total',
                                valueFormatter: write,
                            }))}
                        />
                    ) : (
                        <LineChart
                            {...shared}
                            xAxis={[{ ...axis, scaleType: 'point' as const }]}
                            series={series.map((s) => ({
                                ...s,
                                curve: 'linear' as const,
                                showMark: keys.length <= 13,
                                shape: 'circle' as const,
                                connectNulls: true,
                                valueFormatter: write,
                            }))}
                        />
                    )}
                </CardContent>
            </Card>
        </Grid>
    );
}

/** One row of a ranking or a comparison. */
export interface RankRow {
    label: string;
    value: number;
    /** How the value is written; a plain number unless given. */
    text?: string;
    /** More about the row, in small print under its bar. */
    detail?: string;
}

/** The bar of one row, as wide as its share of the largest. */
export function Bar({ share, color }: { share: number; color: string }) {
    return (
        <Box sx={{ height: 8, borderRadius: 1, bgcolor: 'action.hover', overflow: 'hidden' }}>
            <Box
                sx={{
                    width: `${Math.min(100, Math.max(0, share))}%`,
                    height: 1,
                    borderRadius: 1,
                    bgcolor: color,
                }}
            />
        </Box>
    );
}

/** A list of things by one number, a bar each. Long lists show the first few until opened. */
export function RankCard({
    title,
    help,
    rows,
    first = 8,
    maximum,
    action,
    testId,
}: {
    title: string;
    help?: string;
    rows: RankRow[];
    /** How many rows are shown until the rest are asked for. */
    first?: number;
    /** What a full bar stands for; the largest value unless given. */
    maximum?: number;
    action?: ReactNode;
    testId?: string;
}) {
    const [open, setOpen] = useState(false);
    const largest = maximum ?? Math.max(0, ...rows.map((row) => row.value));
    const shown = open ? rows : rows.slice(0, first);
    return (
        <Grid size={{ xs: 12, md: 6 }}>
            <Card variant='outlined' sx={{ height: 1 }} data-testid={testId}>
                <CardContent>
                    <Typography sx={{ fontWeight: 'bold' }}>{title}</Typography>
                    {help && (
                        <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                            {help}
                        </Typography>
                    )}
                    {action}
                    <Stack spacing={1.25} sx={{ mt: 2 }}>
                        {rows.length === 0 && (
                            <Typography sx={{ color: 'text.secondary' }}>Nothing yet.</Typography>
                        )}
                        {shown.map((row, i) => (
                            <Box key={`${row.label}-${i}`}>
                                <Stack direction='row' sx={{ gap: 2, mb: 0.5 }}>
                                    <Typography variant='body2' sx={{ mr: 'auto' }}>
                                        {row.label}
                                    </Typography>
                                    <Typography
                                        variant='body2'
                                        sx={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}
                                    >
                                        {row.text ?? number(row.value)}
                                    </Typography>
                                </Stack>
                                <Bar
                                    share={largest > 0 ? (row.value / largest) * 100 : 0}
                                    color={SERIES_COLORS[0]}
                                />
                                {row.detail && (
                                    <Typography variant='caption' sx={{ color: 'text.secondary' }}>
                                        {row.detail}
                                    </Typography>
                                )}
                            </Box>
                        ))}
                    </Stack>
                    {rows.length > first && (
                        <Button size='small' sx={{ mt: 1 }} onClick={() => setOpen((o) => !o)}>
                            {open ? 'Show fewer' : `Show all ${rows.length}`}
                        </Button>
                    )}
                </CardContent>
            </Card>
        </Grid>
    );
}

/** Free and paid members side by side: for each measure, the share of either that did it. */
export function CompareCard({
    title,
    help,
    groups,
    rows,
    testId,
}: {
    title: string;
    help?: string;
    groups: Omit<TrendSeries, 'data'>[];
    rows: {
        label: string;
        /** One per group: how full its bar is, and what is written beside it. */
        values: { percent: number; text: string }[];
    }[];
    testId?: string;
}) {
    return (
        <Grid size={{ xs: 12, md: 6 }}>
            <Card variant='outlined' sx={{ height: 1 }} data-testid={testId}>
                <CardContent>
                    <Typography sx={{ fontWeight: 'bold' }}>{title}</Typography>
                    {help && (
                        <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                            {help}
                        </Typography>
                    )}
                    <Legend series={groups} />
                    <Stack spacing={1.5} sx={{ mt: 2 }}>
                        {rows.map((row) => (
                            <Box key={row.label}>
                                <Typography variant='body2'>{row.label}</Typography>
                                {row.values.map((value, i) => (
                                    <Stack
                                        key={groups[i].label}
                                        direction='row'
                                        sx={{ alignItems: 'center', gap: 1.5 }}
                                        aria-label={`${groups[i].label}: ${value.text}`}
                                    >
                                        <Box sx={{ flexGrow: 1 }}>
                                            <Bar share={value.percent} color={groups[i].color} />
                                        </Box>
                                        <Typography
                                            variant='caption'
                                            sx={{ minWidth: 96, textAlign: 'right' }}
                                        >
                                            {value.text}
                                        </Typography>
                                    </Stack>
                                ))}
                            </Box>
                        ))}
                    </Stack>
                </CardContent>
            </Card>
        </Grid>
    );
}
