'use client';

import { formatTime, TimeRatingCard } from '@/board/pgn/boardTools/underboard/clock/ClockUsage';
import { useLightMode } from '@/style/useLightMode';
import { Box, Paper, Stack, Typography } from '@mui/material';
import { green, grey, lime, pink } from '@mui/material/colors';
import { useCallback, useMemo } from 'react';
import { AxisOptions, Chart, Datum as ChartDatum, Series, UserSerie } from 'react-charts';
import { buildClockGraph, ClockPoint } from './clockGraphData';
import { LiveMove } from './lichessFeed';

interface ClockGraphProps {
    moves: LiveMove[];
    whiteName?: string;
    blackName?: string;
    /** What each clock starts at, and an added game's increment. */
    initialClock?: number;
    increment?: number;
    /** The main line ply on the board, marked on the graph. */
    ply: number;
    /** Goes to the position after the given ply of the game. */
    onSelectPly: (ply: number) => void;
    /** Grows to fill the room its column has, with the graph taking the extra height. */
    fill?: boolean;
    /**
     * During the game, the side to move and their ticking clock. Their line runs
     * on to it, so the graph moves with the clock. The ratings count only the
     * moves played.
     */
    thinking?: { color: 'white' | 'black'; seconds: number };
}

const IDEAL = 'Ideal clock';
/** The card is too narrow for the title and the ratings on one line. */
const NARROW = '@container (max-width: 440px)';
const CURRENT = 'Current move';

const primaryAxis: AxisOptions<ClockPoint> = {
    getValue: (datum) => datum.moveNumber,
    scaleType: 'linear',
    formatters: {
        scale: (value: number) => (value % 1 === 0 ? `${value}` : ''),
        tooltip: (value: number) => (value % 1 === 0 ? `Move ${value}` : ''),
    },
};

/** Minutes on the clock, as the axis shows them: 0:20, 1:40. */
function formatMinutes(minutes: number) {
    const m = Math.round(minutes);
    return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
}

// The clock is plotted in minutes, so the axis has round steps such as 20 minutes.
const secondaryAxes: AxisOptions<ClockPoint>[] = [
    {
        getValue: (datum) => datum.seconds / 60,
        min: 0,
        scaleType: 'linear',
        formatters: {
            scale: (value: number) => formatMinutes(value),
            tooltip: (value: number) => formatTime(Math.round(value * 60)),
        },
        tickCount: 6,
    },
];

/** Same as the game editor's last name: the shortest name that is still clear. */
function shortName(name: string | undefined, fallback: string) {
    return name?.split(/[\s,]+/)[0] || fallback;
}

/**
 * Both players' clocks over the game on one graph, from the move times Lichess
 * sends, with the time management rating of each, as in the game editor.
 */
