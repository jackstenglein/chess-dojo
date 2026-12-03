import {
    AdminStatsSignupSlice,
    AdminStatsSignupWindow,
    GetAdminStatsResponse,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import {
    Card,
    CardContent,
    Grid,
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
import { BarChart, LineChart } from '@mui/x-charts';
import { ReactNode, useMemo, useState } from 'react';
import {
    convertedCount,
    formatPercent,
    formatPeriod,
    formatPeriodLong,
    percent,
    Period,
    PERIOD_UNITS,
    SignupRow,
    sourceSeries,
} from './statsFormat';
import { number, Section, Tile } from './StatsLayout';

/** The names of the rolling signup windows, by the days they cover. */
const WINDOW_LABELS: Record<number, string> = {
    1: 'Last 24 hours',
    7: 'Last 7 days',
    30: 'Last 30 days',
    365: 'Last 365 days',
    0: 'All time',
};

/** The site languages by the code saved on the account. */
const LANGUAGES: Record<string, string> = {
    en: 'English',
    de: 'German',
    es: 'Spanish',
    fr: 'French',
    it: 'Italian',
    pt: 'Portuguese',
};

export function SignupStats({
    stats,
    rows,
    period,
    rangeToggle,
}: {
    stats: GetAdminStatsResponse;
    /** The signup rows of the period and range picked at the top of the page. */
    rows: SignupRow[];
    period: Period;
    rangeToggle: ReactNode;
}) {
    const [windowDays, setWindowDays] = useState(30);
    const unit = PERIOD_UNITS[period];
    const label = (key: string) => formatPeriod(key, period);
    const sources = useMemo(() => sourceSeries(rows), [rows]);

    const windows = stats.signupWindows;
    const window = windows?.find((w) => w.days === windowDays);

    return (
        <>
            {windows && (
                <Section
                    title='New accounts'
                    subtitle='Accounts created in each stretch of time up to now, by what they are today.'
                >
                    <Grid container spacing={2}>
                        {windows.map((w) => (
                            <Tile
                                key={w.days}
                                label={WINDOW_LABELS[w.days] ?? `Last ${w.days} days`}
                                value={number(w.total.signups)}
                                detail={`${number(w.total.signups - w.total.paid - w.total.complimentary)} free · ${number(w.total.paid)} paid (${formatPercent(percent(w.total.paid, w.total.signups))}) · ${number(w.total.onboarded)} picked a cohort`}
                            />
                        ))}
                    </Grid>
                </Section>
            )}

            <Section
                title={`New accounts by ${unit}`}
                subtitle={`Each ${unit}’s signups, by what those accounts are now. The % above each bar is how many of them have paid.${period === 'week' ? ' Weeks start on Monday (UTC).' : ''}`}
                action={rangeToggle}
            >
                <Card variant='outlined'>
                    <CardContent>
                        <BarChart
                            height={320}
                            xAxis={[
                                {
                                    data: rows.map((r) => r.key),
                                    scaleType: 'band',
                                    valueFormatter: label,
                                },
                            ]}
                            series={[
                                {
                                    data: rows.map((r) => r.free),
                                    label: 'Still free',
                                    stack: 'signups',
                                },
                                {
                                    data: rows.map((r) => r.complimentary),
                                    label: 'Complimentary',
                                    stack: 'signups',
                                },
                                {
                                    data: rows.map(convertedCount),
                                    label: 'Paying (lifetime)',
                                    stack: 'signups',
                                    // On top of the stack, so the label sits above each bar.
                                    barLabelPlacement: 'outside',
                                    barLabel: ({ dataIndex }) => {
                                        const r = rows[dataIndex];
                                        return r.signups > 0
                                            ? formatPercent(percent(convertedCount(r), r.signups))
                                            : null;
                                    },
                                },
                            ]}
                        />
                    </CardContent>
                </Card>
            </Section>

            <Section
                title={`Conversion and retention by signup ${unit}`}
                subtitle={`Paying (lifetime) = ever paid, whether still subscribed or canceled since. Recent ${unit}s have had less time to convert.`}
                action={rangeToggle}
            >
                <Card variant='outlined'>
                    <CardContent>
                        <LineChart
                            height={300}
                            xAxis={[
                                {
                                    data: rows.map((r) => r.key),
                                    scaleType: 'point',
                                    valueFormatter: label,
                                },
                            ]}
                            yAxis={[{ valueFormatter: (v: number) => `${v}%` }]}
                            series={[
                                {
                                    data: rows.map((r) => percent(convertedCount(r), r.signups)),
                                    label: 'Paying (lifetime)',
                                    valueFormatter: formatPercent,
                                    connectNulls: true,
                                },
                                {
                                    data: rows.map((r) => percent(r.onboarded, r.signups)),
                                    label: 'Picked a cohort',
                                    valueFormatter: formatPercent,
                                    connectNulls: true,
                                },
                                {
                                    data: rows.map((r) => percent(r.starterStarted, r.signups)),
                                    label: 'Started the Starter Plan',
                                    valueFormatter: formatPercent,
                                    connectNulls: true,
                                },
                                {
                                    data: rows.map((r) => percent(r.active30, r.signups)),
                                    label: 'Active in last 30 days',
                                    valueFormatter: formatPercent,
                                    connectNulls: true,
                                },
                            ]}
                        />
                    </CardContent>
                </Card>
                <SignupTable rows={[...rows].reverse()} period={period} />
            </Section>

            <Section
                title={`Sources by ${unit}`}
                subtitle='What new members answered to “how did you hear about us”. Not answered means they did not finish creating their profile.'
                action={rangeToggle}
            >
                <Card variant='outlined'>
                    <CardContent>
                        <BarChart
                            height={320}
                            xAxis={[
                                {
                                    data: rows.map((r) => r.key),
                                    scaleType: 'band',
                                    valueFormatter: label,
                                },
                            ]}
                            series={sources.map((s) => ({
                                data: s.data,
                                label: s.source,
                                stack: 'sources',
                            }))}
                        />
                    </CardContent>
                </Card>
            </Section>

            {window && (
                <Section
                    title='Who is signing up'
                    subtitle='Paid means ever paid: subscribed now or canceled since. Recent signups have had less time to pay.'
                    action={
                        <ToggleButtonGroup
                            size='small'
                            exclusive
                            value={windowDays}
                            onChange={(_, value: number | null) =>
                                value !== null && setWindowDays(value)
                            }
                            data-testid='admin-stats-signup-window'
                        >
                            {(windows ?? []).map((w) => (
                                <ToggleButton key={w.days} value={w.days}>
                                    {WINDOW_LABELS[w.days] ?? w.days}
                                </ToggleButton>
                            ))}
                        </ToggleButtonGroup>
                    }
                >
                    <Grid container spacing={2}>
                        <SliceTable title='Source' window={window} slices={window.sources} />
                        <SliceTable
                            title='Typed in under “Other”'
                            caption='The most common answers, as written.'
                            window={window}
                            slices={window.otherSources}
                            of={
                                window.sources.find((s) => s.value === 'Other')?.signups ??
                                window.total.signups
                            }
                        />
                        <SliceTable
                            title='Cohort they are in now'
                            window={window}
                            slices={window.cohorts}
                        />
                    </Grid>
                </Section>
            )}

            {window && (
                <Section
                    title='Where they are'
                    subtitle={`${WINDOW_LABELS[window.days]}. The site does not record a country at signup, so these are hints: the language picked for the site, the time zone members set for the calendar (most never set one), and the rating system they prefer.`}
                >
                    <Grid container spacing={2}>
                        <SliceTable
                            title='Site language'
                            window={window}
                            slices={window.languages}
                            format={(value) => LANGUAGES[value] ?? value}
                        />
                        <SliceTable
                            title='Time zone region'
                            caption={`${number(sum(window.timezoneRegions))} of ${number(window.total.signups)} set a time zone.`}
                            window={window}
                            slices={window.timezoneRegions}
                            of={sum(window.timezoneRegions)}
                        />
                        <SliceTable
                            title='Time zone'
                            caption='The most common ones.'
                            window={window}
                            slices={window.timezones}
                            of={sum(window.timezoneRegions)}
                        />
                        <SliceTable
                            title='Preferred rating system'
                            caption='National systems (USCF, ECF, CFC, DWZ, ACF, KNSB) point to a country.'
                            window={window}
                            slices={window.ratingSystems}
                        />
                    </Grid>
                </Section>
            )}
        </>
    );
}

const sum = (slices: AdminStatsSignupSlice[]) => slices.reduce((total, s) => total + s.signups, 0);

/** A table of the signups sharing each value of one breakdown. */
function SliceTable({
    title,
    caption,
    window,
    slices,
    of,
    format,
}: {
    title: string;
    caption?: string;
    window: AdminStatsSignupWindow;
    slices: AdminStatsSignupSlice[];
    /** What the share is a percentage of. Defaults to every signup in the window. */
    of?: number;
    format?: (value: string) => string;
}) {
    const whole = of ?? window.total.signups;
    return (
        <Grid size={{ xs: 12, lg: 6 }}>
            <TableContainer component={Card} variant='outlined' sx={{ maxHeight: 480 }}>
                <Table size='small' stickyHeader>
                    <TableHead>
                        <TableRow>
                            <TableCell>
                                <Typography variant='subtitle2' sx={{ fontWeight: 'bold' }}>
                                    {title}
                                </Typography>
                                {caption && (
                                    <Typography variant='caption' sx={{ color: 'text.secondary' }}>
                                        {caption}
                                    </Typography>
                                )}
                            </TableCell>
                            <TableCell align='right' sx={{ whiteSpace: 'nowrap' }}>
                                Sign-ups
                            </TableCell>
                            <TableCell align='right'>Share</TableCell>
                            <TableCell align='right'>Paid</TableCell>
                            <TableCell align='right'>Picked a cohort</TableCell>
                            <TableCell align='right'>Active in 30 days</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {slices.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={6} sx={{ color: 'text.secondary' }}>
                                    None
                                </TableCell>
                            </TableRow>
                        )}
                        {slices.map((s) => (
                            <TableRow key={s.value} hover>
                                <TableCell>{format ? format(s.value) : s.value}</TableCell>
                                <TableCell align='right'>{number(s.signups)}</TableCell>
                                <TableCell align='right'>
                                    {formatPercent(percent(s.signups, whole))}
                                </TableCell>
                                <TableCell align='right' sx={{ whiteSpace: 'nowrap' }}>
                                    {number(s.paid)} ({formatPercent(percent(s.paid, s.signups))})
                                </TableCell>
                                <TableCell align='right'>
                                    {formatPercent(percent(s.onboarded, s.signups))}
                                </TableCell>
                                <TableCell align='right'>
                                    {formatPercent(percent(s.active30, s.signups))}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </TableContainer>
        </Grid>
    );
}

function SignupTable({ rows, period }: { rows: SignupRow[]; period: Period }) {
    const withPercent = (count: number, signups: number) =>
        `${number(count)} (${formatPercent(percent(count, signups))})`;
    return (
        <TableContainer component={Card} variant='outlined'>
            <Table size='small'>
                <TableHead>
                    <TableRow>
                        <TableCell>Signup {PERIOD_UNITS[period]}</TableCell>
                        <TableCell align='right'>New accounts</TableCell>
                        <TableCell align='right'>Finished profile</TableCell>
                        <TableCell align='right'>Picked a cohort</TableCell>
                        <TableCell align='right'>Still free</TableCell>
                        <TableCell align='right'>Paying (lifetime)</TableCell>
                        <TableCell align='right'>Subscribed now</TableCell>
                        <TableCell align='right'>Canceled</TableCell>
                        <TableCell align='right'>Complimentary</TableCell>
                        <TableCell align='right'>Started Starter Plan</TableCell>
                        <TableCell align='right'>Finished or skipped it</TableCell>
                        <TableCell align='right'>Active in 30 days</TableCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    {rows.map((r) => (
                        <TableRow key={r.key} hover>
                            <TableCell>{formatPeriodLong(r.key, period)}</TableCell>
                            <TableCell align='right'>{number(r.signups)}</TableCell>
                            <TableCell align='right'>
                                {withPercent(r.profileCreated, r.signups)}
                            </TableCell>
                            <TableCell align='right'>
                                {withPercent(r.onboarded, r.signups)}
                            </TableCell>
                            <TableCell align='right'>{number(r.free)}</TableCell>
                            <TableCell align='right'>
                                {withPercent(convertedCount(r), r.signups)}
                            </TableCell>
                            <TableCell align='right'>{number(r.paying)}</TableCell>
                            <TableCell align='right'>{number(r.churned)}</TableCell>
                            <TableCell align='right'>{number(r.complimentary)}</TableCell>
                            <TableCell align='right'>
                                {withPercent(r.starterStarted, r.signups)}
                            </TableCell>
                            <TableCell align='right'>{number(r.starterFinished)}</TableCell>
                            <TableCell align='right'>
                                {withPercent(r.active30, r.signups)}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </TableContainer>
    );
}
