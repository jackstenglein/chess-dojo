import { getLiveClassViews } from '@/api/liveClassesApi';
import { RequestSnackbar, useRequest } from '@/api/Request';
import LoadingPage from '@/loading/LoadingPage';
import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import {
    GetLiveClassViewsResponse,
    LiveClassOpens,
    LiveClassViews,
} from '@jackstenglein/chess-dojo-common/src/liveClasses/api';
import { ArrowBack } from '@mui/icons-material';
import {
    Alert,
    Box,
    Button,
    Card,
    Grid,
    Link,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TableSortLabel,
    ToggleButton,
    ToggleButtonGroup,
    Typography,
} from '@mui/material';
import { BarChart } from '@mui/x-charts';
import { useCallback, useEffect, useState } from 'react';
import { ChartCard } from './ChartCard';
import { formatPeriod, formatPeriodLong } from './statsFormat';
import { number, Section, Tile } from './StatsLayout';
import { TrendCard } from './TrendCard';
import { SERIES_COLORS, TOOLTIP_ABOVE } from './trends';
import { useSetting } from './useSetting';
import {
    ClassSort,
    ClassViewsRow,
    classViewsRow,
    MonthMeasure,
    monthsOf,
    monthValues,
    RecordingSort,
    sortClasses,
    sortRecordings,
} from './viewStatsUtils';

const CLASS_COLUMNS: { value: ClassSort; label: string }[] = [
    { value: 'recordings', label: 'Recordings' },
    { value: 'total', label: 'Total views' },
    { value: 'average', label: 'Views per recording' },
    { value: 'viewers', label: 'Unique viewers' },
];

const average = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 1 });
const classKey = (c: LiveClassViews) => `${c.type}/${c.id || c.name}`;

const WORKSHOPS = { label: 'Workshops', color: SERIES_COLORS[0] };
const REVIEWS = { label: 'Sensei Reviews', color: SERIES_COLORS[1] };

/**
 * The Live Classes tab: how often the recordings of each live class were watched and by how
 * many members, by month too, and the views of every recording in the class that is clicked.
 */
export function ViewStats() {
    const request = useRequest<GetLiveClassViewsResponse>();
    const [sort, setSort] = useSetting<ClassSort>('views.sort', 'total', [
        'total',
        'average',
        'recordings',
        'viewers',
    ]);
    const [selected, setSelected] = useState<string>();

    const load = useCallback(() => {
        request.onStart();
        getLiveClassViews()
            .then((resp) => request.onSuccess(resp.data))
            .catch((err: unknown) => request.onFailure(err));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (!request.isSent()) {
            load();
        }
    }, [request, load]);

    if (!request.data) {
        return request.isFailure() ? (
            <Box>
                <Typography>Could not load the views.</Typography>
                <Button onClick={load}>Try again</Button>
                <RequestSnackbar request={request} />
            </Box>
        ) : (
            <LoadingPage />
        );
    }

    const { classes, youtubeAvailable, siteViewsSince, all, byType, opensSince } = request.data;
    const months = monthsOf(all);
    const rows = classes.map(classViewsRow);
    const selectedRow = rows.find((row) => classKey(row.liveClass) === selected);
    if (selectedRow) {
        return (
            <ClassDetails
                row={selectedRow}
                months={months}
                opensSince={opensSince}
                onBack={() => setSelected(undefined)}
            />
        );
    }

    const ofType = (type: LiveClassViews['type']) =>
        sortClasses(
            rows.filter((row) => row.liveClass.type === type),
            sort,
        );
    const tableProps = {
        sort,
        onSort: setSort,
        onSelect: (c: LiveClassViews) => {
            setSelected(classKey(c));
            // The class was picked from far down the page, but its details start at the top.
            window.scrollTo(0, 0);
        },
    };

    return (
        <>
            {!youtubeAvailable && (
                <Alert severity='warning'>
                    YouTube did not return its view counts, so the workshop views are missing.
                </Alert>
            )}
            <Section title='All live classes' subtitle={opensText(opensSince)}>
                <Grid container spacing={2}>
                    <MonthCards
                        all={all}
                        months={months}
                        split={[
                            { ...WORKSHOPS, opens: byType.LECTURE },
                            { ...REVIEWS, opens: byType.GAME_REVIEW },
                        ]}
                    />
                </Grid>
            </Section>
            {months.length > 0 && <MonthTable classes={classes} all={all} months={months} />}
            <Section
                title='Workshops'
                subtitle='All-time YouTube views of the class recordings. Click a class to see its months and recordings.'
            >
                <ClassTable
                    rows={ofType(SubscriptionTier.Lecture)}
                    viewers={byType.LECTURE.viewers}
                    {...tableProps}
                />
            </Section>
            <Section
                title='Sensei Reviews'
                subtitle={
                    siteViewsSince
                        ? `Times a recording was opened on the site since ${new Date(siteViewsSince).toLocaleDateString()}. Earlier views were not recorded.`
                        : 'Times a recording was opened on the site. No views have been counted yet, and views before this tab was added were not recorded.'
                }
            >
                <ClassTable
                    rows={ofType(SubscriptionTier.GameReview)}
                    viewers={byType.GAME_REVIEW.viewers}
                    {...tableProps}
                />
            </Section>
        </>
    );
}

