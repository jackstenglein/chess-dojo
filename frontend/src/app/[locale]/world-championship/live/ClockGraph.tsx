'use client';

import { formatTime, TimeRatingCard } from '@/board/pgn/boardTools/underboard/clock/ClockUsage';
import { useLightMode } from '@/style/useLightMode';
import { Box, Paper, Stack, Typography } from '@mui/material';
import { green, grey, lime, pink } from '@mui/material/colors';
import {
    AxisValueFormatterContext,
    ChartsReferenceLine,
    getValueToPositionMapper,
    LineChart,
    useChartsLayerContainerRef,
    useDrawingArea,
    useXScale,
    useYScale,
} from '@mui/x-charts';
import { useEffect, useMemo } from 'react';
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

function formatMove(value: number, context: AxisValueFormatterContext) {
    return context.location === 'tooltip' ? `Move ${value}` : `${value}`;
}

/** One player's clock, indexed by move number, with the ply a click on it goes to. */
interface ClockSeries {
    id: string;
    label: string;
    color: string;
    values: (number | null)[];
    plies: (number | null)[];
}

/** The side to move's line continues to where their clock is now. */
function withThinking(
    line: ClockPoint[],
    color: 'white' | 'black',
    thinking: ClockGraphProps['thinking'],
    moveCount: number,
): ClockPoint[] {
    if (thinking?.color !== color) {
        return line;
    }
    return [
        ...line,
        {
            moveNumber: Math.ceil((moveCount + 1) / 2),
            seconds: thinking.seconds,
            ply: moveCount,
        },
    ];
}

function alignSeries(
    id: string,
    label: string,
    color: string,
    points: ClockPoint[],
    moveNumbers: number[],
): ClockSeries {
    const byMoveNumber = new Map(points.map((point) => [point.moveNumber, point]));
    return {
        id,
        label,
        color,
        values: moveNumbers.map((moveNumber) => byMoveNumber.get(moveNumber)?.seconds ?? null),
        plies: moveNumbers.map((moveNumber) => byMoveNumber.get(moveNumber)?.ply ?? null),
    };
}

/**
 * Returns the ply of the series point closest to a click at (x, y), in pixels from the top
 * left of the chart. The series values are indexed by move number. Returns undefined if the
 * click is outside the drawing area or no series has a point at the clicked move.
 */
