import { getDojoDrillsStats } from '@/api/dojoDrillsApi';
import { useRequest } from '@/api/Request';
import { Link } from '@/components/navigation/Link';
import {
    DOJO_DRILLS_STATS_DAYS,
    DojoDrill,
    DojoDrillsStats,
    DrillUsage,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/api';
import {
    Alert,
    Box,
    ButtonBase,
    Card,
    CardContent,
    Grid,
    LinearProgress,
    Stack,
    ToggleButton,
    ToggleButtonGroup,
    Typography,
} from '@mui/material';
import { useEffect, useState } from 'react';
import { number } from './StatsLayout';
import { Bar, TrendCard } from './TrendCard';
import { SERIES_COLORS } from './trends';
import { useSetting } from './useSetting';

type Drill = DrillUsage['drill'];

const DRILL_NAMES: Record<Drill, string> = {
    colors: 'Square Color',
    vision: 'Piece Vision',
    mates: 'Mate in One',
    frozen: 'Stepping Stone',
    puzzles: 'Blindfold Puzzles',
    resource: 'Opponent’s Resource',
    games: 'Deep Visualization',
};
const LEVEL_NAMES = ['0–800', '800–1200', '1200–1600', '1600–2000', '2000–2400', '2400+'];
/** The levels of these drills are ratings. The others are numbered. */
const RATED: Drill[] = ['puzzles', 'resource'];
/** How many of the most missed puzzles are listed. */
const MISSED_COUNT = 5;

const share = (part: number, whole: number) => (whole ? Math.round((100 * part) / whole) : 0);
const plural = (n: number, word: string) => `${number(n)} ${word}${n === 1 ? '' : 's'}`;
/** 40 is "40 min" and 90 is "1.5 h". */
const duration = (minutes: number) =>
    minutes < 60
        ? `${minutes} min`
        : `${(minutes / 60).toLocaleString('en-US', { maximumFractionDigits: 1 })} h`;
/** 60 is "1 minute", 180 is "3 minutes" and 90 is "90 seconds". */
const runLength = (s: number) => (s % 60 ? `${s} seconds` : plural(s / 60, 'minute'));

/** One way of looking at how members do in a drill: a bar for each level or cohort. */
interface DrillView {
    label: string;
    /** What the bars show. */
    measure: string;
    /** What a full bar stands for; the largest value unless given. */
    maximum?: number;
    rows: { label: string; value: number; text: string; detail: string }[];
}

/** Returns every way of looking at a drill that has something to show. */
export function viewsOf(stats: DojoDrillsStats, drill: Drill): DrillView[] {
    const runs = stats.runs.filter((r) => r.run === drill && r.cohorts.length > 0);
    if (runs.length > 0) {
        return runs.map((r) => ({
            label: `${runLength(r.seconds)}${r.coords ? ', coordinates' : ''}`,
            measure: 'Average score by cohort',
            rows: r.cohorts.map((c) => ({
                label: c.cohort,
                value: c.average,
                text: `${c.average}`,
                detail: plural(c.players, 'player'),
            })),
        }));
    }

    const puzzles = stats.drills.find((d) => d.drill === drill);
    if (!puzzles) return [];
    const levels: DrillView = {
        label: 'By level',
        measure: 'Puzzles solved',
        maximum: 100,
        rows: puzzles.levels
            .filter((l) => l.puzzles > 0)
            .map((l) => ({
                label: RATED.includes(drill) ? LEVEL_NAMES[l.level - 1] : `Level ${l.level}`,
                value: share(l.solved, l.puzzles),
                text: `${share(l.solved, l.puzzles)}%`,
                detail: plural(l.puzzles, 'puzzle'),
            })),
    };
    // Hard mode and coordinates change how hard a puzzle is, so they are never mixed.
    const cohorts = [false, true].flatMap((hard) =>
        [false, true].map((coords) => ({
            label: `By cohort${hard ? ', hard' : ''}${coords ? ', coordinates' : ''}`,
            measure: 'Solved without help',
            maximum: 100,
            rows: puzzles.cohorts
                .filter((c) => c.hard === hard && c.coords === coords)
                .map((c) => ({
                    label: c.cohort,
                    value: c.clean,
                    text: `${c.clean}%`,
                    detail: plural(c.puzzles, 'puzzle'),
                })),
        })),
    );
    return [levels, ...cohorts].filter((view) => view.rows.length > 0);
}

/** Returns every drill, the most used first. Mate in One was dropped, so it needs to have been used. */
function drillsOf(stats: DojoDrillsStats): DrillUsage[] {
    const unused = (Object.keys(DRILL_NAMES) as Drill[])
        .filter((drill) => drill !== 'mates' && !stats.usage.some((u) => u.drill === drill))
        .map((drill) => ({ drill, players: 0, opened: 0, finished: 0, minutes: 0 }));
    return [...stats.usage, ...unused];
}

/** The Drills tab: how many play the Vision Trainer, which drills, and how well they do. */
export function DrillStats() {
    const [days, setDays] = useSetting<number>('drills.days', 30, DOJO_DRILLS_STATS_DAYS);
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
        <Stack spacing={2} data-testid='admin-drills'>
            <ToggleButtonGroup
                exclusive
                size='small'
                value={days}
                onChange={(_, value: number | null) => value && setDays(value)}
                aria-label='Time range'
            >
                {DOJO_DRILLS_STATS_DAYS.map((d) => (
                    <ToggleButton key={d} value={d} sx={{ px: 1.5 }}>
                        {d} days
                    </ToggleButton>
                ))}
            </ToggleButtonGroup>
            {request.isLoading() && <LinearProgress />}
            {request.isFailure() && <Alert severity='error'>Could not load the drills.</Alert>}
            {stats && <DrillCards stats={stats} />}
        </Stack>
    );
}