const opensText = (since?: string) =>
    since
        ? `Counted on the site since ${new Date(since).toLocaleDateString()}. A unique viewer is a signed-in member, counted once however often they watch. The last month is still running.`
        : 'Views by month and unique viewers are counted from now on. Nothing has been opened yet.';

/** The views and the unique viewers of each month, a chart each. */
function MonthCards({
    all,
    months,
    split,
}: {
    all: LiveClassOpens;
    months: string[];
    /** What the charts are split into. */
    split: { label: string; color: string; opens: LiveClassOpens }[];
}) {
    const last = months[months.length - 1];
    const latest = (measure: MonthMeasure) =>
        number(last ? monthValues(all, [last], measure)[0] : 0);
    const shared = {
        keys: months,
        period: 'month' as const,
        unit: last && `in ${formatPeriodLong(last, 'month')}`,
    };
    const series = (measure: MonthMeasure) =>
        split.map(({ label, color, opens }) => ({
            label,
            color,
            data: monthValues(opens, months, measure),
        }));

    return (
        <>
            <TrendCard
                {...shared}
                title='Views per month'
                help='Times a recording was opened.'
                value={latest('views')}
                series={series('views')}
                testId='admin-class-views'
            />
            <TrendCard
                {...shared}
                title='Unique viewers per month'
                help={`Different members who opened a recording. ${number(all.viewers)} in total so far.`}
                value={latest('viewers')}
                kind='line'
                series={series('viewers')}
                testId='admin-class-viewers'
            />
        </>
    );
}

/** The views or the unique viewers of every class in each month, the latest month first. */
function MonthTable({
    classes,
    all,
    months,
}: {
    classes: LiveClassViews[];
    all: LiveClassOpens;
    months: string[];
}) {
    const [measure, setMeasure] = useSetting<MonthMeasure>('views.monthMeasure', 'views', [
        'views',
        'viewers',
    ]);
    const keys = [...months].reverse();
    const rows = classes
        .map((c) => ({ liveClass: c, values: monthValues(c, keys, measure) }))
        .sort(
            (a, b) => b.values[0] - a.values[0] || a.liveClass.name.localeCompare(b.liveClass.name),
        );

    return (
        <Section
            title='By class and month'
            action={
                <ToggleButtonGroup
                    size='small'
                    exclusive
                    value={measure}
                    onChange={(_, value: MonthMeasure | null) => value && setMeasure(value)}
                >
                    <ToggleButton value='views'>Views</ToggleButton>
                    <ToggleButton value='viewers'>Unique viewers</ToggleButton>
                </ToggleButtonGroup>
            }
        >
            <TableContainer component={Card} variant='outlined'>
                <Table size='small' data-testid='admin-class-months'>
                    <TableHead>
                        <TableRow>
                            <TableCell>Class</TableCell>
                            {keys.map((key) => (
                                <TableCell key={key} align='right' sx={{ whiteSpace: 'nowrap' }}>
                                    {formatPeriod(key, 'month')}
                                </TableCell>
                            ))}
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {rows.map(({ liveClass, values }) => (
                            <TableRow key={classKey(liveClass)} hover>
                                <TableCell>{liveClass.name}</TableCell>
                                {values.map((value, i) => (
                                    <TableCell key={keys[i]} align='right'>
                                        {number(value)}
                                    </TableCell>
                                ))}
                            </TableRow>
                        ))}
                        <TableRow sx={{ '& td': { fontWeight: 'bold', borderBottom: 0 } }}>
                            <TableCell>All classes</TableCell>
                            {monthValues(all, keys, measure).map((value, i) => (
                                <TableCell key={keys[i]} align='right'>
                                    {number(value)}
                                </TableCell>
                            ))}
                        </TableRow>
                    </TableBody>
                </Table>
            </TableContainer>
        </Section>
    );
}

