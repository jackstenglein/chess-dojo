'use client';

import { RequestSnackbar, useRequest } from '@/api/Request';
import { getAdminLandingPages } from '@/api/userApi';
import { Link } from '@/components/navigation/Link';
import {
    LANDING_PAGES,
    LandingPageKey,
    LandingPageResultsResponse,
    LandingSignup,
    SavedTacticsRun,
} from '@jackstenglein/chess-dojo-common/src/lead/admin';
import {
    Box,
    Button,
    Card,
    CardContent,
    Container,
    Dialog,
    DialogContent,
    DialogTitle,
    Grid,
    Stack,
    Tab,
    Tabs,
    Typography,
} from '@mui/material';
import { DataGridPro, GridColDef } from '@mui/x-data-grid-pro';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { detailText, pageSummaries, planText, testName, testSummaries } from './landingStats';

type View = 'runs' | LandingPageKey;

const dateTime = (value?: string) => (value ? new Date(value).toLocaleString() : '');

const runColumns: GridColDef<SavedTacticsRun>[] = [
    {
        field: 'createdAt',
        headerName: 'Finished',
        width: 180,
        valueFormatter: (value: string) => dateTime(value),
    },
    { field: 'email', headerName: 'Email', flex: 1, minWidth: 200 },
    {
        field: 'test',
        headerName: 'Test',
        width: 120,
        valueFormatter: (value: string) => testName(value),
    },
    { field: 'rating', headerName: 'Rating', type: 'number', width: 90 },
    { field: 'sd', headerName: '±', type: 'number', width: 70 },
    {
        field: 'solved',
        headerName: 'Solved',
        width: 90,
        valueGetter: (_, run) => `${run.solved} / ${run.total}`,
    },
    {
        field: 'source',
        headerName: 'Source',
        width: 120,
        valueGetter: (_, run) => run.attribution?.utm_source ?? '',
    },
    { field: 'visitorId', headerName: 'Visitor', width: 140 },
];

const signupColumns: GridColDef<LandingSignup>[] = [
    {
        field: 'createdAt',
        headerName: 'Signed up',
        width: 180,
        valueFormatter: (value: string) => dateTime(value),
    },
    { field: 'email', headerName: 'Email', flex: 1, minWidth: 220 },
    {
        field: 'account',
        headerName: 'Account',
        width: 160,
        valueGetter: (_, signup) => signup.account?.username ?? '',
        renderCell: ({ row }) =>
            row.account ? (
                <Link href={`/profile/${row.account.username}`}>
                    {row.account.displayName || row.account.username}
                </Link>
            ) : (
                ''
            ),
    },
    {
        field: 'plan',
        headerName: 'Plan',
        width: 170,
        valueGetter: (_, signup) => planText(signup),
    },
    {
        field: 'accountCreatedAt',
        headerName: 'Account made',
        width: 180,
        valueGetter: (_, signup) => signup.account?.createdAt ?? '',
        valueFormatter: (value: string) => dateTime(value),
    },
    { field: 'source', headerName: 'Source', width: 120 },
    {
        field: 'details',
        headerName: 'Details',
        flex: 2,
        minWidth: 300,
        valueGetter: (_, signup) => detailText(signup),
    },
];