function DrillCards({ stats }: { stats: DojoDrillsStats }) {
    const [picked, setPicked] = useState<Drill>();
    const drills = drillsOf(stats);
    const drill = drills.find((d) => d.drill === picked) ?? drills[0];
    const daily = { keys: stats.daily.map((d) => d.date), period: 'day' as const };

    return (
        <Grid container spacing={2}>
            <TrendCard
                {...daily}
                title='Players'
                value={number(stats.players)}
                unit={`${number(stats.returning)} came back another day`}
                help='Players each day'
                series={[
                    {
                        label: 'Players',
                        color: SERIES_COLORS[0],
                        data: stats.daily.map((d) => d.players),
                    },
                ]}
                testId='admin-drills-players'
            />
            <TrendCard
                {...daily}
                title='Time played'
                value={duration(stats.minutes)}
                help='Minutes each day'
                series={[
                    {
                        label: 'Minutes',
                        color: SERIES_COLORS[2],
                        data: stats.daily.map((d) => d.minutes),
                    },
                ]}
                testId='admin-drills-time'
            />
            <DrillList drills={drills} picked={drill.drill} onPick={setPicked} />
            <DrillCard key={drill.drill} stats={stats} usage={drill} />
        </Grid>
    );
}

/** Every drill with a bar for the time spent in it. Picking one shows how members do in it. */
function DrillList({
    drills,
    picked,
    onPick,
}: {
    drills: DrillUsage[];
    picked: Drill;
    onPick: (drill: Drill) => void;
}) {
    const most = Math.max(1, ...drills.map((d) => d.minutes));
    return (
        <Grid size={{ xs: 12, md: 6 }}>
            <Card variant='outlined' sx={{ height: 1 }}>
                <CardContent>
                    <Typography sx={{ fontWeight: 'bold', mb: 1 }}>Drills</Typography>
                    <Stack sx={{ mx: -1 }}>
                        {drills.map((d) => (
                            <ButtonBase
                                key={d.drill}
                                onClick={() => onPick(d.drill)}
                                aria-pressed={d.drill === picked}
                                data-testid='admin-drills-drill'
                                sx={{
                                    display: 'block',
                                    textAlign: 'left',
                                    px: 1,
                                    py: 1,
                                    borderRadius: 1,
                                    bgcolor: d.drill === picked ? 'action.selected' : undefined,
                                    '&:hover': { bgcolor: 'action.hover' },
                                }}
                            >
                                <Stack direction='row' sx={{ gap: 2, mb: 0.75 }}>
                                    <Typography sx={{ mr: 'auto' }}>
                                        {DRILL_NAMES[d.drill]}
                                    </Typography>
                                    <Typography
                                        sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}
                                    >
                                        {plural(d.players, 'player')}
                                    </Typography>
                                    <Typography
                                        sx={{
                                            fontWeight: 'bold',
                                            minWidth: 64,
                                            textAlign: 'right',
                                        }}
                                    >
                                        {duration(d.minutes)}
                                    </Typography>
                                </Stack>
                                <Bar share={(100 * d.minutes) / most} color={SERIES_COLORS[2]} />
                            </ButtonBase>
                        ))}
                    </Stack>
                </CardContent>
            </Card>
        </Grid>
    );
}

function Fact({ label, value }: { label: string; value: string }) {
    return (
        <Box>
            <Typography variant='h5' component='p' sx={{ fontWeight: 'bold' }}>
                {value}
            </Typography>
            <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                {label}
            </Typography>
        </Box>
    );
}