function ClassTable({
    rows,
    viewers,
    sort,
    onSort,
    onSelect,
}: {
    rows: ClassViewsRow[];
    /** The number of different members over all of the classes. */
    viewers: number;
    sort: ClassSort;
    onSort: (sort: ClassSort) => void;
    onSelect: (liveClass: LiveClassViews) => void;
}) {
    const max = Math.max(1, ...rows.map((row) => row[sort]));
    const recordings = rows.reduce((sum, row) => sum + row.recordings, 0);
    const missing = rows.reduce((sum, row) => sum + row.missing, 0);
    const total = rows.reduce((sum, row) => sum + row.total, 0);
    const perRecording = recordings > missing ? total / (recordings - missing) : 0;

    return (
        <TableContainer component={Card} variant='outlined'>
            <Table size='small'>
                <TableHead>
                    <TableRow>
                        <TableCell>Class</TableCell>
                        {CLASS_COLUMNS.map((column) => (
                            <TableCell key={column.value} align='right'>
                                <TableSortLabel
                                    active={sort === column.value}
                                    direction='desc'
                                    onClick={() => onSort(column.value)}
                                >
                                    {column.label}
                                </TableSortLabel>
                            </TableCell>
                        ))}
                        <TableCell
                            sx={{ width: '25%', display: { xs: 'none', md: 'table-cell' } }}
                        />
                    </TableRow>
                </TableHead>
                <TableBody>
                    {rows.map((row) => (
                        <TableRow
                            key={classKey(row.liveClass)}
                            hover
                            onClick={() => onSelect(row.liveClass)}
                            sx={{ cursor: 'pointer' }}
                        >
                            <TableCell>
                                <Link component='button' type='button' sx={{ textAlign: 'left' }}>
                                    {row.liveClass.name}
                                </Link>
                                {row.liveClass.teacher && (
                                    <Typography
                                        variant='caption'
                                        component='div'
                                        sx={{ color: 'text.secondary' }}
                                    >
                                        {row.liveClass.teacher}
                                    </Typography>
                                )}
                            </TableCell>
                            <TableCell align='right'>{number(row.recordings)}</TableCell>
                            <TableCell align='right'>{totalText(row)}</TableCell>
                            <TableCell align='right'>{averageText(row)}</TableCell>
                            <TableCell align='right'>{number(row.viewers)}</TableCell>
                            <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>
                                <Box
                                    sx={{
                                        height: 10,
                                        borderRadius: 1,
                                        bgcolor: 'primary.main',
                                        width: `${(row[sort] / max) * 100}%`,
                                    }}
                                />
                            </TableCell>
                        </TableRow>
                    ))}
                    <TableRow sx={{ '& td': { fontWeight: 'bold', borderBottom: 0 } }}>
                        <TableCell>All classes</TableCell>
                        <TableCell align='right'>{number(recordings)}</TableCell>
                        <TableCell align='right'>
                            {recordings > missing ? number(total) : '–'}
                        </TableCell>
                        <TableCell align='right'>
                            {recordings > missing ? average(perRecording) : '–'}
                        </TableCell>
                        <TableCell align='right'>{number(viewers)}</TableCell>
                        <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }} />
                    </TableRow>
                </TableBody>
            </Table>
        </TableContainer>
    );
}

