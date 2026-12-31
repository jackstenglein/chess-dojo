import { getAdminUsage } from '@/api/userApi';
import {
    ADMIN_PAID_TIERS,
    ADMIN_TACTICS_TOOLS,
    AdminPaidTier,
    AdminResults,
    AdminTacticsTool,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import {
    Alert,
    Box,
    Card,
    CardContent,
    LinearProgress,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    ToggleButton,
    ToggleButtonGroup,
    Typography,
} from '@mui/material';
import { ReactNode, useEffect, useMemo, useState } from 'react';
import {
    bucketDays,
    Buckets,
    Change,
    LineCard,
    perPeriod,
    RangeControls,
    RANGES,
    share,
    sum,
    TIER_INFO,
} from './Overview';
import { formatPercent, Period, PERIOD_UNITS } from './statsFormat';
import { number } from './StatsLayout';
import { useSetting } from './useSetting';

/** Which members a section counts. */
type Audience = 'all' | 'paid' | 'free';

const CATEGORY_COLORS: Record<string, string> = {
    'Games + Analysis': '#5b7cfa',
    Tactics: '#f08a5d',
    'Middlegames + Strategy': '#4fc3a1',
    Endgame: '#f5c451',
    Opening: '#b08bf0',
    'Non-Dojo': '#b8bcc4',
    'Welcome to the Dojo': '#e87fb4',
    Other: '#7d8590',
};

const TACTICS_INFO: Record<AdminTacticsTool, { label: string; unit: string; color: string }> = {
    rush: { label: 'Dojo Rush', unit: 'runs', color: '#f08a5d' },
    checkmate: { label: 'Checkmate Trainer', unit: 'puzzles', color: '#5b7cfa' },
    mateInOne: { label: 'Mate in One', unit: 'runs', color: '#4fc3a1' },
    squareColors: { label: 'Square Colors', unit: 'runs', color: '#f5c451' },
    forger: { label: 'Tactics Forger', unit: 'sets', color: '#b08bf0' },
    vision: { label: 'Vision Trainer', unit: 'puzzles and runs', color: '#e87fb4' },
};

const SYSTEM_NAMES: Record<string, string> = {
    CHESSCOM: 'Chess.com',
    LICHESS: 'Lichess',
    USCF: 'US Chess',
    FIDE: 'FIDE',
    ECF: 'ECF',
    CFC: 'CFC',
    DWZ: 'DWZ',
    ACF: 'ACF',
    KNSB: 'KNSB',
    CUSTOM: 'Custom',
    CUSTOM_2: 'Custom 2',
    CUSTOM_3: 'Custom 3',
};
const SYSTEM_COLORS = ['#5b7cfa', '#4fc3a1', '#f5c451', '#f08a5d', '#b08bf0', '#b8bcc4'];

const hours = (minutes: number) => Math.round(minutes / 60);
const signed = (value: number) =>
    `${value > 0 ? '+' : value < 0 ? '−' : ''}${number(Math.abs(value))}`;
/** Adds daily arrays together, day by day. */
const addUp = (arrays: number[][], length: number) =>
    arrays.reduce(
        (all, values) => all.map((value, i) => value + (values[i] ?? 0)),
        new Array<number>(length).fill(0),
    );
/** The daily values of the members asked for. */
const audienceOf = (
    split: Record<'paid' | 'free', number[]>,
    audience: Audience,
    length: number,
) => (audience === 'all' ? addUp([split.paid, split.free], length) : split[audience]);

function AudienceToggle({
    value,
    onChange,
    testId,
}: {
    value: Audience;
    onChange: (value: Audience) => void;
    testId: string;
}) {
    return (
        <ToggleButtonGroup
            size='small'
            exclusive
            value={value}
            onChange={(_, next: Audience | null) => next && onChange(next)}
            data-testid={testId}
        >
            <ToggleButton value='all'>All</ToggleButton>
            <ToggleButton value='paid'>Paid</ToggleButton>
            <ToggleButton value='free'>Free</ToggleButton>
        </ToggleButtonGroup>
    );
}

/** One of the big totals at the top. */
function Total({
    label,
    value,
    current,
    previous,
    testId,
}: {
    label: string;
    value: string;
    current: number;
    previous?: number;
    testId: string;
}) {
    return (
        <Card variant='outlined' sx={{ flex: '1 1 200px' }} data-testid={testId}>
            <CardContent>
                <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                    {label}
                </Typography>
                <Typography variant='h4' sx={{ fontWeight: 'bold', my: 0.5 }}>
                    {value}
                </Typography>
                <Change current={current} previous={previous} />
            </CardContent>
        </Card>
    );
}

/** A table of names and amounts, each with a bar for its share of the whole. */
function ShareTable({
    rows,
    nameHeader,
    amountHeader,
    format,
    testId,
}: {
    rows: { name: string; amount: number; color?: string }[];
    nameHeader: string;
    amountHeader: string;
    format: (amount: number) => string;
    testId: string;
}) {
    const total = sum(rows.map((row) => row.amount));
    const largest = Math.max(1, ...rows.map((row) => row.amount));
    return (
        <TableContainer>
            <Table size='small' data-testid={testId}>
                <TableHead>
                    <TableRow>
                        <TableCell>{nameHeader}</TableCell>
                        <TableCell align='right'>{amountHeader}</TableCell>
                        <TableCell align='right'>Share</TableCell>
                        <TableCell sx={{ width: '40%' }} />
                    </TableRow>
                </TableHead>
                <TableBody>
                    {rows.map((row) => (
                        <TableRow key={row.name}>
                            <TableCell sx={{ fontWeight: 'bold' }}>{row.name}</TableCell>
                            <TableCell align='right'>{format(row.amount)}</TableCell>
                            <TableCell align='right'>
                                {formatPercent(share(row.amount, total))}
                            </TableCell>
                            <TableCell>
                                <Box
                                    sx={{
                                        height: 10,
                                        borderRadius: 1,
                                        width: `${(row.amount / largest) * 100}%`,
                                        minWidth: row.amount > 0 ? 2 : 0,
                                        bgcolor: row.color ?? 'primary.main',
                                    }}
                                />
                            </TableCell>
                        </TableRow>
                    ))}
                    {rows.length === 0 && (
                        <TableRow>
                            <TableCell colSpan={4} sx={{ color: 'text.secondary' }}>
                                Nothing logged in this range.
                            </TableCell>
                        </TableRow>
                    )}
                </TableBody>
            </Table>
        </TableContainer>
    );
}

function TableCard({
    title,
    subtitle,
    action,
    children,
}: {
    title: string;
    subtitle: string;
    action?: ReactNode;
    children: ReactNode;
}) {
    return (
        <Card variant='outlined'>
            <CardContent>
                <Stack
                    direction='row'
                    sx={{ alignItems: 'start', flexWrap: 'wrap', gap: 2, mb: 1.5 }}
                >
                    <Box sx={{ mr: 'auto' }}>
                        <Typography variant='h6' sx={{ fontWeight: 'bold' }}>
                            {title}
                        </Typography>
                        <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                            {subtitle}
                        </Typography>
                    </Box>
                    {action}
                </Stack>
                {children}
            </CardContent>
        </Card>
    );
}

/**
 * The Results tab: what members achieved while they had a paid subscription
 * (rating points, hours, tasks, graduations, progress by unit), which task
 * categories get the most time, and how much the tactics trainers are used.
 */
export function Results() {
    const [rangeIndex, setRangeIndex] = useSetting(
        'results.Results.rangeIndex',
        5,
        RANGES.map((_, i) => i),
    );
    const [grouping, setGrouping] = useSetting<Period>(
        'results.Results.grouping',
        RANGES[5].grouping,
    );
    const [ratingBy, setRatingBy] = useSetting<'tier' | 'system'>(
        'results.Results.ratingBy',
        'tier',
    );
    const [categoryAudience, setCategoryAudience] = useSetting<Audience>(
        'results.Results.categoryAudience',
        'all',
    );
    const [tacticsAudience, setTacticsAudience] = useSetting<Audience>(
        'results.Results.tacticsAudience',
        'all',
    );
    const [tacticsMetric, setTacticsMetric] = useSetting<'attempts' | 'time'>(
        'results.Results.tacticsMetric',
        'attempts',
    );
    const [results, setResults] = useState<AdminResults>();
    const [failed, setFailed] = useState(false);
    const range = RANGES[rangeIndex];

    useEffect(() => {
        let current = true;
        getAdminUsage({ period: 'day', tier: 'all', cohort: '', window: '', only: 'results' })
            .then((resp) => {
                if (!current) return;
                setResults(resp.data.results);
                setFailed(!resp.data.results);
            })
            .catch(() => current && setFailed(true));
        return () => {
            current = false;
        };
    }, []);

    const length = results?.days ?? 0;
    const buckets: Buckets | undefined = useMemo(
        () =>
            results ? bucketDays(results.firstDay, results.days, range.days, grouping) : undefined,
        [results, range, grouping],
    );

    if (failed) {
        return (
            <Alert severity='warning'>
                The results could not be loaded. They are built every night.
            </Alert>
        );
    }
    if (!results || !buckets) return <LinearProgress />;

    const { keys, from, previousFrom } = buckets;
    const unit = PERIOD_UNITS[grouping];
    const inRange = (values: number[]) => sum(values.slice(from));
    const before = (values: number[]) =>
        previousFrom >= 0 ? sum(values.slice(previousFrom, from)) : undefined;
    const allTiers = (byTier: Record<AdminPaidTier, number[]>) =>
        addUp(
            ADMIN_PAID_TIERS.map((tier) => byTier[tier]),
            length,
        );
    const tierLines = (
        byTier: Record<AdminPaidTier, number[]>,
        scale: (value: number) => number,
        format: (value: number) => string,
    ) =>
        ADMIN_PAID_TIERS.map((tier) => ({
            key: tier,
            ...TIER_INFO[tier],
            data: perPeriod(byTier[tier], buckets).map(scale),
            headline: format(scale(inRange(byTier[tier]))),
        }));
    const same = (value: number) => value;

    const rating = allTiers(results.ratingPoints);
    const minutes = allTiers(results.minutes);
    const tasks = allTiers(results.tasksCompleted);
    const graduations = allTiers(results.graduations);

    const systems = Object.entries(results.ratingBySystem)
        .map(([system, values]) => ({ system, values, total: inRange(values) }))
        .sort((a, b) => Math.abs(b.total) - Math.abs(a.total));
    const systemLines = systems.slice(0, SYSTEM_COLORS.length).map((s, i) => ({
        key: s.system,
        label: SYSTEM_NAMES[s.system] ?? s.system,
        color: SYSTEM_COLORS[i],
        data: perPeriod(s.values, buckets),
        headline: signed(s.total),
    }));

    const unitRows = Object.entries(results.units)
        .map(([name, values]) => ({ name, amount: inRange(values) }))
        .filter((row) => row.amount > 0)
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 10);

    const categoryNames = [
        ...new Set([
            ...Object.keys(results.categoryMinutes.paid),
            ...Object.keys(results.categoryMinutes.free),
        ]),
    ];
    const categories = categoryNames
        .map((name) => {
            const values = audienceOf(
                {
                    paid: results.categoryMinutes.paid[name] ?? [],
                    free: results.categoryMinutes.free[name] ?? [],
                },
                categoryAudience,
                length,
            );
            return { name, values, amount: inRange(values), color: CATEGORY_COLORS[name] };
        })
        .filter((category) => category.amount > 0)
        .sort((a, b) => b.amount - a.amount);

    // Numbers built before a trainer or its time was added do not have them.
    const byTime = tacticsMetric === 'time' && !!results.tacticsMinutes;
    const tacticsSource = byTime ? results.tacticsMinutes : results.tactics;
    const tactics = ADMIN_TACTICS_TOOLS.filter(
        (tool) =>
            tacticsSource?.[tool] &&
            (tool !== 'forger' || byTime || results.forgerCountUnit === 'sets'),
    ).map((tool) => {
        const values = audienceOf(
            tacticsSource?.[tool] ?? { paid: [], free: [] },
            tacticsAudience,
            length,
        );
        return { tool, values, ...TACTICS_INFO[tool] };
    });
    /** Minutes as hours, to one decimal. */
    const tacticsHours = (minutes: number) => Math.round(minutes / 6) / 10;
    const formatTactics = byTime
        ? (hours: number) => `${hours.toLocaleString('en-US', { maximumFractionDigits: 1 })} h`
        : number;
    const audienceName = { all: 'all members', paid: 'paid members', free: 'free members' };

    return (
        <Stack spacing={3}>
            <RangeControls
                rangeIndex={rangeIndex}
                grouping={grouping}
                length={length}
                builtAt={results.builtAt}
                onChange={(index, g) => {
                    setRangeIndex(index);
                    setGrouping(g);
                }}
            />

            <Box>
                <Typography variant='h6' sx={{ fontWeight: 'bold' }}>
                    While subscribed, in {range.name}
                </Typography>
                <Typography variant='body2' sx={{ color: 'text.secondary', mb: 1.5 }}>
                    What members did on the days they had a paid subscription.{' '}
                    {number(results.members)} members have had one; ratings could be measured for{' '}
                    {number(results.ratingMembers)} of them.
                </Typography>
                <Stack direction='row' sx={{ flexWrap: 'wrap', gap: 2 }}>
                    <Total
                        label='Rating points gained'
                        value={signed(inRange(rating))}
                        current={inRange(rating)}
                        previous={before(rating)}
                        testId='admin-results-total-rating'
                    />
                    <Total
                        label='Hours logged'
                        value={number(hours(inRange(minutes)))}
                        current={hours(inRange(minutes))}
                        previous={
                            before(minutes) === undefined ? undefined : hours(before(minutes) ?? 0)
                        }
                        testId='admin-results-total-hours'
                    />
                    <Total
                        label='Tasks completed'
                        value={number(inRange(tasks))}
                        current={inRange(tasks)}
                        previous={before(tasks)}
                        testId='admin-results-total-tasks'
                    />
                    <Total
                        label='Graduations'
                        value={number(inRange(graduations))}
                        current={inRange(graduations)}
                        previous={before(graduations)}
                        testId='admin-results-total-graduations'
                    />
                </Stack>
            </Box>

            <LineCard
                title='Rating points gained'
                subtitle={`Points gained minus points lost per ${unit} while subscribed, added up over every rating system a member tracks.`}
                keys={keys}
                grouping={grouping}
                format={signed}
                negative
                lines={
                    ratingBy === 'tier'
                        ? tierLines(results.ratingPoints, same, signed)
                        : systemLines
                }
                action={
                    <ToggleButtonGroup
                        size='small'
                        exclusive
                        value={ratingBy}
                        onChange={(_, value: 'tier' | 'system' | null) =>
                            value && setRatingBy(value)
                        }
                        data-testid='admin-results-rating-by'
                    >
                        <ToggleButton value='tier'>By tier</ToggleButton>
                        <ToggleButton value='system'>By rating system</ToggleButton>
                    </ToggleButtonGroup>
                }
                testId='admin-results-rating'
            />

            <LineCard
                title='Hours logged'
                subtitle={`Hours of training logged per ${unit} while subscribed, by tier.`}
                keys={keys}
                grouping={grouping}
                format={number}
                lines={tierLines(results.minutes, hours, number)}
                testId='admin-results-hours'
            />

            <LineCard
                title='Tasks completed'
                subtitle={`Training tasks finished per ${unit} while subscribed, by tier.`}
                keys={keys}
                grouping={grouping}
                format={number}
                whole
                lines={tierLines(results.tasksCompleted, same, number)}
                testId='admin-results-tasks'
            />

            <LineCard
                title='Graduations'
                subtitle={`Cohort graduations per ${unit} while subscribed, by tier.`}
                keys={keys}
                grouping={grouping}
                format={number}
                whole
                lines={tierLines(results.graduations, same, number)}
                testId='admin-results-graduations'
            />

            <TableCard
                title='Work done'
                subtitle={`Progress logged on the Dojo's own tasks while subscribed, in ${range.name}, by what each task counts. Custom tasks are left out.`}
            >
                <ShareTable
                    rows={unitRows}
                    nameHeader='Counted in'
                    amountHeader='Logged'
                    format={number}
                    testId='admin-results-units'
                />
            </TableCard>

            <TableCard
                title='Most popular categories'
                subtitle={`Hours logged in each task category by ${audienceName[categoryAudience]}, in ${range.name}.`}
                action={
                    <AudienceToggle
                        value={categoryAudience}
                        onChange={setCategoryAudience}
                        testId='admin-results-category-audience'
                    />
                }
            >
                <ShareTable
                    rows={categories.map((c) => ({ ...c, amount: hours(c.amount) }))}
                    nameHeader='Category'
                    amountHeader='Hours'
                    format={number}
                    testId='admin-results-categories'
                />
            </TableCard>

            {categories.length > 0 && (
                <LineCard
                    title='Categories over time'
                    subtitle={`Hours logged per ${unit} in each category by ${audienceName[categoryAudience]}.`}
                    keys={keys}
                    grouping={grouping}
                    format={number}
                    lines={categories.map((c) => ({
                        key: c.name,
                        label: c.name,
                        color: c.color ?? '#7d8590',
                        data: perPeriod(c.values, buckets).map(hours),
                        headline: number(hours(c.amount)),
                    }))}
                    testId='admin-results-categories-chart'
                />
            )}

            <LineCard
                title='Tactics trainers'
                subtitle={
                    byTime
                        ? `Hours spent in each trainer per ${unit} by ${audienceName[tacticsAudience]}.`
                        : `Runs, puzzles, or completed sets per ${unit} by ${audienceName[tacticsAudience]}.`
                }
                keys={keys}
                grouping={grouping}
                format={formatTactics}
                whole={!byTime}
                lines={tactics.map((t) => {
                    const amount = (minutes: number) => (byTime ? tacticsHours(minutes) : minutes);
                    const previous = before(t.values);
                    return {
                        key: t.tool,
                        label: t.label,
                        color: t.color,
                        data: perPeriod(t.values, buckets).map(amount),
                        headline: `${formatTactics(amount(inRange(t.values)))}${byTime ? '' : ` ${t.unit}`}`,
                        note: (
                            <Change
                                current={amount(inRange(t.values))}
                                previous={previous === undefined ? undefined : amount(previous)}
                            />
                        ),
                    };
                })}
                action={
                    <Stack direction='row' sx={{ gap: 1.5, flexWrap: 'wrap' }}>
                        {results.tacticsMinutes && (
                            <ToggleButtonGroup
                                size='small'
                                exclusive
                                value={tacticsMetric}
                                onChange={(_, next: 'attempts' | 'time' | null) =>
                                    next && setTacticsMetric(next)
                                }
                                data-testid='admin-results-tactics-metric'
                            >
                                <ToggleButton value='attempts'>Attempts</ToggleButton>
                                <ToggleButton value='time'>Time spent</ToggleButton>
                            </ToggleButtonGroup>
                        )}
                        <AudienceToggle
                            value={tacticsAudience}
                            onChange={setTacticsAudience}
                            testId='admin-results-tactics-audience'
                        />
                    </Stack>
                }
                testId='admin-results-tactics'
            />
        </Stack>
    );
}
