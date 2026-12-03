import { ChessDojoIcon } from '@/style/ChessDojoIcon';
import { ChartColors } from '@/style/ThemeProvider';
import { Box, Tooltip } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import {
    ChartsReferenceLine,
    LineChart,
    useDrawingArea,
    useXAxisTicks,
    useXScale,
} from '@mui/x-charts';
import { useMemo } from 'react';

const X_AXIS_ID = 'date';

/** How close to the plot's edges a vertical grid line can be before it reads as a border. */
const GRID_EDGE_GAP = 6;

/**
 * Vertical grid lines at the x-axis ticks, minus any right at the plot's edges. The built-in grid can't skip ticks on a time axis.
 */
function VerticalGrid() {
    const ticks = useXAxisTicks(X_AXIS_ID);
    const { left, top, width, height } = useDrawingArea();
    const theme = useTheme();
    return (
        <g>
            {ticks
                .filter(
                    ({ offset }) =>
                        offset > left + GRID_EDGE_GAP && offset < left + width - GRID_EDGE_GAP,
                )
                .map(({ offset }) => (
                    <line
                        key={offset}
                        x1={offset}
                        x2={offset}
                        y1={top}
                        y2={top + height}
                        stroke={theme.palette.divider}
                        shapeRendering='crispEdges'
                    />
                ))}
        </g>
    );
}

/** The size of the joined-the-Dojo marker, in pixels. */
const JOINED_ICON_SIZE = 16;

/**
 * A Dojo icon sitting on the x-axis line at the date the user joined, with the date on
 * hover. Hidden when the date falls outside the chart's range.
 */
function JoinedMarker({ date, tooltip }: { date: Date; tooltip: string }) {
    const xScale = useXScale<'time'>(X_AXIS_ID);
    const { left, top, width, height } = useDrawingArea();
    const x = xScale(date);
    if (x === undefined || x < left || x > left + width) {
        return null;
    }
    return (
        <foreignObject
            x={x - JOINED_ICON_SIZE / 2}
            y={top + height - JOINED_ICON_SIZE / 2}
            width={JOINED_ICON_SIZE}
            height={JOINED_ICON_SIZE}
            style={{ overflow: 'visible' }}
        >
            <Tooltip title={tooltip} placement='top'>
                <Box
                    component='span'
                    data-testid='rating-chart-joined'
                    sx={{
                        display: 'flex',
                        cursor: 'default',
                        // Matches the chart's background, so the axis line stops at the icon.
                        bgcolor: 'background.paper',
                    }}
                >
                    <ChessDojoIcon sx={{ fontSize: JOINED_ICON_SIZE, color: 'text.secondary' }} />
                </Box>
            </Tooltip>
        </foreignObject>
    );
}

interface RatingHistoryChartProps {
    data: { date: Date; rating: number }[];
    label?: string;
    /** A rating to mark with a horizontal line, such as the next graduation. */
    graduation?: number;
    /** The line's color, such as the next cohort's color. */
    graduationColor?: string;
    /** When the user joined the Dojo, marked on the x-axis with this hover text. */
    joined?: { date: Date; tooltip: string };
}

export function RatingHistoryChart({
    data,
    label,
    graduation,
    graduationColor,
    joined,
}: RatingHistoryChartProps) {
    // Size the y-axis off the ratings themselves, then stretch it just enough to keep the
    // graduation line in view. Padding off the combined range would squash the real data
    // whenever the graduation sits far above it.
    const yDomain = useMemo(() => {
        if (!graduation || data.length === 0) {
            return undefined;
        }
        const ratings = data.map((d) => d.rating);
        const ratingMin = Math.min(...ratings);
        const ratingMax = Math.max(...ratings);
        const spread = ratingMax - ratingMin;
        const padding = Math.max(10, spread * 0.08);
        // A flat history would otherwise sit on the x-axis once the graduation widens the range.
        const bottomPadding = Math.max(
            padding,
            (Math.max(ratingMax, graduation) - ratingMin) * 0.06,
        );
        return {
            min: Math.floor(Math.min(ratingMin - bottomPadding, graduation - padding)),
            max: Math.ceil(Math.max(ratingMax + padding, graduation + Math.max(10, spread * 0.03))),
        };
    }, [data, graduation]);

    return (
        <LineChart
            colors={ChartColors}
            hideLegend
            grid={{ horizontal: true }}
            xAxis={[
                {
                    id: X_AXIS_ID,
                    scaleType: 'time',
                    data: data.map((d) => d.date),
                    valueFormatter: (date: Date, context) =>
                        context.location === 'tick'
                            ? context.defaultTickLabel
                            : date.toLocaleDateString(),
                    tickLabelStyle: { fontSize: 10 },
                    disableTicks: true,
                },
            ]}
            yAxis={[
                {
                    valueFormatter: (value: number) => `${value}`,
                    tickNumber: 8,
                    tickMinStep: 1,
                    width: 'auto',
                    disableTicks: true,
                    tickLabelStyle: { fontSize: 10 },
                    ...yDomain,
                },
            ]}
            series={[
                {
                    label,
                    data: data.map((d) => d.rating),
                    showMark: data.length === 1,
                    valueFormatter: (value) => `${value ?? ''}`,
                },
            ]}
        >
            <VerticalGrid />
            {!!graduation && (
                // A white line with a border in the cohort's color: the wide colored line
                // underneath shows past both edges of the white one drawn on top.
                <>
                    <ChartsReferenceLine
                        y={graduation}
                        lineStyle={{ stroke: graduationColor, strokeWidth: 6 }}
                    />
                    <ChartsReferenceLine
                        y={graduation}
                        lineStyle={{ stroke: '#ffffff', strokeWidth: 2 }}
                    />
                </>
            )}
            {joined && <JoinedMarker date={joined.date} tooltip={joined.tooltip} />}
        </LineChart>
    );
}