const totalText = (row: ClassViewsRow) =>
    row.missing === row.recordings ? '–' : number(row.total);
const averageText = (row: ClassViewsRow) =>
    row.missing === row.recordings ? '–' : average(row.average);

function ClassDetails({
    row,
    months,
    opensSince,
    onBack,
}: {
    row: ClassViewsRow;
    /** The months any class was opened in, so that every class has the same ones. */
    months: string[];
    opensSince?: string;
    onBack: () => void;
}) {
    const [sort, setSort] = useSetting<RecordingSort>('views.recordingSort', 'popular', [
        'popular',
        'newest',
        'oldest',
    ]);
    const { liveClass, top } = row;
    const recordings = sortRecordings(liveClass.recordings, sort);
    const byDate = sortRecordings(liveClass.recordings, 'oldest');

    return (
        <Stack spacing={3}>
            <Box>
                <Button startIcon={<ArrowBack />} onClick={onBack}>
                    All classes
                </Button>
            </Box>
            <Section
                title={liveClass.name}
                subtitle={
                    row.missing > 0
                        ? `${number(row.missing)} of ${number(row.recordings)} recordings have no view count from YouTube and are left out of the totals.`
                        : undefined
                }
            >
                <Grid container spacing={2}>
                    <Tile label='Total views' value={totalText(row)} />
                    <Tile label='Recordings' value={number(row.recordings)} />
                    <Tile label='Views per recording' value={averageText(row)} />
                    <Tile label='Unique viewers' value={number(row.viewers)} />
                    <Tile
                        label='Most viewed'
                        value={top ? number(top.views ?? 0) : '–'}
                        detail={top && `${top.date}${top.title ? ` · ${top.title}` : ''}`}
                    />
                </Grid>
                <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                    {opensText(opensSince)}
                </Typography>
                <Grid container spacing={2}>
                    <MonthCards
                        all={liveClass}
                        months={months}
                        split={[{ ...WORKSHOPS, label: liveClass.name, opens: liveClass }]}
                    />
                    <ChartCard title='Views by class date'>
                        <BarChart
                            height={280}
                            xAxis={[
                                {
                                    // Two recordings can have the same date.
                                    data: byDate.map((_, i) => i),
                                    scaleType: 'band',
                                    valueFormatter: (i: number) => byDate[i]?.date ?? '',
                                },
                            ]}
                            series={[{ data: byDate.map((r) => r.views ?? null), label: 'Views' }]}
                            hideLegend
                            slotProps={TOOLTIP_ABOVE}
                        />
                    </ChartCard>
                </Grid>
            </Section>
            <Section
                title='Recordings'
                action={
                    <ToggleButtonGroup
                        size='small'
                        exclusive
                        value={sort}
                        onChange={(_, value: RecordingSort | null) => value && setSort(value)}
                    >
                        <ToggleButton value='popular'>Most popular</ToggleButton>
                        <ToggleButton value='newest'>Newest</ToggleButton>
                        <ToggleButton value='oldest'>In order</ToggleButton>
                    </ToggleButtonGroup>
                }
            >
                <TableContainer component={Card} variant='outlined'>
                    <Table size='small'>
                        <TableHead>
                            <TableRow>
                                <TableCell>#</TableCell>
                                <TableCell>Date</TableCell>
                                <TableCell>Recording</TableCell>
                                <TableCell align='right'>Views</TableCell>
                                <TableCell align='right'>Unique viewers</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {recordings.map((r, i) => (
                                <TableRow key={i} hover>
                                    <TableCell>{i + 1}</TableCell>
                                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{r.date}</TableCell>
                                    <TableCell>{r.title ?? '–'}</TableCell>
                                    <TableCell align='right'>
                                        {r.views === undefined ? '–' : number(r.views)}
                                    </TableCell>
                                    <TableCell align='right'>{number(r.viewers)}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            </Section>
        </Stack>
    );
}
