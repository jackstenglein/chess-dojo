import { getLiveClassViews } from '@/api/liveClassesApi';
import { RequestSnackbar, useRequest } from '@/api/Request';
import LoadingPage from '@/loading/LoadingPage';
import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import {
    GetLiveClassViewsResponse,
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
import { number, Section, Tile } from './StatsLayout';
import { ChartCard } from './UsageCharts';
import { useSetting } from './useSetting';
import {
    ClassSort,
    ClassViewsRow,
    classViewsRow,
    RecordingSort,
    sortClasses,
    sortRecordings,
} from './viewStatsUtils';

const CLASS_COLUMNS: { value: ClassSort; label: string }[] = [
    { value: 'recordings', label: 'Recordings' },
    { value: 'total', label: 'Total views' },
    { value: 'average', label: 'Views per recording' },
];

const average = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 1 });
const classKey = (c: LiveClassViews) => `${c.type}/${c.id || c.name}`;

/**
 * The Views tab: how often the recordings of each live class were watched, and the
 * views of every recording in the class that is clicked.
 */
export function ViewStats() {
    const request = useRequest<GetLiveClassViewsResponse>();
    const [sort, setSort] = useSetting<ClassSort>('views.sort', 'total', [
        'total',
        'average',
        'recordings',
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

    const { classes, youtubeAvailable, siteViewsSince } = request.data;
    const rows = classes.map(classViewsRow);
    const selectedRow = rows.find((row) => classKey(row.liveClass) === selected);
    if (selectedRow) {
        return <ClassDetails row={selectedRow} onBack={() => setSelected(undefined)} />;
    }

    const ofType = (type: LiveClassViews['type']) =>
        sortClasses(
            rows.filter((row) => row.liveClass.type === type),
            sort,
        );
    const tableProps = {
        sort,
        onSort: setSort,
        onSelect: (c: LiveClassViews) => setSelected(classKey(c)),
    };

    return (
        <>
            {!youtubeAvailable && (
                <Alert severity='warning'>
                    YouTube did not return its view counts, so the workshop views are missing.
                </Alert>
            )}
            <Section
                title='Workshops'
                subtitle='All-time YouTube views of the class recordings. Click a class to see its recordings.'
            >
                <ClassTable rows={ofType(SubscriptionTier.Lecture)} {...tableProps} />
            </Section>
            <Section
                title='Sensei Reviews'
                subtitle={
                    siteViewsSince
                        ? `Times a recording was opened on the site since ${new Date(siteViewsSince).toLocaleDateString()}. Earlier views were not recorded.`
                        : 'Times a recording was opened on the site. No views have been counted yet, and views before this tab was added were not recorded.'
                }
            >
                <ClassTable rows={ofType(SubscriptionTier.GameReview)} {...tableProps} />
            </Section>
        </>
    );
}

function ClassTable({
    rows,
    sort,
    onSort,
    onSelect,
}: {
    rows: ClassViewsRow[];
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

function ClassDetails({ row, onBack }: { row: ClassViewsRow; onBack: () => void }) {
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
                    <Tile
                        label='Most viewed'
                        value={top ? number(top.views ?? 0) : '–'}
                        detail={top && `${top.date}${top.title ? ` · ${top.title}` : ''}`}
                    />
                </Grid>
                <Grid container spacing={2}>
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
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
            </Section>
        </Stack>
    );
}
