import { getDailyMixLeaderboard, getDailyMixLifetimeLeaderboard } from '@/api/dojoDrillsApi';
import { Request, RequestSnackbar, useRequest } from '@/api/Request';
import { useAuth } from '@/auth/Auth';
import { Link } from '@/components/navigation/Link';
import Avatar from '@/profile/Avatar';
import CohortIcon from '@/scoreboard/CohortIcon';
import {
    DAILY_MIX_LEVELS,
    DailyMixLeader,
    DailyMixLeaderboard,
    DailyMixLifetimeLeaderboard,
    LIFETIME_MIN_SETS,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import {
    Box,
    Button,
    ButtonBase,
    CircularProgress,
    Stack,
    Tooltip,
    Typography,
} from '@mui/material';
import { ReactNode, useEffect, useState } from 'react';
import {
    finishedDay,
    formatDay,
    formatPercent,
    formatShortDay,
    formatTime,
    LEVEL_TEXT,
} from './dailyMixText';
import { DayPicker } from './DayPicker';
import { dayStats } from './dayStats';
import { DayTally } from './DayTally';
import { getGuestUsername } from './guestSets';
import {
    BY_RANK,
    LeaderColumn,
    LeaderSort,
    nextSort,
    RankedLeader,
    sortLeaders,
} from './leaderSort';
import { BOOK, headingSx, numberSx, RUBRIC, vellumSx } from './oldWorld';

/** The leaderboards of a day. */
const BOARDS = ['overall', ...DAILY_MIX_LEVELS] as const;
type DayBoard = (typeof BOARDS)[number];
type Board = DayBoard | 'lifetime';

/** How often today's scores are loaded again. */
const REFRESH_MS = 60_000;

/** How many members are listed at first. */
const LEADERS_SHOWN = 10;

interface Column {
    column: LeaderColumn;
    label: string;
    /** A shorter label for phones, where one is needed. */
    short?: string;
}
const NAME: Column = { column: 'name', label: 'Name' };
const COHORT: Column = { column: 'cohort', label: 'Cohort' };
const RATING: Column = { column: 'rating', label: 'Performance rating', short: 'Perf. rating' };

/** The columns after the rank, for a day and for all days. */
const DAY_COLUMNS: Column[] = [
    NAME,
    COHORT,
    { column: 'score', label: 'Score' },
    { column: 'time', label: 'Time' },
    { column: 'date', label: 'Date' },
    RATING,
];
const LIFETIME_COLUMNS: Column[] = [
    NAME,
    COHORT,
    { column: 'solved', label: 'Score' },
    { column: 'percent', label: '%' },
    RATING,
];

/**
 * The best performances of a day, and of all days.
 * @param dates The days to choose from, newest first.
 * @param day The index of the day shown. It is the one the whole page shows.
 */
export function Leaderboard({
    dates,
    day,
    onDay,
}: {
    dates: string[];
    day: number;
    onDay: (day: number) => void;
}) {
    const [board, setBoard] = useState<Board>('overall');
    const [sort, setSort] = useState(BY_RANK);
    const [membersOnly, setMembersOnly] = useState(false);
    return (
        <Box
            sx={{
                ...vellumSx,
                px: { xs: 1.25, sm: 2 },
                pt: 1,
                pb: 1.5,
                fontFamily: BOOK,
                fontWeight: 500,
                fontVariantNumeric: 'lining-nums',
                '& .MuiTypography-root, & .MuiButton-root': { fontFamily: BOOK, fontWeight: 500 },
                '& .MuiTypography-body1': { fontSize: 18 },
                '& .MuiTypography-caption': { fontSize: 14.5 },
                '& .MuiButton-root': { color: 'inherit' },
            }}
        >
            <Stack direction='row' sx={{ alignItems: 'center', minHeight: 40 }}>
                <Box
                    component='h2'
                    sx={{ ...headingSx, flexGrow: 1, fontSize: 'clamp(19px, 5.9vw, 23px)' }}
                >
                    Leaderboard
                </Box>
                {dates.length > 1 && board !== 'lifetime' && (
                    <DayPicker dates={dates} day={day} onDay={onDay} />
                )}
            </Stack>
            <Stack
                direction='row'
                sx={{
                    alignItems: 'center',
                    justifyContent: { xs: 'space-between', sm: 'flex-start' },
                    gap: { xs: 0, sm: 2.5 },
                    mb: 0.5,
                }}
            >
                {[...BOARDS, 'lifetime' as const].map((b) => (
                    <ButtonBase
                        key={b}
                        aria-pressed={b === board}
                        onClick={() => {
                            setBoard(b);
                            // The two kinds of board do not have all columns in common.
                            if ((b === 'lifetime') !== (board === 'lifetime')) setSort(BY_RANK);
                        }}
                        sx={{
                            minHeight: 32,
                            fontFamily: BOOK,
                            fontSize: 'clamp(14.5px, 4.6vw, 18px)',
                            fontWeight: 500,
                            borderBottom: '2px solid transparent',
                            ...(b === board && { color: RUBRIC, borderBottomColor: RUBRIC }),
                        }}
                    >
                        {b === 'overall'
                            ? 'Overall'
                            : b === 'lifetime'
                              ? 'Lifetime'
                              : LEVEL_TEXT[b].name}
                    </ButtonBase>
                ))}
                <Tooltip title='Dojo members only'>
                    <ButtonBase
                        aria-label='Dojo members only'
                        aria-pressed={membersOnly}
                        onClick={() => setMembersOnly(!membersOnly)}
                        sx={{
                            ml: { sm: 'auto' },
                            width: 40,
                            height: 40,
                            borderRadius: '50%',
                            border: '2px solid transparent',
                            fontSize: 24,
                            lineHeight: 1,
                            '& span': { opacity: 0.55, filter: 'grayscale(1)' },
                            '@media (hover: hover)': { '&:hover span': { opacity: 1 } },
                            ...(membersOnly && {
                                borderColor: RUBRIC,
                                bgcolor: 'rgba(150, 39, 26, 0.12)',
                                '& span': {},
                            }),
                        }}
                    >
                        <span aria-hidden>🥋</span>
                    </ButtonBase>
                </Tooltip>
            </Stack>
            {board === 'lifetime' ? (
                <LifetimeLeaders
                    membersOnly={membersOnly}
                    sort={sort}
                    onSort={(column) => setSort(nextSort(sort, column))}
                />
            ) : (
                <DayLeaders
                    key={dates[day]}
                    date={dates[day]}
                    live={day === 0}
                    board={board}
                    membersOnly={membersOnly}
                    sort={sort}
                    onSort={(column) => setSort(nextSort(sort, column))}
                />
            )}
        </Box>
    );
}

interface BoardProps {
    /** Whether people without an account are left out. */
    membersOnly: boolean;
    sort: LeaderSort;
    onSort: (column: LeaderColumn) => void;
}

const withoutVisitors = (list?: DailyMixLeader[]) => list?.filter((leader) => !leader.visitor);

/** The best over all days, among those who have finished enough sets. */
function LifetimeLeaders({ membersOnly, ...sorting }: BoardProps) {
    const request = useRequest<DailyMixLifetimeLeaderboard>();
    const { onStart, onSuccess, onFailure } = request;

    useEffect(() => {
        onStart();
        getDailyMixLifetimeLeaderboard()
            .then(({ data }) => onSuccess(data))
            .catch(onFailure);
    }, [onStart, onSuccess, onFailure]);

    const all = request.data?.leaders;
    const leaders = membersOnly ? withoutVisitors(all) : all;
    return (
        <>
            <Box component='p' sx={{ m: 0, fontSize: 17, fontStyle: 'italic' }}>
                {LIFETIME_MIN_SETS} sets or more
            </Box>
            {leaders?.length ? (
                <LeaderTable leaders={leaders} columns={LIFETIME_COLUMNS} {...sorting} />
            ) : (
                <NoLeaders
                    text={leaders && 'No one has finished enough sets yet'}
                    request={request}
                />
            )}
        </>
    );
}

/** What stands in for a board without anyone, or while it loads. */
function NoLeaders<T>({ text, request }: { text?: string; request: Request<T> }) {
    return (
        <Box sx={{ minHeight: 150, display: 'grid', placeItems: 'center' }}>
            {text && <Typography sx={{ fontStyle: 'italic' }}>{text}</Typography>}
            {!text && !request.isFailure() && <CircularProgress size={24} color='inherit' />}
            <RequestSnackbar request={request} />
        </Box>
    );
}

/**
 * The best of a day: over all three sets, or on one of them.
 * @param live Whether the day is still going on, so that its scores keep coming in.
 */
function DayLeaders({
    date,
    live,
    board,
    membersOnly,
    sort,
    onSort,
}: {
    date: string;
    live: boolean;
    board: DayBoard;
} & BoardProps) {
    const request = useRequest<DailyMixLeaderboard>();
    const { onStart, onSuccess, onFailure } = request;

    useEffect(() => {
        onStart();
        getDailyMixLeaderboard({ date })
            .then(({ data }) => onSuccess(data))
            .catch(onFailure);
    }, [date, onStart, onSuccess, onFailure]);

    useEffect(() => {
        if (!live) return;
        const timer = setInterval(() => {
            if (document.hidden) return;
            getDailyMixLeaderboard({ date })
                .then(({ data }) => onSuccess(data))
                // The scores from before stay, and the next try is a minute away.
                .catch(() => undefined);
        }, REFRESH_MS);
        return () => clearInterval(timer);
    }, [date, live, onSuccess]);

    const { data } = request;
    const listed = (list?: DailyMixLeader[]) => (membersOnly ? withoutVisitors(list) : list);
    const leaders = listed(board === 'overall' ? data?.leaders : data?.sets[board]);
    const finished =
        data && (board === 'overall' ? listed(Object.values(data.sets).flat()) : leaders);
    const tally = !!finished?.length && <DayTally key={board} stats={dayStats(finished)} />;
    const none = tally ? 'No one has finished all three yet' : 'No scores yet';
    return (
        <>
            {tally}
            {leaders?.length ? (
                <LeaderTable leaders={leaders} columns={DAY_COLUMNS} sort={sort} onSort={onSort} />
            ) : (
                <NoLeaders text={leaders && none} request={request} />
            )}
        </>
    );
}

/** A leaderboard, best first, with labels that sort it. */
function LeaderTable({
    leaders,
    columns,
    sort,
    onSort,
}: {
    leaders: DailyMixLeader[];
    columns: Column[];
    sort: LeaderSort;
    onSort: (column: LeaderColumn) => void;
}) {
    const { user } = useAuth();
    const username = user?.username ?? getGuestUsername();
    const [all, setAll] = useState(false);
    // Everyone keeps their rank, however the board is sorted.
    const ranked = sortLeaders(
        leaders.map((leader, i) => ({ ...leader, rank: i + 1 })),
        sort,
    );
    const shown = all ? ranked : ranked.slice(0, LEADERS_SHOWN);
    // Members further down still see where they stand.
    const mine = all ? undefined : ranked.slice(LEADERS_SHOWN).find(isUser(username));
    return (
        <>
            <Box
                component='table'
                aria-label='Leaderboard'
                sx={{
                    width: 1,
                    mt: 1,
                    borderTop: '4px double',
                    borderCollapse: 'collapse',
                    '& th, & td': { p: 0, pl: { xs: 0.75, sm: 1.5 }, textAlign: 'right' },
                    '& th:first-of-type, & td:first-of-type': { pl: 0, textAlign: 'center' },
                    '& th:nth-of-type(2), & td:nth-of-type(2)': { textAlign: 'left' },
                    '& th:nth-of-type(3), & td:nth-of-type(3)': {
                        textAlign: 'center',
                        // Smaller phones have no room for it beside the name.
                        '@media (max-width: 379px)': { display: 'none' },
                    },
                }}
            >
                <thead>
                    <tr>
                        <Box component='th' scope='col' aria-label='Rank' sx={headSx}>
                            #
                        </Box>
                        {columns.map((column) => (
                            <ColumnHead
                                key={column.column}
                                {...column}
                                sort={sort}
                                onSort={onSort}
                            />
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {[...shown, ...(mine ? [mine] : [])].map((leader) => (
                        <LeaderRow
                            key={leader.username}
                            leader={leader}
                            columns={columns}
                            me={isUser(username)(leader)}
                            // Only members have profiles, and only members can see them.
                            linked={!!user && !leader.visitor}
                        />
                    ))}
                </tbody>
            </Box>
            {!all && leaders.length > LEADERS_SHOWN && (
                <Button
                    sx={{ mt: 1, fontSize: 17, textTransform: 'none', textDecoration: 'underline' }}
                    onClick={() => setAll(true)}
                >
                    Show all
                </Button>
            )}
        </>
    );
}

/** The label of a column, which sorts the board by it. */
function ColumnHead({
    column,
    label,
    short,
    sort,
    onSort,
}: {
    column: LeaderColumn;
    label: string;
    short?: string;
    sort: LeaderSort;
    onSort: (column: LeaderColumn) => void;
}) {
    const active = sort.column === column;
    const direction = sort.descending ? 'descending' : 'ascending';
    return (
        <Box component='th' scope='col' aria-sort={active ? direction : undefined} sx={headSx}>
            <ButtonBase
                aria-label={label}
                onClick={() => onSort(column)}
                sx={{
                    position: 'relative',
                    minHeight: 40,
                    font: 'inherit',
                    textAlign: 'inherit',
                    '&:hover': { color: RUBRIC },
                    ...(active && {
                        color: RUBRIC,
                        // The arrow lies under the label, so that no column changes its width.
                        '&::after': {
                            content: '""',
                            position: 'absolute',
                            bottom: 0,
                            left: 'calc(50% - 4px)',
                            border: '4px solid transparent',
                            ...(sort.descending
                                ? { borderTopColor: 'currentColor', borderBottomWidth: 0 }
                                : { borderBottomColor: 'currentColor', borderTopWidth: 0 }),
                        },
                    }),
                }}
            >
                <Narrow narrow={short ?? label}>{label}</Narrow>
            </ButtonBase>
        </Box>
    );
}

function LeaderRow({
    leader,
    columns,
    me,
    linked,
}: {
    leader: RankedLeader;
    columns: Column[];
    me: boolean;
    linked: boolean;
}) {
    const day = leader.finished && finishedDay(leader.finished);
    const score = `${leader.correct}/${leader.total}`;
    /** What the columns between the cohort and the rating show. */
    const details: Partial<Record<LeaderColumn, ReactNode>> = {
        score,
        solved: score,
        percent: formatPercent(leader),
        time: formatTime(leader.ms),
        date: day && (
            <span title={`Solved ${formatDay(day)}`}>
                <Narrow narrow={formatShortDay(day)}>{formatDay(day)}</Narrow>
            </span>
        ),
    };
    return (
        <Box
            component='tr'
            sx={{
                height: 38,
                borderTop: '1px solid rgba(42, 28, 16, 0.3)',
                ...(me && { bgcolor: 'rgba(150, 39, 26, 0.12)' }),
            }}
        >
            <Box
                component='td'
                sx={{
                    ...numberSx,
                    minWidth: 20,
                    fontSize: 20,
                    color: leader.rank > 3 ? undefined : RUBRIC,
                }}
            >
                {leader.rank}
            </Box>
            {/* The name gets the room that the other columns leave. */}
            <Box component='td' sx={{ width: 1, maxWidth: 0 }}>
                <Stack direction='row' sx={{ alignItems: 'center', gap: 1.25 }}>
                    {/* On a phone the room goes to the name. */}
                    <Box sx={{ display: { xs: 'none', sm: 'block' } }}>
                        <Avatar
                            username={leader.username}
                            displayName={leader.displayName}
                            size={26}
                            url={leader.visitor ? '' : undefined}
                        />
                    </Box>
                    <Typography
                        noWrap
                        sx={{ lineHeight: 1.3, '&&': { fontSize: { xs: 17, sm: 18 } } }}
                    >
                        {linked ? (
                            <Link
                                href={`/profile/${leader.username}`}
                                color='inherit'
                                underline='hover'
                            >
                                {leader.displayName}
                            </Link>
                        ) : (
                            leader.displayName
                        )}
                    </Typography>
                </Stack>
            </Box>
            <td>
                <Box sx={{ display: 'inline-flex', width: 20, verticalAlign: 'middle' }}>
                    <CohortIcon cohort={leader.cohort} size={20} />
                </Box>
            </td>
            {columns.map(
                ({ column }) =>
                    column in details && (
                        <Box key={column} component='td' sx={detailSx}>
                            {details[column]}
                        </Box>
                    ),
            )}
            <Box component='td' sx={{ ...numberSx, fontSize: 20 }}>
                {leader.rating}
            </Box>
        </Box>
    );
}

/** Text with a shorter version for phones, where the room goes to the name. */
function Narrow({ narrow, children }: { narrow: string; children: ReactNode }) {
    return (
        <>
            <Box component='span' sx={{ display: { sm: 'none' } }}>
                {narrow}
            </Box>
            <Box component='span' sx={{ display: { xs: 'none', sm: 'inline' } }}>
                {children}
            </Box>
        </>
    );
}

const headSx = {
    fontSize: { xs: 13.5, sm: 15 },
    fontWeight: 500,
    fontStyle: 'italic',
    lineHeight: 1,
} as const;

/** The score, the time and the day in a row. */
const detailSx = {
    whiteSpace: 'nowrap',
    fontSize: { xs: 14.5, sm: 16 },
    fontVariantNumeric: 'lining-nums tabular-nums',
} as const;

const isUser = (username?: string) => (leader: DailyMixLeader) => leader.username === username;
