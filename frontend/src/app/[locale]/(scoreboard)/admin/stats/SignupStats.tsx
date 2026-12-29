import {
    AdminStatsSignupSlice,
    GetAdminStatsResponse,
} from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import { Grid, ToggleButton, ToggleButtonGroup } from '@mui/material';
import {
    convertedCount,
    formatPercent,
    formatTimezone,
    PERIOD_UNITS,
    SignupRow,
    signupRows,
} from './statsFormat';
import { number, Section } from './StatsLayout';
import { RankCard, RankRow, TrendCard } from './TrendCard';
import {
    lastFullDay,
    NEUTRAL_COLOR,
    rangeName,
    SERIES_COLORS,
    shareOf,
    sum,
    trendOf,
    TrendRange,
    trendWindow,
} from './trends';
import { useSetting } from './useSetting';

/** The names of the rolling signup windows, by the days they cover. */
const WINDOW_LABELS: Record<number, string> = {
    1: '24 hours',
    7: '7 days',
    30: '30 days',
    365: '1 year',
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

/** The sources with a colour of their own; the rest are added up as Other. */
const SOURCES = ['YouTube', 'Twitch', 'Google', 'Reddit', 'Discord', 'Friend/Word of Mouth'];
const NOT_ANSWERED = 'Not answered';

/** The shares of new accounts that have a chart. */
const SHARES: {
    title: string;
    help?: string;
    count: (row: SignupRow) => number;
    /** Whether older sign-ups had longer to get there, which makes comparing them unfair. */
    slow?: boolean;
}[] = [
    { title: 'Finished their profile', count: (r) => r.profileCreated },
    { title: 'Picked a cohort', count: (r) => r.onboarded },
    { title: 'Started the Starter Plan', count: (r) => r.starterStarted },
    {
        title: 'Went on to pay',
        help: 'Ever paid, by when they signed up. Newer accounts have had less time.',
        count: convertedCount,
        slow: true,
    },
    {
        title: 'Used it in the last 30 days',
        help: 'By when they signed up.',
        count: (r) => r.active30,
        slow: true,
    },
];

/** The Sign-ups view: how many accounts are made, by whom, and what becomes of them. */
export function SignupStats({ stats, range }: { stats: GetAdminStatsResponse; range: TrendRange }) {
    const [windowDays, setWindowDays] = useSetting('signups.SignupStats.windowDays', 30);
    const { rows, before } = trendWindow(
        signupRows(stats, range.period, 0, new Date(stats.generatedAt)),
        range,
        lastFullDay(stats.generatedAt),
    );
    const window = stats.signupWindows?.find((w) => w.days === windowDays);

    const signups = (list: SignupRow[]) => sum(list.map((row) => row.signups));
    const shared = {
        keys: rows.map((row) => row.key),
        period: range.period,
        than: `the ${range.count} ${PERIOD_UNITS[range.period]}s before`,
    };

    const source = (row: SignupRow, name: string) => row.sources[name] ?? 0;
    const everySource = (row: SignupRow) => sum(Object.values(row.sources));
    const sources = [
        ...SOURCES.map((name, i) => ({
            label: name,
            color: SERIES_COLORS[i],
            data: rows.map((row) => source(row, name)),
        })),
        {
            label: 'Other',
            color: SERIES_COLORS[6],
            data: rows.map(
                (row) =>
                    everySource(row) -
                    sum([...SOURCES, NOT_ANSWERED].map((name) => source(row, name))),
            ),
        },
        {
            label: NOT_ANSWERED,
            color: NEUTRAL_COLOR,
            data: rows.map((row) => source(row, NOT_ANSWERED)),
        },
    ];
    const answered = (list: SignupRow[]) =>
        shareOf(
            sum(list.map((row) => everySource(row) - source(row, NOT_ANSWERED))),
            signups(list),
        );

    /** The rows of a breakdown of the accounts made in the window picked. */
    const slices = (
        list: AdminStatsSignupSlice[],
        format: (value: string) => string = (value) => value,
        /** What the shares are of; every account made in the window unless given. */
        whole = window?.total.signups ?? 0,
    ): RankRow[] => {
        return list.map((slice) => ({
            label: format(slice.value),
            value: slice.signups,
            text: `${number(slice.signups)} (${formatPercent(shareOf(slice.signups, whole))})`,
            detail: `${formatPercent(shareOf(slice.paid, slice.signups))} paid · ${formatPercent(shareOf(slice.onboarded, slice.signups))} picked a cohort · ${formatPercent(shareOf(slice.active30, slice.signups))} used it in 30 days`,
        }));
    };

    return (
        <>
            <Grid container spacing={2}>
                <TrendCard
                    {...shared}
                    large
                    title='New accounts'
                    value={number(signups(rows))}
                    unit={rangeName(range)}
                    trend={trendOf(signups(rows), before && signups(before))}
                    series={[
                        {
                            label: 'New accounts',
                            color: SERIES_COLORS[0],
                            data: rows.map((row) => row.signups),
                        },
                    ]}
                    testId='admin-signups-accounts'
                />
                {SHARES.map(({ title, help, count, slow }) => {
                    const share = (list: SignupRow[]) =>
                        shareOf(sum(list.map(count)), signups(list));
                    return (
                        <TrendCard
                            key={title}
                            {...shared}
                            title={title}
                            help={help}
                            value={formatPercent(share(rows))}
                            unit={`of new accounts (${number(sum(rows.map(count)))})`}
                            trend={
                                slow
                                    ? undefined
                                    : trendOf(share(rows), before && share(before), true)
                            }
                            kind='line'
                            series={[
                                {
                                    label: title,
                                    color: SERIES_COLORS[0],
                                    data: rows.map((row) => shareOf(count(row), row.signups)),
                                },
                            ]}
                            format={(value) => `${Math.round(value * 10) / 10}%`}
                        />
                    );
                })}
                <TrendCard
                    {...shared}
                    title='How they heard about us'
                    value={formatPercent(answered(rows))}
                    unit='answered'
                    series={sources}
                    testId='admin-signups-sources'
                />
            </Grid>

            {window && (
                <Section
                    title='Who signs up'
                    action={
                        <ToggleButtonGroup
                            size='small'
                            exclusive
                            value={windowDays}
                            onChange={(_, value: number | null) =>
                                value !== null && setWindowDays(value)
                            }
                            aria-label='Accounts made in'
                            data-testid='admin-stats-signup-window'
                        >
                            {(stats.signupWindows ?? []).map((w) => (
                                <ToggleButton key={w.days} value={w.days} sx={{ px: 1 }}>
                                    {WINDOW_LABELS[w.days] ?? `${w.days} days`}
                                </ToggleButton>
                            ))}
                        </ToggleButtonGroup>
                    }
                >
                    <Grid container spacing={2}>
                        <RankCard title='Source' rows={slices(window.sources)} />
                        <RankCard
                            title='Typed in under “Other”'
                            help='The most common answers, as written.'
                            rows={slices(
                                window.otherSources,
                                undefined,
                                window.sources.find((s) => s.value === 'Other')?.signups,
                            )}
                        />
                        <RankCard title='Cohort they are in now' rows={slices(window.cohorts)} />
                        <RankCard
                            title='Site language'
                            help='The site does not record a country. This, the time zone and the rating system are hints.'
                            rows={slices(window.languages, (value) => LANGUAGES[value] ?? value)}
                        />
                        <RankCard
                            title='Time zone'
                            help={`${number(sum(window.timezoneRegions.map((s) => s.signups)))} of ${number(window.total.signups)} set one.`}
                            rows={slices(
                                window.timezones,
                                formatTimezone,
                                sum(window.timezoneRegions.map((s) => s.signups)),
                            )}
                        />
                        <RankCard
                            title='Rating system'
                            help='National systems (USCF, ECF, CFC, DWZ, ACF, KNSB) point to a country.'
                            rows={slices(window.ratingSystems)}
                        />
                    </Grid>
                </Section>
            )}
        </>
    );
}