/** How members do in one drill. */
function DrillCard({ stats, usage }: { stats: DojoDrillsStats; usage: DrillUsage }) {
    const [viewIndex, setViewIndex] = useState(0);
    const views = viewsOf(stats, usage.drill);
    const view = views[viewIndex] ?? views[0];
    const puzzles = stats.drills.find((d) => d.drill === usage.drill);
    const missed = stats.hardest.filter((p) => p.drill === usage.drill).slice(0, MISSED_COUNT);
    const largest = view?.maximum ?? Math.max(1, ...(view?.rows.map((r) => r.value) ?? []));

    return (
        <Grid size={{ xs: 12, md: 6 }}>
            <Card variant='outlined' sx={{ height: 1 }} data-testid='admin-drills-picked'>
                <CardContent>
                    <Typography sx={{ fontWeight: 'bold', mb: 1 }}>
                        {DRILL_NAMES[usage.drill]}
                    </Typography>
                    <Stack direction='row' sx={{ flexWrap: 'wrap', columnGap: 4, rowGap: 1 }}>
                        <Fact
                            label={puzzles ? 'puzzles played' : 'runs played'}
                            value={number(usage.finished)}
                        />
                        {puzzles && puzzles.puzzles > 0 && (
                            <>
                                <Fact
                                    label='solved'
                                    value={`${share(puzzles.solved, puzzles.puzzles)}%`}
                                />
                                {puzzles.medianMs > 0 && (
                                    <Fact
                                        label='usual time'
                                        value={`${Math.round(puzzles.medianMs / 1000)} s`}
                                    />
                                )}
                            </>
                        )}
                    </Stack>

                    {!view && (
                        <Typography sx={{ color: 'text.secondary', mt: 3 }}>
                            No results yet.
                        </Typography>
                    )}
                    {view && (
                        <>
                            {views.length > 1 && (
                                <ToggleButtonGroup
                                    exclusive
                                    size='small'
                                    value={views.indexOf(view)}
                                    onChange={(_, value: number | null) =>
                                        value !== null && setViewIndex(value)
                                    }
                                    sx={{ mt: 2, flexWrap: 'wrap' }}
                                >
                                    {views.map((v, i) => (
                                        <ToggleButton key={v.label} value={i} sx={{ py: 0.25 }}>
                                            {v.label}
                                        </ToggleButton>
                                    ))}
                                </ToggleButtonGroup>
                            )}
                            <Typography sx={{ fontWeight: 'bold', mt: 2, mb: 1 }}>
                                {view.measure}
                            </Typography>
                            <Stack spacing={1}>
                                {view.rows.map((row) => (
                                    <Stack
                                        key={row.label}
                                        direction='row'
                                        sx={{ alignItems: 'center', gap: 1.5 }}
                                        data-testid='admin-drills-row'
                                    >
                                        <Typography variant='body2' sx={{ width: 88 }}>
                                            {row.label}
                                        </Typography>
                                        <Box sx={{ flexGrow: 1 }}>
                                            <Bar
                                                share={(100 * row.value) / largest}
                                                color={SERIES_COLORS[0]}
                                            />
                                        </Box>
                                        <Typography
                                            variant='body2'
                                            sx={{
                                                fontWeight: 'bold',
                                                width: 44,
                                                textAlign: 'right',
                                            }}
                                        >
                                            {row.text}
                                        </Typography>
                                        <Typography
                                            variant='caption'
                                            sx={{ color: 'text.secondary', width: 80 }}
                                        >
                                            {row.detail}
                                        </Typography>
                                    </Stack>
                                ))}
                            </Stack>
                        </>
                    )}

                    {missed.length > 0 && (
                        <>
                            <Typography sx={{ fontWeight: 'bold', mt: 3, mb: 1 }}>
                                Most missed
                            </Typography>
                            {missed.map((p) => (
                                <Stack key={p.puzzleId} direction='row' sx={{ gap: 2, py: 0.25 }}>
                                    <Typography variant='body2' sx={{ mr: 'auto' }}>
                                        <PuzzleName drill={p.drill} id={p.puzzleId} />
                                    </Typography>
                                    <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                                        {p.failed} of {p.tries} missed
                                    </Typography>
                                </Stack>
                            ))}
                        </>
                    )}
                </CardContent>
            </Card>
        </Grid>
    );
}

function PuzzleName({ drill, id }: { drill: DojoDrill; id: string }) {
    // A game is saved as "White|Black|event|move".
    if (drill === 'games') return id.split('|').slice(0, 2).join(' – ');
    return (
        <Link href={`https://lichess.org/training/${id}`} target='_blank' rel='noopener'>
            {id}
        </Link>
    );
}
