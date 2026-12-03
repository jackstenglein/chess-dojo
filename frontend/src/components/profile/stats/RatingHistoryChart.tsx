import { ChartColors } from '@/style/ThemeProvider';
import { ChartsReferenceLine, LineChart } from '@mui/x-charts';
import { useMemo } from 'react';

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

    return (
        <LineChart
            colors={ChartColors}
            hideLegend
            grid={{ horizontal: true, vertical: true }}
            xAxis={[
                {
                    scaleType: 'time',
                    data: data.map((d) => d.date),
                    valueFormatter: (date: Date, context) =>
                        context.location === 'tick'
                            ? context.defaultTickLabel
                            : date.toLocaleDateString(),
                    tickLabelStyle: { fontSize: 10 },
                },
            ]}
            yAxis={[
                {
                    valueFormatter: (value: number) => `${value}`,
                    tickNumber: 8,
                    tickMinStep: 1,
                    width: 'auto',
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
                        label={`${graduation}`}
                        labelAlign='start'
                        lineStyle={{ stroke: '#ffffff', strokeWidth: 2 }}
                        labelStyle={{ fill: graduationColor, fontSize: 11, fontWeight: 800 }}
                    />
                </>
            )}
        </LineChart>
    );
}
