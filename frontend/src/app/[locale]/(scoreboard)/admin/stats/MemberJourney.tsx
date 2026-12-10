import { getAdminUsage } from '@/api/userApi';
import {
    ADMIN_PAID_TIERS,
    ADMIN_STARTER_GROUPS,
    AdminJourneyGroup,
    AdminJourneyRate,
    AdminMemberJourney,
    AdminPaidTier,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import {
    Alert,
    Box,
    Card,
    CardContent,
    Chip,
    LinearProgress,
    MenuItem,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TextField,
    Typography,
} from '@mui/material';
import { ReactNode, useEffect, useState } from 'react';
import { Line, LineCard, share } from './Overview';
import { formatPercent } from './statsFormat';
import { number } from './StatsLayout';
import { useSetting } from './useSetting';

const COLORS = ['#5b7cfa', '#4fc3a1', '#ec6fa8', '#f5c451', '#b08bf0'];
const TIERS = { BASIC: 'Basic', LECTURE: 'Lectures', GAME_REVIEW: 'Game Review' };

function rateText({ count, eligible }: AdminJourneyRate) {
    return eligible ? formatPercent(share(count, eligible)) : '—';
}

function rateLine(label: string, color: string, rows: (AdminJourneyRate | undefined)[]): Line {
    return {
        key: label,
        label,
        color,
        data: rows.map((row) => (row?.eligible ? share(row.count, row.eligible) : null)),
        tooltip: (_, i) => {
            const row = rows[i];
            return row ? `${rateText(row)} (${number(row.count)} of ${number(row.eligible)})` : '';
        },
    };
}

function Guidance({ watch, experiment }: { watch: string; experiment: string }) {
    return (
        <Stack
            sx={{
                gap: 0.5,
                px: 2,
                py: 1.5,
                borderLeft: 3,
                borderColor: 'primary.main',
                bgcolor: 'action.hover',
                borderRadius: 1,
            }}
        >
            <Typography variant='body2'>
                <strong>Watch for</strong> {watch}
            </Typography>
            <Typography variant='body2'>
                <strong>Try</strong> {experiment}
            </Typography>
        </Stack>
    );
}

function JourneyChart({
    title,
    subtitle,
    months,
    lines,
    action,
    watch,
    experiment,
    emptyMessage,
}: {
    title: string;
    subtitle: string;
    months: string[];
    lines: Line[];
    action?: ReactNode;
    watch: string;
    experiment: string;
    emptyMessage?: string;
}) {
    return (
        <Stack sx={{ gap: 1 }}>
            <LineCard
                title={title}
                subtitle={subtitle}
                keys={months}
                lines={lines}
                action={action}
                testId={`member-journey-${title.toLowerCase().replaceAll(' ', '-')}`}
                grouping='month'
                format={(value) => `${Math.round(value)}%`}
                maximum={100}
                emptyMessage={
                    emptyMessage ??
                    (lines.some((line) => line.data.some((value) => value !== null))
                        ? undefined
                        : 'No eligible members in this range yet.')
                }
            />
            <Guidance watch={watch} experiment={experiment} />
        </Stack>
    );
}

export function MemberJourney() {
    const [snapshot, setSnapshot] = useState<{ builtAt: string; journey?: AdminMemberJourney }>();
    const [failed, setFailed] = useState(false);
    const [group, setGroup] = useSetting<AdminJourneyGroup>('journey.MemberJourney.group', 'all');
    const [months, setMonths] = useSetting('journey.MemberJourney.months', 24);
    const [tier, setTier] = useSetting<AdminPaidTier | 'all'>('journey.MemberJourney.tier', 'all');
    const [interval, setInterval] = useSetting<'month' | 'year'>(
        'journey.MemberJourney.interval',
        'month',
    );

    useEffect(() => {
        let current = true;
        getAdminUsage({ period: 'day', tier: 'all', cohort: '', window: '', only: 'dashboard' })
            .then(({ data }) => {
                if (!current) return;
                if (!data.dashboard) setFailed(true);
                else
                    setSnapshot({
                        builtAt: data.dashboard.builtAt,
                        journey: data.dashboard.memberJourney,
                    });
            })
            .catch(() => current && setFailed(true));
        return () => {
            current = false;
        };
    }, []);

    if (failed)
        return <Alert severity='warning'>The member journey snapshot could not be loaded.</Alert>;
    if (!snapshot) return <LinearProgress />;
    if (!snapshot.journey)
        return (
            <Alert severity='info'>
                Member journey data will appear after the next dashboard snapshot is built.
            </Alert>
        );
    const { journey } = snapshot;

    const end = snapshot.builtAt.slice(0, 7);
    const startDate = new Date(`${end}-01T00:00:00Z`);
    startDate.setUTCMonth(startDate.getUTCMonth() - months + 1);
    const start = startDate.toISOString().slice(0, 7);
    const keys = Array.from({ length: months }, (_, index) => {
        const date = new Date(startDate);
        date.setUTCMonth(date.getUTCMonth() + index);
        return date.toISOString().slice(0, 7);
    });
    const byMonth = new Map(journey.ratingGroups[group]?.map((row) => [row.month, row]));
    const rows = keys.map((key) => byMonth.get(key));
    const categories = new Map<string, number>();
    for (const row of rows) {
        for (const [category, count] of Object.entries(row?.firstTasks ?? {})) {
            categories.set(category, (categories.get(category) ?? 0) + count);
        }
    }
    const topCategories = [...categories].sort((a, b) => b[1] - a[1]).slice(0, 5);

    const starterTasks = journey.starterTasks[group] ?? [];
    const renewalRows = new Map<
        string,
        Record<'renewed' | 'canceled' | 'failed' | 'other', number>
    >();
    for (const row of journey.renewals ?? []) {
        if (
            row.month < start ||
            (group !== 'all' && row.ratingGroup !== group) ||
            row.interval !== interval ||
            (tier !== 'all' && row.tier !== tier)
        )
            continue;
        const totals = renewalRows.get(row.month) ?? {
            renewed: 0,
            canceled: 0,
            failed: 0,
            other: 0,
        };
        totals.renewed += row.renewed;
        totals.canceled += row.canceled;
        totals.failed += row.failed;
        totals.other += row.other;
        renewalRows.set(row.month, totals);
    }

    const eligible = rows.reduce((sum, row) => sum + (row?.activation.eligible ?? 0), 0);
    const activated = rows.reduce((sum, row) => sum + (row?.activation.count ?? 0), 0);
    const retentionGroups = rows.flatMap((row) => (row ? Object.values(row.retention) : []));
    const retained = retentionGroups.reduce((sum, row) => sum + row.count, 0);
    const retentionEligible = retentionGroups.reduce((sum, row) => sum + row.eligible, 0);

    return (
        <Stack sx={{ gap: 3, pb: 3 }} data-testid='admin-member-journey'>
            <Card variant='outlined' sx={{ bgcolor: 'action.hover', borderRadius: 3 }}>
                <CardContent>
                    <Stack
                        direction={{ xs: 'column', md: 'row' }}
                        sx={{
                            justifyContent: 'space-between',
                            alignItems: { md: 'start' },
                            gap: 2,
                        }}
                    >
                        <Box>
                            <Typography variant='h5' sx={{ fontWeight: 700 }}>
                                Member journey
                            </Typography>
                            <Typography color='text.secondary' variant='body2'>
                                Follow new accounts from their first training task through their
                                first subscription renewal.
                            </Typography>
                        </Box>
                        <Stack direction='row' sx={{ gap: 1, flexWrap: 'wrap' }}>
                            <TextField
                                select
                                label='Months shown'
                                size='small'
                                value={months}
                                onChange={(event) => setMonths(Number(event.target.value))}
                                sx={{ minWidth: 130 }}
                            >
                                {[6, 12, 24].map((value) => (
                                    <MenuItem key={value} value={value}>
                                        {value} months
                                    </MenuItem>
                                ))}
                            </TextField>
                            <TextField
                                select
                                label='Rating group'
                                size='small'
                                value={group}
                                onChange={(event) =>
                                    setGroup(event.target.value as AdminJourneyGroup)
                                }
                                sx={{ minWidth: 155 }}
                            >
                                <MenuItem value='all'>All rating groups</MenuItem>
                                {ADMIN_STARTER_GROUPS.map((group) => (
                                    <MenuItem key={group} value={group}>
                                        {group}
                                    </MenuItem>
                                ))}
                            </TextField>
                        </Stack>
                    </Stack>
                    <Box
                        sx={{
                            mt: 2,
                            display: 'grid',
                            gap: 2,
                            gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' },
                        }}
                    >
                        {[
                            {
                                label: 'Eligible new accounts',
                                value: number(eligible),
                                note: 'At least 7 days since sign-up',
                            },
                            {
                                label: 'First-week activation',
                                value: rateText({ count: activated, eligible }),
                                note: `${number(activated)} completed a task`,
                            },
                            {
                                label: 'Week-four return',
                                value: rateText({ count: retained, eligible: retentionEligible }),
                                note: `${number(retained)} of ${number(retentionEligible)} activated members`,
                            },
                        ].map(({ label, value, note }) => (
                            <Box
                                key={label}
                                sx={{
                                    p: 1.5,
                                    bgcolor: 'background.paper',
                                    border: 1,
                                    borderColor: 'divider',
                                    borderRadius: 2,
                                }}
                            >
                                <Typography variant='body2'>{label}</Typography>
                                <Typography
                                    variant='h4'
                                    sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
                                >
                                    {value}
                                </Typography>
                                <Typography variant='caption' color='text.secondary'>
                                    {note}
                                </Typography>
                            </Box>
                        ))}
                    </Box>
                </CardContent>
            </Card>

            <JourneyChart
                title='Paid conversion by sign-up month'
                subtitle='Share of new accounts by time to first successful Stripe payment. The 90–360 day window starts after day 90. More than 1 year counts payments after the first anniversary through the snapshot date, so older cohorts have more follow-up.'
                months={keys}
                lines={(
                    [
                        [7, 'Within 7 days'],
                        [30, 'Within 30 days'],
                        [90, 'Within 90 days'],
                        ['days90To360', '90–360 days'],
                        ['afterOneYear', 'More than 1 year'],
                    ] as const
                ).map(([window, label], index) =>
                    rateLine(
                        label,
                        COLORS[index],
                        rows.map((row) => row?.conversion?.[window]),
                    ),
                )}
                emptyMessage={
                    journey.renewals === undefined
                        ? 'Payment data is unavailable in this snapshot.'
                        : undefined
                }
                watch='A sustained drop at 7 days with steady 90-day conversion may mean members are taking longer to decide.'
                experiment='Test a clearer upgrade prompt after the first completed task. Compare mature sign-up cohorts and their sample sizes.'
            />

            <Stack sx={{ gap: 1 }}>
                <JourneyChart
                    title='First-week training activation'
                    subtitle='Share of new accounts that completed a logged training task within 7 days. Rating groups use the current account cohort.'
                    months={keys}
                    lines={[
                        rateLine(
                            'Completed a task',
                            COLORS[0],
                            rows.map((row) => row?.activation),
                        ),
                    ]}
                    watch='Look for low activation in rating groups with enough sign-ups to compare.'
                    experiment='Offer those groups one short, clearly labeled first task and compare first-week completion before and after.'
                />
                {topCategories.length > 0 && (
                    <Stack direction='row' sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                        <Typography variant='body2' color='text.secondary'>
                            Most common first task categories
                        </Typography>
                        {topCategories.map(([category, count]) => (
                            <Chip
                                key={category}
                                size='small'
                                variant='outlined'
                                label={`${category.replaceAll('_', ' ')} · ${number(count)}`}
                            />
                        ))}
                    </Stack>
                )}
            </Stack>

            <Stack sx={{ gap: 1 }}>
                <Card variant='outlined'>
                    <CardContent>
                        <Typography variant='h6' sx={{ fontWeight: 'bold' }}>
                            Starter Plan task drop-off
                        </Typography>
                        <Typography variant='body2' color='text.secondary' sx={{ mb: 2 }}>
                            Includes all dates since launch. Time starts at the first dated Starter
                            Plan completion. Historical task unlock dates are unavailable.
                        </Typography>
                        {starterTasks.length === 0 ? (
                            <Typography variant='body2'>
                                No dated Starter Plan activity is available yet.
                            </Typography>
                        ) : (
                            <TableContainer>
                                <Table size='small'>
                                    <TableHead>
                                        <TableRow>
                                            <TableCell>Task</TableCell>
                                            <TableCell align='right'>Assigned</TableCell>
                                            <TableCell align='right'>Done within 7 days</TableCell>
                                            <TableCell align='right'>Done to date</TableCell>
                                            <TableCell align='right'>Median days</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {starterTasks.map((task) => (
                                            <TableRow key={task.name}>
                                                <TableCell component='th' scope='row'>
                                                    {task.name}
                                                </TableCell>
                                                <TableCell align='right'>
                                                    {number(task.assigned)}
                                                </TableCell>
                                                <TableCell align='right'>
                                                    {task.eligible
                                                        ? `${number(task.completedWithin7Days)} of ${number(task.eligible)} · ${rateText({ count: task.completedWithin7Days, eligible: task.eligible })}`
                                                        : '—'}
                                                    <LinearProgress
                                                        variant='determinate'
                                                        value={share(
                                                            task.completedWithin7Days,
                                                            task.eligible,
                                                        )}
                                                        sx={{ mt: 0.5, borderRadius: 1 }}
                                                    />
                                                </TableCell>
                                                <TableCell align='right'>
                                                    {number(task.completed)}
                                                </TableCell>
                                                <TableCell align='right'>
                                                    {task.medianDays === null
                                                        ? '—'
                                                        : task.medianDays.toFixed(1)}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                        )}
                    </CardContent>
                </Card>
                <Guidance
                    watch='Look for tasks with low completion and long waits among members who finish.'
                    experiment='Shorten one slow task or add a worked example at the point where members start it.'
                />
            </Stack>

            <JourneyChart
                title='Week-four training retention'
                subtitle='Among first-week activators, share who logged training on days 22–28. Starter activity means a recorded Starter Plan task in week one.'
                months={keys}
                lines={[
                    rateLine(
                        'Starter task in week one',
                        COLORS[0],
                        rows.map((row) => row?.retention.starter),
                    ),
                    rateLine(
                        'Other first-week training',
                        COLORS[1],
                        rows.map((row) => row?.retention.other),
                    ),
                ]}
                watch='Look for a persistent gap across several mature months. Members choose their training path, so the gap alone cannot establish what caused it.'
                experiment='Test a week-two prompt that points back to the member’s next task. Compare week-four return across test groups.'
            />

            <JourneyChart
                title='First subscription renewal'
                subtitle='Grouped by first renewal due month. Each renewal has a 14-day observation window. Other includes renewals without a matched outcome.'
                months={keys}
                lines={(
                    [
                        ['renewed', 'Renewed'],
                        ['canceled', 'Canceled'],
                        ['failed', 'Payment issue'],
                        ['other', 'Other'],
                    ] as const
                ).map(([key, label], index) =>
                    rateLine(
                        label,
                        COLORS[index],
                        keys.map((month) => {
                            const row = renewalRows.get(month);
                            return row
                                ? {
                                      count: row[key],
                                      eligible: Object.values(row).reduce(
                                          (sum, value) => sum + value,
                                          0,
                                      ),
                                  }
                                : undefined;
                        }),
                    ),
                )}
                emptyMessage={
                    journey.renewals === undefined
                        ? 'Payment data is unavailable in this snapshot.'
                        : undefined
                }
                action={
                    <Stack direction='row' sx={{ flexWrap: 'wrap', gap: 1 }}>
                        <TextField
                            select
                            label='Subscription tier'
                            size='small'
                            value={tier}
                            onChange={(event) => setTier(event.target.value as typeof tier)}
                            sx={{ minWidth: 150 }}
                        >
                            <MenuItem value='all'>All tiers</MenuItem>
                            {ADMIN_PAID_TIERS.map((key) => (
                                <MenuItem key={key} value={key}>
                                    {TIERS[key]}
                                </MenuItem>
                            ))}
                        </TextField>
                        <TextField
                            select
                            label='Billing interval'
                            size='small'
                            value={interval}
                            onChange={(event) => setInterval(event.target.value as typeof interval)}
                            sx={{ minWidth: 140 }}
                        >
                            <MenuItem value='month'>Monthly</MenuItem>
                            <MenuItem value='year'>Annual</MenuItem>
                        </TextField>
                    </Stack>
                }
                watch='Separate cancellations from payment issues. Check the Other share before interpreting changes in renewal rate.'
                experiment='For cancellations, test a first-month training check-in. For payment issues, test clearer payment-update instructions.'
            />
        </Stack>
    );
}
