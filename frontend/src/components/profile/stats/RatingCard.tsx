import {
    cohortColors,
    dojoCohorts,
    formatRatingSystem,
    getNormalizedRating,
    getRatingBoundary,
    isCustom,
    RatingHistory,
    RatingSystem,
} from '@/database/user';
import CohortIcon from '@/scoreboard/CohortIcon';
import { RatingSystemIcon } from '@/style/RatingSystemIcons';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import RefreshIcon from '@mui/icons-material/Refresh';
import {
    Box,
    Button,
    Card,
    CardContent,
    Chip,
    CircularProgress,
    IconButton,
    Link,
    Stack,
    ToggleButton,
    ToggleButtonGroup,
    Tooltip,
    Typography,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { RatingHistoryChart } from './RatingHistoryChart';

export function getMemberLink(ratingSystem: RatingSystem, username: string): string {
    switch (ratingSystem) {
        case RatingSystem.Chesscom:
            return `https://www.chess.com/member/${username}`;
        case RatingSystem.Lichess:
            return `https://lichess.org/@/${username}`;
        case RatingSystem.Fide:
            return `https://ratings.fide.com/profile/${username}`;
        case RatingSystem.Uscf:
            return `https://ratings.uschess.org/player/${username}`;
        case RatingSystem.Ecf:
            return `https://www.ecfrating.org.uk/v2/new/player.php?ECF_code=${username}`;
        case RatingSystem.Cfc:
            return `https://www.chess.ca/en/ratings/p/?id=${username}`;
        case RatingSystem.Dwz:
            return `https://www.schachbund.de/spieler/${username}.html`;
        case RatingSystem.Acf:
            return `https://sachess.org.au/ratings/player?id=${username}`;
        case RatingSystem.Knsb:
            return `https://ratingviewer.nl/lists/1/players/${username}`;
        case RatingSystem.Custom:
        case RatingSystem.Custom2:
        case RatingSystem.Custom3:
            return '';
    }
}

function everySevenDays(startDate: Date, endDate: Date): Date[] {
    const result: Date[] = [];
    const currentDate = startDate;
    while (currentDate <= endDate) {
        result.push(new Date(currentDate));
        currentDate.setDate(currentDate.getDate() + 7);
    }
    return result;
}

function datesAreSameDay(first: Date, second: Date) {
    return (
        first.getUTCFullYear() === second.getUTCFullYear() &&
        first.getUTCMonth() === second.getUTCMonth() &&
        first.getUTCDate() === second.getUTCDate()
    );
}

export function getChartData(
    ratingHistory: RatingHistory[] | undefined,
    currentRating: number,
    label: string,
) {
    if (!ratingHistory) {
        return [];
    }

    // Any 0 rating is probably a data collection error. Strip them out.
    const sanitizedHistory = ratingHistory.filter((r) => r.rating > 0);

    if (sanitizedHistory.length === 0) {
        return [];
    }

    // Map the rating history into the chart data, filling in any missing weeks with the last known rating.
    // NOTE: We never count today as a missing week, since we have today's rating data on-hand
    const dates = everySevenDays(new Date(sanitizedHistory[0].date), new Date());
    let data = [];
    if (dates.length === sanitizedHistory.length) {
        data = sanitizedHistory.map((r) => ({
            date: new Date(r.date),
            rating: r.rating,
        }));
    } else {
        let historyIndex = 0;
        for (const date of dates) {
            if (
                historyIndex < sanitizedHistory.length &&
                date >= new Date(sanitizedHistory[historyIndex].date)
            ) {
                data.push({
                    date,
                    rating: sanitizedHistory[historyIndex].rating,
                });
                historyIndex++;
            } else if (historyIndex > 0 && !datesAreSameDay(date, new Date())) {
                data.push({
                    date,
                    rating: sanitizedHistory[historyIndex - 1].rating,
                });
            }
        }
    }

    // If there isn't already a rating for today, append the current rating to the chart data.
    const now = new Date();
    if (data.length > 0 && !datesAreSameDay(now, data[data.length - 1].date)) {
        data.push({
            date: now,
            rating: currentRating,
        });
    }

    return [{ label, data }];
}

/** Chart time-range options. `months` is undefined for "All". */
const CHART_PERIOD_OPTIONS: { label: string; months?: number }[] = [
    { label: '1M', months: 1 },
    { label: '3M', months: 3 },
    { label: '6M', months: 6 },
    { label: '1Y', months: 12 },
    { label: '2Y', months: 24 },
    { label: '3Y', months: 36 },
    { label: 'All' },
];
const DEFAULT_CHART_PERIOD_MONTHS = 12;

function RatingProfileLink({
    usernameHidden,
    username,
    system,
}: {
    usernameHidden: boolean;
    username: string;
    system: RatingSystem;
}) {
    if (usernameHidden || isCustom(system)) {
        return null;
    }
    return (
        <Link
            variant='subtitle2'
            underline='hover'
            target='_blank'
            rel='noopener noreferrer'
            href={getMemberLink(system, username)}
            sx={{
                color: 'text.secondary',
            }}
        >
            {username}
        </Link>
    );
}

interface RatingCardProps {
    system: RatingSystem;
    cohort: string;
    username: string;
    usernameHidden: boolean;
    currentRating: number;
    startRating: number;
    name?: string;
    isPreferred?: boolean;
    ratingHistory?: RatingHistory[];
    isProvisional?: boolean;
    onRefresh?: () => Promise<void>;
    refreshCooldown?: number;
    /** Makes this the user's preferred rating system. Leave out to hide the button. */
    onMakePreferred?: () => Promise<void>;
    /** When the user created their account, marked on the chart. */
    joinedAt?: string;
}

/** A single header stat: uniform-size number, overline label. All stats in the header row share this size. */
function HeaderStat({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <Stack sx={{ alignItems: 'center' }}>
            <Typography
                variant='overline'
                sx={{ color: 'text.secondary', lineHeight: 1.4, whiteSpace: 'nowrap' }}
            >
                {label}
            </Typography>
            {children}
        </Stack>
    );
}

const statNumberSx = {
    fontSize: '1.5rem',
    letterSpacing: '-0.01em',
    lineHeight: 1,
    fontWeight: 'bold',
} as const;

const RatingCard: React.FC<RatingCardProps> = ({
    system,
    cohort,
    username,
    usernameHidden,
    currentRating,
    startRating,
    name,
    isPreferred,
    ratingHistory,
    isProvisional,
    onRefresh,
    refreshCooldown,
    onMakePreferred,
    joinedAt,
}) => {
    const t = useTranslations('profile.stats.ratingCard');
    const tRating = useTranslations('enums.ratingSystem');
    const [refreshing, setRefreshing] = useState(false);
    const [makingPreferred, setMakingPreferred] = useState(false);
    const [chartPeriodMonths, setChartPeriodMonths] = useState<number | undefined>(
        DEFAULT_CHART_PERIOD_MONTHS,
    );
    const ratingChange = currentRating - startRating;
    const graduation = getRatingBoundary(cohort, system);
    const nextCohort = dojoCohorts[dojoCohorts.indexOf(cohort) + 1];
    const graduationColor = nextCohort ? cohortColors[nextCohort] : undefined;
    // Graduation helpers (line, badge, next-cohort stat) only ever show on
    // the preferred rating card.
    const showProgress = !!isPreferred && !!graduation && graduation > 0 && currentRating > 0;

    const historyData = useMemo(() => {
        return getChartData(ratingHistory, currentRating, t('ratingChartLabel'));
    }, [ratingHistory, currentRating, t]);

    const displayedHistoryData = useMemo(() => {
        if (chartPeriodMonths === undefined) {
            return historyData;
        }
        const cutoff = new Date();
        cutoff.setMonth(cutoff.getMonth() - chartPeriodMonths);
        return historyData.map((series) => ({
            ...series,
            data: series.data.filter((d) => d.date >= cutoff),
        }));
    }, [historyData, chartPeriodMonths]);

    const joined = useMemo(() => {
        const date = joinedAt ? new Date(joinedAt) : undefined;
        if (!date || isNaN(date.getTime())) {
            return undefined;
        }
        return {
            date,
            tooltip: t('accountCreated', { date: date.toLocaleDateString() }),
        };
    }, [joinedAt, t]);

    if (!system || (!currentRating && !startRating)) {
        return null;
    }

    return (
        <Card
            variant='outlined'
            sx={{
                borderRadius: 3,
                overflow: 'hidden',
                boxShadow: 1,
            }}
        >
            <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
                <Stack spacing={2.5}>
                    <Stack
                        direction='row'
                        sx={{
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            rowGap: 1.5,
                        }}
                    >
                        <Stack
                            direction='row'
                            spacing={1.5}
                            sx={{
                                alignItems: 'center',
                                flexWrap: 'wrap',
                                rowGap: 0.5,
                                flexShrink: 0,
                            }}
                        >
                            <Box
                                sx={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    width: 44,
                                    height: 44,
                                    borderRadius: '50%',
                                    bgcolor: 'action.hover',
                                    flexShrink: 0,
                                }}
                            >
                                <RatingSystemIcon system={system} />
                            </Box>

                            <Stack
                                direction='row'
                                spacing={1}
                                sx={{ alignItems: 'baseline', flexWrap: 'wrap' }}
                            >
                                <Typography variant='h6' sx={{ fontWeight: 600 }}>
                                    {formatRatingSystem(system, tRating)}
                                    {isCustom(system) &&
                                        name &&
                                        t('customRatingDisplayName', { name })}
                                </Typography>

                                <RatingProfileLink
                                    usernameHidden={usernameHidden}
                                    username={username}
                                    system={system}
                                />

                                {onRefresh && (
                                    <Tooltip
                                        title={
                                            refreshCooldown
                                                ? t('tryAgainSeconds', { seconds: refreshCooldown })
                                                : t('refreshRating')
                                        }
                                    >
                                        {/* Cancels the row spacing: the button's own padding already spaces the icon
                                            as far from the username as the username is from the name. */}
                                        <span style={{ marginLeft: 0 }}>
                                            <IconButton
                                                size='small'
                                                disabled={refreshing || !!refreshCooldown}
                                                onClick={async () => {
                                                    setRefreshing(true);
                                                    try {
                                                        await onRefresh();
                                                    } finally {
                                                        setRefreshing(false);
                                                    }
                                                }}
                                            >
                                                {refreshing ? (
                                                    <CircularProgress size={14} />
                                                ) : (
                                                    <RefreshIcon
                                                        sx={{
                                                            fontSize: '1.1rem',
                                                            color: 'text.secondary',
                                                        }}
                                                    />
                                                )}
                                            </IconButton>
                                        </span>
                                    </Tooltip>
                                )}
                            </Stack>
                        </Stack>

                        {isPreferred && (
                            <Chip
                                label={t('preferred')}
                                size='small'
                                color='success'
                                sx={{ fontWeight: 600, flexShrink: 0 }}
                            />
                        )}
                        {!isPreferred && onMakePreferred && (
                            <Button
                                size='small'
                                variant='outlined'
                                color='success'
                                loading={makingPreferred}
                                onClick={async () => {
                                    setMakingPreferred(true);
                                    try {
                                        await onMakePreferred();
                                    } finally {
                                        setMakingPreferred(false);
                                    }
                                }}
                                sx={{
                                    flexShrink: 0,
                                    borderRadius: 4,
                                    py: 0,
                                    fontWeight: 600,
                                    textTransform: 'none',
                                }}
                                data-testid='make-preferred-rating'
                            >
                                {t('makePreferred')}
                            </Button>
                        )}
                    </Stack>

                    <Box
                        sx={{
                            bgcolor: 'action.hover',
                            borderRadius: 2,
                            p: { xs: 1.5, sm: 2 },
                        }}
                    >
                        <Stack spacing={1.5}>
                            <Box
                                sx={{
                                    // The numbers sit in the middle, over the chart, with the
                                    // "Rating History" title at the left. On phones they stack.
                                    display: 'grid',
                                    gridTemplateColumns: { xs: '1fr', md: '1fr auto 1fr' },
                                    alignItems: 'center',
                                    rowGap: 1.5,
                                    columnGap: 2,
                                }}
                            >
                                <Box>
                                    {historyData.length > 0 && (
                                        <Typography
                                            variant='overline'
                                            sx={{ color: 'text.secondary' }}
                                        >
                                            {t('ratingHistory')}
                                        </Typography>
                                    )}
                                </Box>
                                <Stack
                                    direction='row'
                                    spacing={4}
                                    useFlexGap
                                    sx={{
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        flexWrap: 'wrap',
                                        rowGap: 2,
                                    }}
                                >
                                    <HeaderStat label={t('start')}>
                                        <Typography sx={statNumberSx}>{startRating}</Typography>
                                    </HeaderStat>

                                    <Tooltip title={!onRefresh ? t('ratingsUpdatedTooltip') : ''}>
                                        <span>
                                            <HeaderStat label={t('current')}>
                                                <Typography sx={statNumberSx}>
                                                    {currentRating}
                                                    {/* Lichess classical stays provisional for a long time,
                                                        so its `?` is permanent noise — hide it there. */}
                                                    {isProvisional &&
                                                        system !== RatingSystem.Lichess &&
                                                        '?'}
                                                </Typography>
                                            </HeaderStat>
                                        </span>
                                    </Tooltip>

                                    <HeaderStat label={t('change')}>
                                        <Box sx={{ position: 'relative', display: 'inline-flex' }}>
                                            <Typography
                                                sx={{
                                                    ...statNumberSx,
                                                    color:
                                                        ratingChange >= 0
                                                            ? 'success.main'
                                                            : 'error.main',
                                                }}
                                            >
                                                {Math.abs(ratingChange)}
                                            </Typography>
                                            <Box
                                                sx={{
                                                    position: 'absolute',
                                                    left: '100%',
                                                    top: '50%',
                                                    transform: 'translateY(-50%)',
                                                    ml: '3px',
                                                    display: 'flex',
                                                }}
                                            >
                                                {ratingChange >= 0 ? (
                                                    <ArrowUpwardIcon
                                                        sx={{ fontSize: '0.9rem' }}
                                                        color='success'
                                                    />
                                                ) : (
                                                    <ArrowDownwardIcon
                                                        sx={{ fontSize: '0.9rem' }}
                                                        color='error'
                                                    />
                                                )}
                                            </Box>
                                        </Box>
                                    </HeaderStat>

                                    {!isCustom(system) && (
                                        <Tooltip
                                            title={t.rich('normalizedTooltip', {
                                                link: (chunks) => (
                                                    <Link href='/learn/ratings' color='inherit'>
                                                        {chunks}
                                                    </Link>
                                                ),
                                            })}
                                        >
                                            <span>
                                                <HeaderStat label={t('normalized')}>
                                                    <Typography sx={statNumberSx}>
                                                        {Math.round(
                                                            getNormalizedRating(
                                                                currentRating,
                                                                system,
                                                            ),
                                                        )}
                                                    </Typography>
                                                </HeaderStat>
                                            </span>
                                        </Tooltip>
                                    )}

                                    {isPreferred && (
                                        <HeaderStat label={t('nextGraduation')}>
                                            <Stack
                                                direction='row'
                                                spacing={0.5}
                                                sx={{ alignItems: 'center' }}
                                            >
                                                <Typography sx={statNumberSx}>
                                                    {graduation || t('naLabel')}
                                                </Typography>
                                                {!!graduation && graduation > 0 && nextCohort && (
                                                    <CohortIcon
                                                        cohort={nextCohort}
                                                        size={20}
                                                        tooltip={nextCohort}
                                                    />
                                                )}
                                            </Stack>
                                        </HeaderStat>
                                    )}
                                </Stack>
                            </Box>

                            {historyData.length > 0 && (
                                <>
                                    <Box
                                        sx={{
                                            height: 300,
                                            bgcolor: 'background.paper',
                                            borderRadius: 1.5,
                                            p: 1,
                                        }}
                                    >
                                        <RatingHistoryChart
                                            data={displayedHistoryData[0]?.data ?? []}
                                            label={displayedHistoryData[0]?.label}
                                            graduation={showProgress ? graduation : undefined}
                                            graduationColor={graduationColor}
                                            joined={joined}
                                        />
                                    </Box>
                                    <Stack
                                        direction='row'
                                        sx={{
                                            alignItems: 'center',
                                            flexWrap: 'wrap',
                                            rowGap: 1,
                                            ml: 0.5,
                                        }}
                                    >
                                        <Typography
                                            variant='caption'
                                            sx={{ color: 'text.secondary' }}
                                        >
                                            {t('graphsUpdatedNote')}
                                        </Typography>
                                        <ToggleButtonGroup
                                            exclusive
                                            size='small'
                                            value={chartPeriodMonths ?? 'all'}
                                            onChange={(_, value: number | 'all' | null) =>
                                                value !== null &&
                                                setChartPeriodMonths(
                                                    value === 'all' ? undefined : value,
                                                )
                                            }
                                            sx={{ ml: 'auto' }}
                                        >
                                            {CHART_PERIOD_OPTIONS.map(({ label, months }) => (
                                                <ToggleButton key={label} value={months ?? 'all'}>
                                                    {label}
                                                </ToggleButton>
                                            ))}
                                        </ToggleButtonGroup>
                                    </Stack>
                                </>
                            )}
                        </Stack>
                    </Box>
                </Stack>
            </CardContent>
        </Card>
    );
};

export default RatingCard;
