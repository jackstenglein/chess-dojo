'use client';

import { getDojoDrillsStats } from '@/api/dojoDrillsApi';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { Link } from '@/components/navigation/Link';
import LoadingPage from '@/loading/LoadingPage';
import {
    DOJO_DRILLS_STATS_DAYS,
    DojoDrill,
    DojoDrillsCohortStats,
    DojoDrillsPuzzleStats,
    DojoDrillsStats,
    DrillUsage,
    VisionRun,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/api';
import {
    Box,
    Card,
    CardContent,
    Container,
    Grid,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    ToggleButton,
    ToggleButtonGroup,
    Tooltip,
    Typography,
} from '@mui/material';
import { useEffect, useState } from 'react';

const DRILL_NAMES: Record<DojoDrill, string> = {
    puzzles: 'Blindfold Puzzles',
    resource: 'Opponent’s Resource',
    frozen: 'Stepping Stone',
    games: 'Deep Visualization',
};
const RUN_NAMES: Record<VisionRun, string> = {
    colors: 'Square Color',
    vision: 'Piece Vision',
    mates: 'Mate in One',
};
const NAMES = { ...DRILL_NAMES, ...RUN_NAMES };
const LEVEL_NAMES = ['0–800', '800–1200', '1200–1600', '1600–2000', '2000–2400', '2400+'];

/** The levels of Blindfold Puzzles and Opponent’s Resource are ratings. The others are numbered. */
const LEVEL_DRILLS: DojoDrill[] = ['puzzles', 'resource'];
const levelName = (drill: DojoDrill, level: number) =>
    LEVEL_DRILLS.includes(drill) ? LEVEL_NAMES[level - 1] : `Level ${level}`;

/** 60 is "1 minute", 180 is "3 minutes" and 90 is "90 seconds". */
const runLength = (s: number) =>
    s % 60 ? `${s} seconds` : s === 60 ? '1 minute' : `${s / 60} minutes`;
/** A game is saved as "White|Black|event|move". */
const gameName = (id: string) => id.split('|').slice(0, 2).join(' – ');
const number = (n: number) => n.toLocaleString();
const percent = (part: number, whole: number) =>
    whole ? `${Math.round((100 * part) / whole)}%` : '–';
const seconds = (ms: number) => (ms ? `${Math.round(ms / 1000)}s` : '–');

function Tile({ label, value }: { label: string; value: string }) {
    return (
        <Grid size={{ xs: 6, md: 3 }}>
            <Card>
                <CardContent>
                    <Typography variant='h4'>{value}</Typography>
                    <Typography color='text.secondary'>{label}</Typography>
                </CardContent>
            </Card>
        </Grid>
    );
}

/** One bar per day. Hovering a bar shows the day's numbers. */
function DailyPuzzles({ daily }: { daily: DojoDrillsStats['daily'] }) {
    const most = Math.max(1, ...daily.map((d) => d.puzzles));
    return (
        <Stack direction='row' spacing='2px' sx={{ height: 160, alignItems: 'flex-end' }}>
            {daily.map((d) => (
                <Tooltip
                    key={d.date}
                    title={`${d.date}: ${number(d.puzzles)} puzzles, ${number(d.players)} players, ${number(d.minutes)} min`}
                >
                    <Box
                        data-testid='day'
                        sx={{ flex: 1, height: 1, display: 'flex', alignItems: 'flex-end' }}
                    >
                        <Box
                            sx={{
                                width: 1,
                                height: `${(100 * d.puzzles) / most}%`,
                                minHeight: 2,
                                bgcolor: d.puzzles ? 'primary.main' : 'divider',
                                borderRadius: '2px 2px 0 0',
                            }}
                        />
                    </Box>
                </Tooltip>
            ))}
        </Stack>
    );
}

/** Which drills are used, and how much. */
function UsageTable({ usage }: { usage: DrillUsage[] }) {
    return (
        <Box>
            <Typography variant='h6'>By drill</Typography>
            <TableContainer>
                <Table size='small'>
                    <TableHead>
                        <TableRow>
                            <TableCell>Drill</TableCell>
                            <TableCell align='right'>Players</TableCell>
                            <TableCell align='right'>Opened</TableCell>
                            <TableCell align='right'>Puzzles or runs</TableCell>
                            <TableCell align='right'>Minutes</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {usage.map((u) => (
                            <TableRow key={u.drill} data-testid='usage'>
                                <TableCell>{NAMES[u.drill]}</TableCell>
                                <TableCell align='right'>{number(u.players)}</TableCell>
                                <TableCell align='right'>{number(u.opened)}</TableCell>
                                <TableCell align='right'>{number(u.finished)}</TableCell>
                                <TableCell align='right'>{number(u.minutes)}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </TableContainer>
        </Box>
    );
}

function PuzzleCells({ stats }: { stats: DojoDrillsPuzzleStats }) {
    return (
        <>
            <TableCell align='right'>{number(stats.players)}</TableCell>
            <TableCell align='right'>{number(stats.puzzles)}</TableCell>
            <TableCell align='right'>{percent(stats.solved, stats.puzzles)}</TableCell>
            <TableCell align='right'>{percent(stats.clean, stats.puzzles)}</TableCell>
            <TableCell align='right'>{percent(stats.skipped, stats.puzzles)}</TableCell>
            <TableCell align='right'>{seconds(stats.medianMs)}</TableCell>
        </>
    );
}

/** How each cohort did in a drill. The way of playing is only named where there is a choice. */
function CohortTable({ drill, cohorts }: { drill: DojoDrill; cohorts: DojoDrillsCohortStats[] }) {
    const choice = LEVEL_DRILLS.includes(drill);
    return (
        <TableContainer sx={{ mt: 2 }}>
            <Table size='small'>
                <TableHead>
                    <TableRow>
                        <TableCell>Cohort</TableCell>
                        {choice && <TableCell>Mode</TableCell>}
                        <TableCell align='right'>Players</TableCell>
                        <TableCell align='right'>Puzzles</TableCell>
                        <TableCell align='right'>Without help</TableCell>
                        <TableCell align='right'>Usual time</TableCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    {cohorts.map((c) => (
                        <TableRow key={`${c.cohort}-${c.hard}-${c.coords}`}>
                            <TableCell>{c.cohort}</TableCell>
                            {choice && (
                                <TableCell>
                                    {c.hard ? 'Hard' : 'Normal'}
                                    {c.coords && ', coordinates'}
                                </TableCell>
                            )}
                            <TableCell align='right'>{number(c.players)}</TableCell>
                            <TableCell align='right'>{number(c.puzzles)}</TableCell>
                            <TableCell align='right'>{c.clean}%</TableCell>
                            <TableCell align='right'>{seconds(c.medianMs)}</TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </TableContainer>
    );
}

/** The admin page showing how members use Dojo Drills. */
export function DojoDrillsUsage() {
    const [days, setDays] = useState<number>(30);
    const request = useRequest<DojoDrillsStats>();

    useEffect(() => {
        let current = true;
        request.onStart();
        getDojoDrillsStats(days)
            .then((resp) => current && request.onSuccess(resp.data))
            .catch((err: unknown) => current && request.onFailure(err));
        return () => {
            current = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [days]);

    const stats = request.data;
    return (
        <Container maxWidth='lg' sx={{ py: 5 }}>
            <RequestSnackbar request={request} />
            <Stack
                direction='row'
                sx={{ mb: 3, gap: 2, flexWrap: 'wrap', justifyContent: 'space-between' }}
            >
                <Typography variant='h5'>Drills usage</Typography>
                <ToggleButtonGroup
                    exclusive
                    size='small'
                    value={days}
                    onChange={(_, value: number | null) => value && setDays(value)}
                >
                    {DOJO_DRILLS_STATS_DAYS.map((d) => (
                        <ToggleButton key={d} value={d}>
                            {d} days
                        </ToggleButton>
                    ))}
                </ToggleButtonGroup>
            </Stack>

            {!stats && request.isLoading() && <LoadingPage />}
            {stats && (
                <Stack spacing={4}>
                    <Grid container spacing={2}>
                        <Tile label='Players' value={number(stats.players)} />
                        <Tile label='Came back another day' value={number(stats.returning)} />
                        <Tile label='Puzzles' value={number(stats.puzzles)} />
                        <Tile label='Hours' value={(stats.minutes / 60).toFixed(1)} />
                    </Grid>

                    <Box>
                        <Typography variant='h6' sx={{ mb: 1 }}>
                            Puzzles per day
                        </Typography>
                        <DailyPuzzles daily={stats.daily} />
                    </Box>

                    {stats.usage?.length > 0 && <UsageTable usage={stats.usage} />}

                    {stats.drills.map((d) => (
                        <Box key={d.drill}>
                            <Typography variant='h6'>{DRILL_NAMES[d.drill]}</Typography>
                            <Typography color='text.secondary' sx={{ mb: 1 }}>
                                {d.drill !== 'games' &&
                                    `${number(d.setsStarted)} sets started, ${number(d.setsCleared)} cleared`}
                                {LEVEL_DRILLS.includes(d.drill) &&
                                    ` · ${number(d.analyzed)} analyzed`}
                                {d.drill === 'puzzles' && ` · ${number(d.listened)} listened`}
                            </Typography>
                            <TableContainer>
                                <Table size='small'>
                                    <TableHead>
                                        <TableRow>
                                            <TableCell>Level</TableCell>
                                            <TableCell align='right'>Players</TableCell>
                                            <TableCell align='right'>Puzzles</TableCell>
                                            <TableCell align='right'>Solved</TableCell>
                                            <TableCell align='right'>Without help</TableCell>
                                            <TableCell align='right'>Skipped</TableCell>
                                            <TableCell align='right'>Usual time</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {d.levels.map((l) => (
                                            <TableRow key={l.level}>
                                                <TableCell>{levelName(d.drill, l.level)}</TableCell>
                                                <PuzzleCells stats={l} />
                                            </TableRow>
                                        ))}
                                        <TableRow sx={{ '& td': { fontWeight: 'bold' } }}>
                                            <TableCell>All</TableCell>
                                            <PuzzleCells stats={d} />
                                        </TableRow>
                                    </TableBody>
                                </Table>
                            </TableContainer>
                            {d.cohorts?.length > 0 && (
                                <CohortTable drill={d.drill} cohorts={d.cohorts} />
                            )}
                        </Box>
                    ))}

                    {stats.runs
                        ?.filter((r) => r.cohorts.length > 0)
                        .map((r) => (
                            <Box key={`${r.run}-${r.seconds}-${r.coords}`}>
                                <Typography variant='h6' sx={{ mb: 1 }}>
                                    {RUN_NAMES[r.run]}, {runLength(r.seconds)}
                                    {r.coords && ', with coordinates'}
                                </Typography>
                                <TableContainer>
                                    <Table size='small'>
                                        <TableHead>
                                            <TableRow>
                                                <TableCell>Cohort</TableCell>
                                                <TableCell align='right'>Players</TableCell>
                                                <TableCell align='right'>Runs</TableCell>
                                                <TableCell align='right'>Average score</TableCell>
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            {r.cohorts.map((c) => (
                                                <TableRow key={c.cohort}>
                                                    <TableCell>{c.cohort}</TableCell>
                                                    <TableCell align='right'>
                                                        {number(c.players)}
                                                    </TableCell>
                                                    <TableCell align='right'>
                                                        {number(c.runs)}
                                                    </TableCell>
                                                    <TableCell align='right'>{c.average}</TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </TableContainer>
                            </Box>
                        ))}

                    {stats.hardest.length > 0 && (
                        <Box>
                            <Typography variant='h6' sx={{ mb: 1 }}>
                                Most missed puzzles
                            </Typography>
                            <TableContainer>
                                <Table size='small'>
                                    <TableHead>
                                        <TableRow>
                                            <TableCell>Puzzle</TableCell>
                                            <TableCell>Drill</TableCell>
                                            <TableCell align='right'>Rating</TableCell>
                                            <TableCell align='right'>Missed or skipped</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {stats.hardest.map((p) => (
                                            <TableRow key={`${p.drill}-${p.puzzleId}`}>
                                                <TableCell>
                                                    {p.drill === 'games' ? (
                                                        gameName(p.puzzleId)
                                                    ) : (
                                                        <Link
                                                            href={`https://lichess.org/training/${p.puzzleId}`}
                                                            target='_blank'
                                                            rel='noopener'
                                                        >
                                                            {p.puzzleId}
                                                        </Link>
                                                    )}
                                                </TableCell>
                                                <TableCell>{DRILL_NAMES[p.drill]}</TableCell>
                                                <TableCell align='right'>
                                                    {p.rating || '–'}
                                                </TableCell>
                                                <TableCell align='right'>
                                                    {p.failed} of {p.tries}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                        </Box>
                    )}
                </Stack>
            )}
        </Container>
    );
}