/** The admin page for landing pages: sign-ups per page and every tactics test run. */
export function LandingPagesAdmin() {
    const request = useRequest<LandingPageResultsResponse>();
    const [view, setView] = useState<View>('runs');
    const [openRun, setOpenRun] = useState<SavedTacticsRun>();

    const load = useCallback(() => {
        request.onStart();
        getAdminLandingPages()
            .then((resp) => request.onSuccess(resp.data))
            .catch((err: unknown) => request.onFailure(err));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (!request.isSent()) {
            load();
        }
    }, [request, load]);

    const data = request.data;
    const summaries = useMemo(() => (data ? pageSummaries(data) : []), [data]);
    const tests = useMemo(() => (data ? testSummaries(data.tacticsRuns) : []), [data]);

    return (
        <Container maxWidth='xl' sx={{ py: 5 }}>
            <RequestSnackbar request={request} />
            <Stack
                direction='row'
                sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 2 }}
            >
                <Box>
                    <Typography variant='h5'>Landing pages</Typography>
                    {data && (
                        <Typography variant='body2' color='text.secondary'>
                            As of {dateTime(data.generatedAt)}
                        </Typography>
                    )}
                </Box>
                <Button onClick={load} loading={request.isLoading()} variant='outlined'>
                    Refresh
                </Button>
            </Stack>

            <Grid container spacing={2} sx={{ mb: 3 }}>
                {summaries.map((page) => (
                    <Grid key={page.key} size={{ xs: 12, sm: 6, md: 'grow' }}>
                        <Card variant='outlined' sx={{ height: 1 }}>
                            <CardContent>
                                <Typography variant='subtitle2'>{page.name}</Typography>
                                <Link href={page.path} variant='caption'>
                                    {page.path}
                                </Link>
                                <Typography variant='h4' sx={{ mt: 1 }}>
                                    {page.total}
                                </Typography>
                                <Typography variant='body2' color='text.secondary'>
                                    sign-ups · {page.lastWeek} this week
                                </Typography>
                                <Typography variant='body2' color='text.secondary'>
                                    {page.accounts} made an account · {page.subscribed} subscribed
                                </Typography>
                                {page.runs !== undefined && (
                                    <Typography variant='body2' color='text.secondary'>
                                        {page.runs} test runs · {page.runsLastWeek} this week
                                    </Typography>
                                )}
                            </CardContent>
                        </Card>
                    </Grid>
                ))}
            </Grid>

            <Tabs
                value={view}
                onChange={(_, value: View) => setView(value)}
                variant='scrollable'
                sx={{ mb: 2 }}
            >
                <Tab value='runs' label='Tactics test runs' />
                {LANDING_PAGES.map((page) => (
                    <Tab key={page.key} value={page.key} label={page.name} />
                ))}
            </Tabs>

            {view === 'runs' ? (
                <Stack spacing={2}>
                    <Grid container spacing={2}>
                        {tests.map((test) => (
                            <Grid key={test.test} size={{ xs: 12, sm: 4 }}>
                                <Card variant='outlined'>
                                    <CardContent>
                                        <Typography variant='subtitle2'>
                                            {testName(test.test)}
                                        </Typography>
                                        <Typography variant='h5'>{test.runs} runs</Typography>
                                        <Typography variant='body2' color='text.secondary'>
                                            {test.withEmail} with an email
                                            {test.averageRating !== undefined &&
                                                ` · average ${test.averageRating}, ${test.averageSolved} of 12 solved`}
                                        </Typography>
                                    </CardContent>
                                </Card>
                            </Grid>
                        ))}
                    </Grid>
                    <Typography variant='body2' color='text.secondary'>
                        Click a run to see each puzzle. A run has an email when the visitor asked
                        for the guide from the same browser.
                    </Typography>
                    <DataGridPro
                        autoHeight
                        rows={data?.tacticsRuns ?? []}
                        columns={runColumns}
                        getRowId={(run) => run.runId}
                        loading={request.isLoading()}
                        onRowClick={(params) => setOpenRun(params.row as SavedTacticsRun)}
                        showToolbar
                        pagination
                        pageSizeOptions={[25, 50, 100]}
                        initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
                    />
                </Stack>
            ) : (
                <DataGridPro
                    autoHeight
                    rows={data?.signups[view] ?? []}
                    columns={signupColumns}
                    getRowId={(signup) => signup.email}
                    loading={request.isLoading()}
                    showToolbar
                    pagination
                    pageSizeOptions={[25, 50, 100]}
                    initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
                />
            )}

            <RunDialog run={openRun} onClose={() => setOpenRun(undefined)} />
        </Container>
    );
}

/** Each puzzle of one run: its rating, whether it was solved, and the time. */
function RunDialog({ run, onClose }: { run?: SavedTacticsRun; onClose: () => void }) {
    return (
        <Dialog open={Boolean(run)} onClose={onClose} maxWidth='md' fullWidth>
            {run && (
                <>
                    <DialogTitle>
                        {testName(run.test)}: {run.rating} ± {run.sd}
                        <Typography variant='body2' color='text.secondary'>
                            {run.email ?? 'No email'} · {dateTime(run.createdAt)} · solved{' '}
                            {run.solved} of {run.total}
                            {run.areas &&
                                ` · ${Object.entries(run.areas)
                                    .map(([area, rating]) => `${area} ${rating}`)
                                    .join(', ')}`}
                        </Typography>
                    </DialogTitle>
                    <DialogContent>
                        <Box component='table' sx={{ width: 1, borderCollapse: 'collapse' }}>
                            <thead>
                                <tr>
                                    {[
                                        '#',
                                        'Area',
                                        'Puzzle',
                                        'Rating',
                                        'Result',
                                        'Time',
                                        'Average',
                                    ].map((heading) => (
                                        <Box
                                            component='th'
                                            key={heading}
                                            sx={{ textAlign: 'left', py: 0.5 }}
                                        >
                                            {heading}
                                        </Box>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {run.answers.map((answer, index) => (
                                    <tr key={`${answer.puzzleId}-${index}`}>
                                        <td>{index + 1}</td>
                                        <td>{answer.area}</td>
                                        <td>{answer.puzzleId}</td>
                                        <td>{answer.rating}</td>
                                        <Box
                                            component='td'
                                            sx={{
                                                color: answer.solved
                                                    ? 'success.main'
                                                    : 'error.main',
                                            }}
                                        >
                                            {answer.solved ? 'Solved' : 'Missed'}
                                        </Box>
                                        <td>{answer.seconds}s</td>
                                        <td>
                                            {answer.referenceSeconds === undefined
                                                ? ''
                                                : `${answer.referenceSeconds}s`}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </Box>
                    </DialogContent>
                </>
            )}
        </Dialog>
    );
}