export function ClockGraph({
    moves,
    whiteName,
    blackName,
    initialClock,
    increment,
    ply,
    onSelectPly,
    fill,
    thinking,
}: ClockGraphProps) {
    const light = useLightMode();
    const white = shortName(whiteName, 'White');
    const black = shortName(blackName, 'Black');
    const graph = useMemo(
        () => buildClockGraph(moves, initialClock, increment),
        [moves, initialClock, increment],
    );

    const currentMove = Math.ceil(ply / 2);
    const top = graph.white[0]?.seconds ?? 0;
    const data = useMemo((): UserSerie<ClockPoint>[] => {
        // The side to move's line goes on to where their clock is now.
        const withNow = (line: ClockPoint[], color: 'white' | 'black') =>
            thinking?.color === color
                ? [
                      ...line,
                      {
                          moveNumber: Math.ceil((moves.length + 1) / 2),
                          seconds: thinking.seconds,
                          ply: moves.length,
                      },
                  ]
                : line;
        const series: UserSerie<ClockPoint>[] = [
            { label: white, data: withNow(graph.white, 'white') },
            { label: black, data: withNow(graph.black, 'black') },
        ];
        if (graph.ideal.length > 0) {
            series.push({ label: IDEAL, data: graph.ideal });
        }
        if (ply > 0) {
            series.push({
                label: CURRENT,
                data: [
                    { moveNumber: currentMove, seconds: 0, ply },
                    { moveNumber: currentMove, seconds: top, ply },
                ],
            });
        }
        return series;
    }, [graph, white, black, ply, currentMove, top, thinking, moves.length]);

    const getSeriesStyle = useCallback(
        (series: Series<ClockPoint>) => {
            if (series.label === CURRENT) {
                const color = light ? grey[600] : lime[100];
                return { fill: color, stroke: color, strokeDasharray: '3 10' };
            }
            if (series.label === IDEAL) {
                return { fill: green[500], stroke: green[500] };
            }
            if (series.label === white) {
                const color = light ? pink[200] : 'white';
                return { fill: color, stroke: color };
            }
            const color = light ? '#212121' : 'rgb(15, 131, 171)';
            return { fill: color, stroke: color };
        },
        [light, white],
    );

    if (!graph.hasClocks) {
        return null;
    }

    const rated = graph.whiteRating || graph.blackRating;
    return (
        <Paper
            variant='outlined'
            sx={{
                p: 1.5,
                containerType: 'inline-size',
                ...(fill && { flex: '1 1 0', display: 'flex', flexDirection: 'column' }),
            }}
            data-testid='clock-graph'
        >
            <Stack
                direction='row'
                spacing={1}
                useFlexGap
                sx={{ alignItems: 'center', flexWrap: 'wrap', mb: 1 }}
            >
                <Typography variant='subtitle1' sx={{ fontWeight: 800, flexGrow: 1 }}>
                    Clock
                </Typography>
                {rated && (
                    <Typography
                        variant='caption'
                        color='text.secondary'
                        sx={{ display: 'none', [NARROW]: { display: 'block' } }}
                    >
                        Time management
                    </Typography>
                )}
                {rated && (
                    <Stack
                        direction='row'
                        spacing={1}
                        sx={{ alignItems: 'center', [NARROW]: { flexBasis: '100%' } }}
                        data-testid='clock-ratings'
                    >
                        <Typography
                            variant='caption'
                            color='text.secondary'
                            sx={{ [NARROW]: { display: 'none' } }}
                        >
                            Time management
                        </Typography>
                        <Box sx={{ [NARROW]: { flex: 1, minWidth: 0 } }}>
                            <TimeRatingCard
                                backgroundColor='common.white'
                                title={white}
                                titleColor='grey.800'
                                rating={graph.whiteRating?.rating ?? -1}
                                ratingColor='common.black'
                                area={graph.whiteRating?.area ?? 0}
                                movedFasterTooltip='Moved faster than the ideal clock'
                                movedSlowerTooltip='Moved slower than the ideal clock'
                                minWidth={0}
                            />
                        </Box>
                        <Box sx={{ [NARROW]: { flex: 1, minWidth: 0 } }}>
                            <TimeRatingCard
                                backgroundColor='#121212'
                                title={black}
                                titleColor='rgba(255, 255, 255, 0.7)'
                                rating={graph.blackRating?.rating ?? -1}
                                ratingColor='common.white'
                                area={graph.blackRating?.area ?? 0}
                                movedFasterTooltip='Moved faster than the ideal clock'
                                movedSlowerTooltip='Moved slower than the ideal clock'
                                minWidth={0}
                            />
                        </Box>
                    </Stack>
                )}
            </Stack>
            <Box sx={fill ? { width: 1, flex: 1, minHeight: 160 } : { width: 1, height: 220 }}>
                <Chart
                    options={{
                        data,
                        primaryAxis,
                        secondaryAxes,
                        dark: !light,
                        getSeriesStyle,
                        onClickDatum: (datum: ChartDatum<ClockPoint> | null) => {
                            if (datum && datum.seriesLabel !== CURRENT) {
                                onSelectPly(datum.originalDatum.ply);
                            }
                        },
                        tooltip: {
                            showDatumInTooltip: (datum) => datum.seriesLabel !== CURRENT,
                        },
                    }}
                />
            </Box>
            <Stack
                direction='row'
                spacing={2}
                useFlexGap
                sx={{ justifyContent: 'center', flexWrap: 'wrap', mt: 0.5 }}
                data-testid='clock-legend'
            >
                {data
                    .filter((series) => series.label !== CURRENT)
                    .map((series) => (
                        <Stack
                            key={series.label}
                            direction='row'
                            spacing={0.75}
                            sx={{ alignItems: 'center' }}
                        >
                            <Box
                                sx={{
                                    width: 14,
                                    height: 3,
                                    borderRadius: 1,
                                    bgcolor: getSeriesStyle({
                                        label: series.label,
                                    } as Series<ClockPoint>).stroke,
                                }}
                            />
                            <Typography variant='caption' color='text.secondary'>
                                {series.label}
                            </Typography>
                        </Stack>
                    ))}
            </Stack>
        </Paper>
    );
}