export function getClosestPly(
    series: ClockSeries[],
    { x, y }: { x: number; y: number },
    drawingArea: { left: number; top: number; width: number; height: number },
    xToMoveNumber: (x: number) => number,
    valueToY: (value: number) => number,
): number | undefined {
    const { left, top, width, height } = drawingArea;
    if (x < left || x > left + width || y < top || y > top + height) {
        return undefined;
    }

    const index = Math.round(xToMoveNumber(x));
    let closest: { distance: number; ply: number } | undefined;
    for (const s of series) {
        const value = s.values[index];
        const ply = s.plies[index];
        if (value === null || value === undefined || ply === null || ply === undefined) {
            continue;
        }
        const position = valueToY(value);
        if (!Number.isFinite(position)) {
            continue;
        }
        const distance = Math.abs(position - y);
        if (!closest || distance < closest.distance) {
            closest = { distance, ply };
        }
    }
    return closest?.ply;
}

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
    const colors = useMemo(
        () =>
            light
                ? { white: pink[200], black: '#212121', ideal: green[500], currentMove: grey[600] }
                : {
                      white: 'white',
                      black: 'rgb(15, 131, 171)',
                      ideal: green[500],
                      currentMove: lime[100],
                  },
        [light],
    );
    const graph = useMemo(
        () => buildClockGraph(moves, initialClock, increment),
        [moves, initialClock, increment],
    );

    const currentMove = Math.ceil(ply / 2);
    const { moveNumbers, series } = useMemo(() => {
        const whiteLine = withThinking(graph.white, 'white', thinking, moves.length);
        const blackLine = withThinking(graph.black, 'black', thinking, moves.length);
        const maxMove = Math.max(
            0,
            ...whiteLine.map((point) => point.moveNumber),
            ...blackLine.map((point) => point.moveNumber),
            ...graph.ideal.map((point) => point.moveNumber),
        );
        const moveNumbers = Array.from({ length: maxMove + 1 }, (_, moveNumber) => moveNumber);
        const series = [
            alignSeries('white', white, colors.white, whiteLine, moveNumbers),
            alignSeries('black', black, colors.black, blackLine, moveNumbers),
        ];
        if (graph.ideal.length > 0) {
            series.push(alignSeries('ideal', IDEAL, colors.ideal, graph.ideal, moveNumbers));
        }
        return { moveNumbers, series };
    }, [graph, white, black, colors, thinking, moves.length]);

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
            <Box
                sx={
                    fill
                        ? {
                              width: 1,
                              flex: 1,
                              minHeight: 160,
                              display: 'flex',
                              flexDirection: 'column',
                          }
                        : { width: 1, height: 220, display: 'flex', flexDirection: 'column' }
                }
            >
                <LineChart
                    hideLegend
                    grid={{ horizontal: true, vertical: true }}
                    // The side to move's clock changes every second, so the line follows it.
                    skipAnimation={thinking !== undefined}
                    xAxis={[
                        {
                            data: moveNumbers,
                            tickMinStep: 1,
                            valueFormatter: formatMove,
                            tickLabelStyle: { fontSize: 10 },
                        },
                    ]}
                    yAxis={[
                        {
                            min: 0,
                            valueFormatter: formatTime,
                            tickNumber: 6,
                            width: 'auto',
                            tickLabelStyle: { fontSize: 10 },
                        },
                    ]}
                    series={series.map((item) => ({
                        id: item.id,
                        label: item.label,
                        color: item.color,
                        data: item.values,
                        showMark: false,
                        valueFormatter: (value: number | null) =>
                            value === null ? null : formatTime(value),
                    }))}
                >
                    {ply > 0 && (
                        <ChartsReferenceLine
                            x={currentMove}
                            lineStyle={{
                                stroke: colors.currentMove,
                                strokeDasharray: '3 10',
                            }}
                        />
                    )}
                    <ClosestPlyClickHandler series={series} onSelectPly={onSelectPly} />
                </LineChart>
            </Box>
            <Stack
                direction='row'
                spacing={2}
                useFlexGap
                sx={{ justifyContent: 'center', flexWrap: 'wrap', mt: 0.5 }}
                data-testid='clock-legend'
            >
                {series.map((item) => (
                    <Stack
                        key={item.label}
                        direction='row'
                        spacing={0.75}
                        sx={{ alignItems: 'center' }}
                    >
                        <Box
                            sx={{
                                width: 14,
                                height: 3,
                                borderRadius: 1,
                                bgcolor: item.color,
                            }}
                        />
                        <Typography variant='caption' color='text.secondary'>
                            {item.label}
                        </Typography>
                    </Stack>
                ))}
            </Stack>
        </Paper>
    );
}

/** Goes to the move of the series point closest to a click on the chart. */
function ClosestPlyClickHandler({
    series,
    onSelectPly,
}: {
    series: ClockSeries[];
    onSelectPly: (ply: number) => void;
}) {
    const containerRef = useChartsLayerContainerRef();
    const drawingArea = useDrawingArea();
    const xScale = useXScale<'linear'>();
    const yScale = useYScale<'linear'>();

    useEffect(() => {
        const element = containerRef.current;
        if (!element) {
            return;
        }

        const onClickChart = (event: MouseEvent) => {
            const rect = element.getBoundingClientRect();
            const ply = getClosestPly(
                series,
                { x: event.clientX - rect.left, y: event.clientY - rect.top },
                drawingArea,
                (x) => xScale.invert(x),
                (value) => getValueToPositionMapper(yScale)(value),
            );
            if (ply !== undefined) {
                onSelectPly(ply);
            }
        };

        element.addEventListener('click', onClickChart);
        return () => element.removeEventListener('click', onClickChart);
    }, [containerRef, drawingArea, xScale, yScale, series, onSelectPly]);

    return null;
}
