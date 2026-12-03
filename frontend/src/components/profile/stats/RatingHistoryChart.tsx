import { ChartColors } from '@/style/ThemeProvider';
import { useTheme } from '@mui/material/styles';
import { ChartsReferenceLine, LineChart, useDrawingArea, useXAxisTicks } from '@mui/x-charts';
import { useMemo } from 'react';

/**
 * A border around the plot area. Drawn after the lines, so their ends sit under it
 * instead of running past the last grid line.
 */
function PlotFrame() {
    const { left, top, width, height } = useDrawingArea();
    const theme = useTheme();
    return (
        <rect
            x={left}
            y={top}
            width={width}
            height={height}
            fill='none'
            stroke={theme.palette.divider}
            strokeWidth={1}
            shapeRendering='crispEdges'
        />
    );
}

const X_AXIS_ID = 'date';

/** How close to the frame a vertical grid line can be before it reads as a doubled border. */
const GRID_EDGE_GAP = 6;

/**
 * Vertical grid lines at the x-axis ticks, minus any that would sit just inside the
 * frame. The built-in grid can't skip ticks on a time axis.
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

interface RatingHistoryChartProps {
    data: { date: Date; rating: number }[];
    label?: string;
    /** A rating to mark with a horizontal line, such as the next graduation. */
    graduation?: number;
    /** The line's color, such as the next cohort's color. */
    graduationColor?: string;
}

export function RatingHistoryChart({
    data,
    label,
    graduation,
    graduationColor,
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

    // A label right at the plot's edge gets cut off, so leave it to the frame.
    const isInnerLabel = useMemo(() => {
        if (data.length < 2) {
            return () => true;
        }
        const first = data[0].date.getTime();
        const last = data[data.length - 1].date.getTime();
        const margin = (last - first) * 0.02;
        return (date: Date) => date.getTime() - first > margin && last - date.getTime() > margin;
    }, [data]);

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
                    tickLabelInterval: isInnerLabel,
                    disableTicks: true,
                },
            ]}
            yAxis={[
                {
                    valueFormatter: (value: number) => `${value}`,
                    tickNumber: 8,
                    tickMinStep: 1,
                    width: 'auto',
                    disableLine: true,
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
            <PlotFrame />
        </LineChart>
    );
}
