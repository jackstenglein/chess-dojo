import { useAuth } from '@/auth/Auth';
import { useReconcile } from '@/board/Board';
import { useChess } from '@/board/pgn/PgnBoard';
import { Link } from '@/components/navigation/Link';
import { BullseyeIcon } from '@/style/BullseyeIcon';
import { RabbitIcon } from '@/style/RabbitIcon';
import { TurtleIcon } from '@/style/TurtleIcon';
import { useLightMode } from '@/style/useLightMode';
import { Chess, Event, EventType, Move } from '@jackstenglein/chess';
import { clockToSeconds } from '@jackstenglein/chess-dojo-common/src/pgn/clock';
import { Edit, Leaderboard, Person } from '@mui/icons-material';
import { Box, Card, CardContent, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import { green, grey, lime } from '@mui/material/colors';
import {
    AxisValueFormatterContext,
    BarChart,
    ChartsReferenceLine,
    getValueToPositionMapper,
    LineChart,
    useChartsLayerContainerRef,
    useDrawingArea,
    useXScale,
    useYAxes,
} from '@mui/x-charts';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useMemo, useState } from 'react';
import { TimeControlEditor } from '../tags/TimeControlEditor';
import ClockEditor from './ClockEditor';
import { TimeControlDescription } from './TimeControlDescription';
import {
    calculateTimeRating,
    getPerfectLineSeconds,
    getTimeRatingMaxMove,
    getTimeRatingStartMove,
    MIN_MOVE,
    MIN_TIME_CONTROL,
} from './rating/clockRating';

export const IDEAL_PACE_RATING_THRESHOLD = 2500;

const plyToMoveNumber = (ply: number): number => {
    if (ply < 1) {
        return 0;
    }
    return Math.ceil(ply / 2);
};

export interface Datum {
    moveNumber: number;
    seconds: number;
    move: Move | null;
}

export interface RemainingSeries {
    id: string;
    label: string;
    color: string;
    yAxisId: 'clock';
    values: (number | null)[];
    moves: (Move | null)[];
}

export function getRemainingSeries(
    id: string,
    label: string,
    color: string,
    data: Datum[],
    moveNumbers: number[],
): RemainingSeries {
    const byMoveNumber = new Map(data.map((d) => [d.moveNumber, d]));
    const aligned = moveNumbers.map((moveNumber) => byMoveNumber.get(moveNumber));
    return {
        id,
        label,
        color,
        yAxisId: 'clock',
        values: aligned.map((d) => d?.seconds ?? null),
        moves: aligned.map((d) => d?.move ?? null),
    };
}

/**
 * Returns the upper and lower clock bounds (in seconds) of the green "Ideal Pace Zone"
 * margin-of-error band around the ideal clock curve at a given move.
 */
export function getPaceZoneBounds(
    idealSeconds: number,
    initialSeconds: number,
): { upper: number; lower: number } {
    const margin = Math.round(0.08 * idealSeconds + 0.02 * initialSeconds);
    return {
        upper: idealSeconds + margin,
        lower: Math.max(0, idealSeconds - margin),
    };
}

/**
 * Returns the series point closest to a click at (x, y), in pixels from the top left of the
 * chart. The series values must be indexed by move number. Returns undefined if the click is
 * outside the drawing area or no series has a point at the clicked move.
 */
export function getClosestMove(
    series: RemainingSeries[],
    { x, y }: { x: number; y: number },
    drawingArea: { left: number; top: number; width: number; height: number },
    xToMoveNumber: (x: number) => number,
    valueToY: (yAxisId: RemainingSeries['yAxisId'], value: number) => number | undefined,
): { distance: number; move: Move | null } | undefined {
    const { left, top, width, height } = drawingArea;
    if (x < left || x > left + width || y < top || y > top + height) {
        return undefined;
    }

    const index = Math.round(xToMoveNumber(x));
    let closest: { distance: number; move: Move | null } | undefined;
    for (const s of series) {
        const value = s.values[index];
        const position =
            value === null || value === undefined ? undefined : valueToY(s.yAxisId, value);
        if (position === undefined) {
            continue;
        }
        const distance = Math.abs(position - y);
        if (!closest || distance < closest.distance) {
            closest = { distance, move: s.moves[index] };
        }
    }
    return closest;
}

export function formatTime(value: number): string {
    let result = '';
    if (value < 0) {
        result = '-';
        value = Math.abs(value);
    }

    const hours = Math.floor(value / 3600);
    if (hours > 0) {
        result = `${hours}:`;
    }

    const minutes = Math.floor((value % 3600) / 60);
    result += `${minutes.toLocaleString(undefined, { minimumIntegerDigits: 2 })}:`;

    const seconds = (value % 3600) % 60;
    result += seconds.toLocaleString(undefined, { minimumIntegerDigits: 2 });
    return result;
}

function formatShortTime(value: number, showZeroUnit = true): string {
    if (value === 0) {
        return showZeroUnit ? '0m' : '0';
    }
    const sign = value < 0 ? '-' : '';
    const abs = Math.abs(value);
    if (abs >= 60) {
        const minutes = Math.round(abs / 60);
        return `${sign}${minutes}m`;
    }
    return `${sign}${Math.round(abs)}s`;
}

export function getInitialClock(timeControl?: string): number {
    if (!timeControl) {
        return 0;
    }

    const descriptor = timeControl.split(':')[0];
    const time = descriptor.split('/').slice(-1)[0];
    const startTime = parseInt(time?.split('+')[0]);
    if (isNaN(startTime) || startTime <= 0) {
        return 0;
    }

    return startTime;
}

export function getIncrement(timeControl?: string): number {
    if (!timeControl) {
        return 0;
    }

    const descriptor = timeControl.split(':')[0];
    const time = descriptor.split('/').slice(-1)[0];
    if (!time) {
        return 0;
    }

    const tokens = time.split('+');
    if (tokens.length < 2) {
        return 0;
    }
    const increment = parseInt(tokens[1]);
    if (!increment || isNaN(increment) || increment <= 0) {
        return 0;
    }
    return increment;
}

function shouldRerender(chess: Chess, event: Event): boolean {
    if (event.type === EventType.UpdateCommand) {
        return event.commandName === 'clk';
    }
    if (event.type === EventType.UpdateHeader) {
        return event.headerName === 'TimeControl';
    }
    if (event.type === EventType.LegalMove) {
        return true;
    }
    if (event.type === EventType.DeleteMove) {
        return !event.mainlineMove;
    }
    if (event.type === EventType.DeleteBeforeMove) {
        return true;
    }
    if (event.type === EventType.PromoteVariation) {
        return chess.isInMainline(event.variantRoot);
    }
    return false;
}

interface ClockUsageProps {
    showEditor?: boolean;
}

const ClockUsage: React.FC<ClockUsageProps> = ({ showEditor }) => {
    const { chess } = useChess();
    const { user } = useAuth();
    const leaderboardHref = user?.dojoCohort
        ? `/scoreboard/time-management/${user.dojoCohort}`
        : '/scoreboard/time-management';
    const t = useTranslations('analysisBoard.underboard.clock');
    const light = useLightMode();
    const [forceRender, setForceRender] = useState(0);
    const reconcile = useReconcile();
    const [showTimeControlEditor, setShowTimeControlEditor] = useState(false);

    const timeControls = chess?.header().tags.TimeControl?.items;
    const whiteElo = chess?.header().getRawValue('WhiteElo') || undefined;
    const blackElo = chess?.header().getRawValue('BlackElo') || undefined;

    const seriesLabels = useMemo(
        () => ({
            white: t('whiteLabel'),
            black: t('blackLabel'),
            ideal: t('idealClockSeriesLabel'),
            totalTime: t('totalTimeLabel'),
        }),
        [t],
    );

    const colors = light
        ? {
              white: '#475569',
              black: '#0284c7',
              ideal: green[600],
              currentMove: grey[600],
          }
        : {
              white: '#f8fafc',
              black: '#38bdf8',
              ideal: '#4ade80',
              currentMove: lime[100],
          };

    useEffect(() => {
        if (chess && showEditor) {
            const observer = {
                types: [
                    EventType.UpdateCommand,
                    EventType.UpdateHeader,
                    EventType.LegalMove,
                    EventType.DeleteMove,
                    EventType.DeleteBeforeMove,
                    EventType.PromoteVariation,
                ],
                handler: (event: Event) => {
                    if (shouldRerender(chess, event)) {
                        setForceRender((v) => v + 1);
                    }
                },
            };

            chess.addObserver(observer);
            return () => chess.removeObserver(observer);
        }
    }, [chess, setForceRender, showEditor]);

    const data = useMemo(() => {
        if (!chess || forceRender < 0) {
            return {
                whiteClockRating: -1,
                whiteClockArea: 0,
                blackClockRating: -1,
                blackClockArea: 0,
                timeRatingEnabled: false,
                initialTimeControl: 0,
                incrementSeconds: 0,
                startMove: MIN_MOVE,
                whiteClock: [],
                blackClock: [],
                idealClock: [],
                currentMoveNumber: undefined,
                whiteTimePerMove: [],
                blackTimePerMove: [],
                whiteSecTotal: 0,
                blackSecTotal: 0,
            };
        }

        let timeControl = timeControls?.[0] ?? {};
        const initialTimeControl = timeControl.seconds ?? 0;
        const incrementSeconds = Math.max(0, timeControl.increment ?? 0);
        const maxRatedMove = getTimeRatingMaxMove(timeControls ?? [{}]);

        let timeControlIdx = 0;
        let pliesSinceTimeControl = 0;

        const whiteClockDisplay: Datum[] = [
            {
                moveNumber: 0,
                seconds: timeControl.seconds || 0,
                move: null,
            },
        ];
        const blackClockDisplay: Datum[] = [
            {
                moveNumber: 0,
                seconds: timeControl.seconds || 0,
                move: null,
            },
        ];

        const currentLineMoveNumber = plyToMoveNumber(chess.currentMove()?.ply ?? 0);
        const whiteTimePerMove: Datum[] = [];
        const blackTimePerMove: Datum[] = [];

        const perfectLine: Datum[] = [];

        let whiteSecTotal = 0;
        let blackSecTotal = 0;
        let hasClockData = false;
        let pendingWhiteBonus = 0;
        let pendingBlackBonus = 0;

        const moves = chess.history();
        for (let i = 0; i < moves.length; i += 2) {
            const bonus = Math.max(0, timeControl.increment || timeControl.delay || 0);
            let additionalTime = 0;

            if (timeControl.moves && pliesSinceTimeControl / 2 === timeControl.moves - 1) {
                if (timeControlIdx + 1 < (timeControls?.length ?? 0)) {
                    timeControlIdx++;
                }
                timeControl = timeControls?.[timeControlIdx] || {};
                additionalTime = Math.max(0, timeControl.seconds || 0);
                pliesSinceTimeControl = 0;
            } else {
                pliesSinceTimeControl += 2;
            }

            const firstTime = clockToSeconds(moves[i]?.commentDiag?.clk);
            if (firstTime !== undefined) {
                hasClockData = true;
            }
            whiteClockDisplay.push({
                moveNumber: i / 2 + 1,
                seconds:
                    firstTime !== undefined
                        ? firstTime
                        : whiteClockDisplay[whiteClockDisplay.length - 1].seconds,
                move: moves[i],
            });

            const secondTime = clockToSeconds(moves[i + 1]?.commentDiag?.clk);
            if (secondTime !== undefined) {
                hasClockData = true;
            }
            blackClockDisplay.push({
                moveNumber: i / 2 + 1,
                seconds:
                    secondTime !== undefined
                        ? secondTime
                        : blackClockDisplay[blackClockDisplay.length - 1].seconds,
                move: moves[i + 1] ? moves[i + 1] : moves[i],
            });

            pendingWhiteBonus += additionalTime + bonus;
            let whiteSeconds = 0;
            if (firstTime !== undefined) {
                whiteSeconds =
                    whiteClockDisplay[whiteClockDisplay.length - 2].seconds -
                    whiteClockDisplay[whiteClockDisplay.length - 1].seconds +
                    pendingWhiteBonus;
                pendingWhiteBonus = 0;
            }
            whiteTimePerMove.push({
                moveNumber: i / 2 + 1,
                seconds: whiteSeconds,
                move: moves[i],
            });

            let blackSeconds = 0;
            if (moves[i + 1]) {
                pendingBlackBonus += additionalTime + bonus;
                if (secondTime !== undefined) {
                    blackSeconds =
                        blackClockDisplay[blackClockDisplay.length - 2].seconds -
                        blackClockDisplay[blackClockDisplay.length - 1].seconds +
                        pendingBlackBonus;
                    pendingBlackBonus = 0;
                }
            }
            blackTimePerMove.push({
                moveNumber: i / 2 + 1,
                seconds: blackSeconds,
                move: moves[i + 1] ? moves[i + 1] : moves[i],
            });

            whiteSecTotal += whiteTimePerMove[whiteTimePerMove.length - 1].seconds;
            blackSecTotal += blackTimePerMove[blackTimePerMove.length - 1].seconds;
        }

        if (whiteTimePerMove.length === 0) {
            whiteTimePerMove.push({
                moveNumber: 0,
                seconds: 0,
                move: null,
            });
        }
        if (blackTimePerMove.length === 0) {
            blackTimePerMove.push({
                moveNumber: 0,
                seconds: 0,
                move: null,
            });
        }

        const tcs = timeControls ?? [{}];
        const startMove = hasClockData
            ? getTimeRatingStartMove(tcs, whiteClockDisplay, blackClockDisplay)
            : MIN_MOVE;

        if (initialTimeControl >= MIN_TIME_CONTROL && moves.length > 0) {
            perfectLine.push({
                moveNumber: 0,
                move: null,
                seconds: initialTimeControl,
            });
            for (let i = 0; i < moves.length; i += 2) {
                const moveNumber = i / 2 + 1;
                if (moveNumber > maxRatedMove) {
                    continue;
                }
                perfectLine.push({
                    moveNumber,
                    move: moves[i],
                    seconds:
                        moveNumber < startMove
                            ? initialTimeControl
                            : getPerfectLineSeconds(tcs, moveNumber, startMove),
                });
            }
        }

        const { rating: whiteClockRating, area: whiteClockArea } = calculateTimeRating(
            tcs,
            whiteClockDisplay,
            startMove,
        ) ?? { rating: -1, area: 0 };
        const { rating: blackClockRating, area: blackClockArea } = calculateTimeRating(
            tcs,
            blackClockDisplay,
            startMove,
        ) ?? { rating: -1, area: 0 };

        return {
            whiteClockRating,
            whiteClockArea,
            blackClockRating,
            blackClockArea,
            timeRatingEnabled: whiteClockRating >= 0 || blackClockRating >= 0,
            initialTimeControl,
            incrementSeconds,
            startMove,
            whiteClock: whiteClockDisplay,
            blackClock: blackClockDisplay,
            idealClock: perfectLine,
            currentMoveNumber: chess.isInMainline() ? currentLineMoveNumber : undefined,
            whiteTimePerMove,
            blackTimePerMove,
            whiteSecTotal,
            blackSecTotal,
        };
    }, [chess, timeControls, forceRender]);

    if (!chess) {
        return null;
    }

    const onClickMove = (move: Move | null) => {
        chess.seek(move);
        reconcile();
    };

    const onUpdateTimeControl = (value: string) => {
        chess.setHeader('TimeControl', value);
        setShowTimeControlEditor(false);
    };

    const moveNumbers = data.whiteClock.map((d) => d.moveNumber);
    const totalMoves = Math.max(0, moveNumbers.length - 1);
    const remainingSeries = [
        getRemainingSeries('white', seriesLabels.white, colors.white, data.whiteClock, moveNumbers),
        getRemainingSeries('black', seriesLabels.black, colors.black, data.blackClock, moveNumbers),
    ];
    if (data.idealClock.length > 0) {
        remainingSeries.push(
            getRemainingSeries(
                'ideal',
                seriesLabels.ideal,
                colors.ideal,
                data.idealClock,
                moveNumbers,
            ),
        );
    }

    const whiteMoveTimeData = data.whiteTimePerMove.map((d) => Math.max(0, d.seconds));
    const blackMoveTimeData = data.blackTimePerMove.map((d) => -Math.max(0, d.seconds));
    const rawMaxMoveSeconds = Math.max(
        60,
        ...whiteMoveTimeData,
        ...blackMoveTimeData.map(Math.abs),
    );
    const maxMoveSeconds = Math.ceil(rawMaxMoveSeconds / 60) * 60;

    const whiteRemainingEnd = data.whiteClock.at(-1)?.seconds;
    const blackRemainingEnd = data.blackClock.at(-1)?.seconds;

    const moveValueFormatter = (value: number, context: AxisValueFormatterContext) =>
        context.location === 'tooltip' ? t('moveTooltip', { value }) : `${value}`;
    const formatClockAxis = (value: number) => formatShortTime(value, true);
    const formatMoveTimeAxis = (value: number) => formatShortTime(value, false);
    const formatClockTooltip = (value: number | null) =>
        value === null ? null : formatTime(value);

    const paceZoneLabel =
        data.incrementSeconds > 0
            ? `Ideal Pace Zone (with +${data.incrementSeconds}s)`
            : 'Ideal Pace Zone';

    return (
        <CardContent sx={{ height: 1 }}>
            <Stack
                spacing={2.5}
                sx={{
                    height: 1,
                    // The panel scrolls, so the charts keep their full height
                    // instead of being squeezed to fit it.
                    '& > *': { flexShrink: 0 },
                }}
            >
                <Stack spacing={0.25}>
                    <Stack
                        direction='row'
                        spacing={0.5}
                        sx={{
                            alignItems: 'center',
                            justifyContent: 'space-between',
                        }}
                    >
                        <Stack
                            direction='row'
                            spacing={0.5}
                            sx={{
                                alignItems: 'center',
                            }}
                        >
                            <Typography
                                variant='caption'
                                sx={{
                                    color: 'text.secondary',
                                    fontWeight: 600,
                                    letterSpacing: '0.06em',
                                    textTransform: 'uppercase',
                                }}
                            >
                                {t('timeControlLabel')}
                            </Typography>

                            {showEditor && (
                                <Tooltip title={t('editTimeControlTooltip')}>
                                    <IconButton
                                        size='small'
                                        sx={{ position: 'relative', top: '-1px' }}
                                        onClick={() => setShowTimeControlEditor(true)}
                                    >
                                        <Edit fontSize='inherit' />
                                    </IconButton>
                                </Tooltip>
                            )}
                        </Stack>

                        <Link
                            href={leaderboardHref}
                            underline='hover'
                            sx={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 0.5,
                                fontSize: '0.75rem',
                                fontWeight: 600,
                            }}
                        >
                            <Leaderboard sx={{ fontSize: '0.95rem' }} />
                            Leaderboard
                        </Link>
                    </Stack>
                    <TimeControlDescription timeControls={timeControls || []} />
                </Stack>

                {data.timeRatingEnabled && (
                    <Stack direction='row' spacing={1.5} sx={{ width: 1 }}>
                        <PlayerPaceSummaryCard
                            title={whiteElo ? `${t('whiteLabel')} (${whiteElo})` : t('whiteLabel')}
                            accentColor={colors.white}
                            idealColor={colors.ideal}
                            rating={data.whiteClockRating}
                            area={data.whiteClockArea}
                            remainingSeconds={whiteRemainingEnd}
                            movedFasterTooltip={t('movedFasterTooltip')}
                            movedSlowerTooltip={t('movedSlowerTooltip')}
                        />
                        <PlayerPaceSummaryCard
                            title={blackElo ? `${t('blackLabel')} (${blackElo})` : t('blackLabel')}
                            accentColor={colors.black}
                            borderColor={colors.black}
                            idealColor={colors.ideal}
                            rating={data.blackClockRating}
                            area={data.blackClockArea}
                            remainingSeconds={blackRemainingEnd}
                            movedFasterTooltip={t('movedFasterTooltip')}
                            movedSlowerTooltip={t('movedSlowerTooltip')}
                        />
                    </Stack>
                )}

                <Card variant='outlined' sx={{ p: 1.5, borderRadius: 2 }}>
                    <Stack spacing={0.5}>
                        <Typography variant='subtitle2' sx={{ fontWeight: 600 }}>
                            {totalMoves > 0
                                ? `${t('remainingClockLabel')} (1–${totalMoves})`
                                : t('remainingClockLabel')}
                        </Typography>
                        <Box sx={{ width: 1 }}>
                            <LineChart
                                height={280}
                                hideLegend
                                grid={{ horizontal: true, vertical: true }}
                                xAxis={[
                                    {
                                        data: moveNumbers,
                                        tickMinStep: 1,
                                        valueFormatter: moveValueFormatter,
                                        tickLabelStyle: { fontSize: 10 },
                                    },
                                ]}
                                yAxis={[
                                    {
                                        id: 'clock',
                                        min: 0,
                                        valueFormatter: formatClockAxis,
                                        tickNumber: 6,
                                        width: 'auto',
                                        tickLabelStyle: { fontSize: 10 },
                                    },
                                ]}
                                series={remainingSeries.map((series) => ({
                                    id: series.id,
                                    label: series.label,
                                    color: series.color,
                                    yAxisId: series.yAxisId,
                                    data: series.values,
                                    showMark: false,
                                    valueFormatter: formatClockTooltip,
                                }))}
                            >
                                {data.idealClock.length >= 2 && (
                                    <PaceZoneOverlay
                                        idealClock={data.idealClock}
                                        initialSeconds={data.initialTimeControl}
                                        startMove={data.startMove}
                                        light={light}
                                        idealLabel={paceZoneLabel}
                                    />
                                )}
                                {data.currentMoveNumber !== undefined && (
                                    <ChartsReferenceLine
                                        x={data.currentMoveNumber}
                                        lineStyle={{
                                            stroke: colors.currentMove,
                                            strokeDasharray: '3 10',
                                        }}
                                    />
                                )}
                                <ClosestMoveClickHandler
                                    series={remainingSeries}
                                    onClick={onClickMove}
                                />
                            </LineChart>
                        </Box>
                    </Stack>
                </Card>

                <Card variant='outlined' sx={{ p: 1.5, borderRadius: 2 }}>
                    <Stack spacing={0.25}>
                        <Typography variant='subtitle2' sx={{ fontWeight: 600 }}>
                            {t('timeUsedPerMoveLabel')}
                        </Typography>
                        <Typography variant='caption' sx={{ color: 'text.secondary' }}>
                            + {t('whiteLabel')} / − {t('blackLabel')}
                        </Typography>
                        <Box sx={{ width: 1 }}>
                            <BarChart
                                height={200}
                                hideLegend
                                borderRadius={4}
                                margin={{ top: 10, bottom: 24, left: 4, right: 12 }}
                                grid={{ horizontal: true }}
                                xAxis={[
                                    {
                                        scaleType: 'band',
                                        data: data.whiteTimePerMove.map((d) => d.moveNumber),
                                        valueFormatter: moveValueFormatter,
                                        tickLabelStyle: { fontSize: 10 },
                                        categoryGapRatio: 0.45,
                                    },
                                ]}
                                yAxis={[
                                    {
                                        min: -maxMoveSeconds,
                                        max: maxMoveSeconds,
                                        valueFormatter: formatMoveTimeAxis,
                                        tickNumber: 4,
                                        width: 'auto',
                                        tickLabelStyle: { fontSize: 10 },
                                    },
                                ]}
                                series={[
                                    {
                                        id: 'white',
                                        label: seriesLabels.white,
                                        color: colors.white,
                                        stack: 'timePerMove',
                                        data: whiteMoveTimeData,
                                        valueFormatter: (value) => formatTime(Math.abs(value ?? 0)),
                                    },
                                    {
                                        id: 'black',
                                        label: seriesLabels.black,
                                        color: colors.black,
                                        stack: 'timePerMove',
                                        data: blackMoveTimeData,
                                        valueFormatter: (value) => formatTime(Math.abs(value ?? 0)),
                                    },
                                ]}
                                onItemClick={(_, item) => {
                                    const moves =
                                        item.seriesId === 'white'
                                            ? data.whiteTimePerMove
                                            : data.blackTimePerMove;
                                    onClickMove(moves[item.dataIndex]?.move ?? null);
                                }}
                                onAxisClick={(_, event) => {
                                    if (event) {
                                        onClickMove(
                                            data.whiteTimePerMove[event.dataIndex]?.move ?? null,
                                        );
                                    }
                                }}
                            >
                                <ChartsReferenceLine
                                    y={0}
                                    lineStyle={{
                                        stroke: light ? grey[400] : grey[700],
                                        strokeWidth: 1,
                                    }}
                                />
                                {data.currentMoveNumber !== undefined && (
                                    <ChartsReferenceLine
                                        x={data.currentMoveNumber}
                                        lineStyle={{
                                            stroke: colors.currentMove,
                                            strokeDasharray: '3 6',
                                        }}
                                    />
                                )}
                            </BarChart>
                        </Box>
                    </Stack>
                </Card>

                <Card variant='outlined' sx={{ p: 1.5, borderRadius: 2 }}>
                    <Stack spacing={0.5}>
                        <Typography variant='subtitle2' sx={{ fontWeight: 600 }}>
                            {t('totalTimeUsedLabel')}
                        </Typography>
                        <Box sx={{ width: 1 }}>
                            <BarChart
                                layout='horizontal'
                                height={110}
                                hideLegend
                                borderRadius={4}
                                margin={{ top: 5, bottom: 5 }}
                                grid={{ horizontal: true, vertical: true }}
                                yAxis={[
                                    {
                                        scaleType: 'band',
                                        data: [seriesLabels.white, seriesLabels.black],
                                        tickLabelStyle: { fontSize: 10 },
                                    },
                                ]}
                                xAxis={[
                                    {
                                        min: 0,
                                        valueFormatter: formatTime,
                                        tickLabelStyle: { fontSize: 10 },
                                    },
                                ]}
                                series={[
                                    {
                                        label: seriesLabels.totalTime,
                                        data: [data.whiteSecTotal, data.blackSecTotal],
                                        colorGetter: ({ dataIndex }) =>
                                            dataIndex === 0 ? colors.white : colors.black,
                                        valueFormatter: (value) => formatTime(value ?? 0),
                                    },
                                ]}
                            />
                        </Box>
                    </Stack>
                </Card>

                {showEditor && <ClockEditor setShowTimeControlEditor={setShowTimeControlEditor} />}

                {showTimeControlEditor && (
                    <TimeControlEditor
                        open={showTimeControlEditor}
                        initialItems={chess.header().tags.TimeControl?.items}
                        onCancel={() => setShowTimeControlEditor(false)}
                        onSuccess={onUpdateTimeControl}
                    />
                )}
            </Stack>
        </CardContent>
    );
};

/**
 * Renders the shaded Too Fast (blue), Ideal Pace Zone (green band), and Time Trouble (red)
 * regions inside the Remaining Clock LineChart.
 */
function PaceZoneOverlay({
    idealClock,
    initialSeconds,
    startMove,
    light,
    idealLabel,
}: {
    idealClock: Datum[];
    initialSeconds: number;
    startMove: number;
    light: boolean;
    idealLabel: string;
}) {
    const clipId = useId();
    const drawingArea = useDrawingArea();
    const xScale = useXScale<'linear'>();
    const { yAxis } = useYAxes();
    const clockAxis = yAxis.clock;

    if (!clockAxis || idealClock.length < 2) {
        return null;
    }

    const xOf = getValueToPositionMapper(xScale);
    const yOf = getValueToPositionMapper(clockAxis.scale);
    const { left, top, width, height } = drawingArea;
    const bottom = top + height;

    const points: { moveNumber: number; x: number; yUpper: number; yLower: number }[] = [];
    for (const datum of idealClock) {
        const { upper, lower } = getPaceZoneBounds(datum.seconds, initialSeconds);
        const x = xOf(datum.moveNumber);
        const yUpper = yOf(upper);
        const yLower = yOf(lower);
        if (Number.isFinite(x) && Number.isFinite(yUpper) && Number.isFinite(yLower)) {
            points.push({ moveNumber: datum.moveNumber, x, yUpper, yLower });
        }
    }

    if (points.length < 2) {
        return null;
    }

    const ratedPoints = points.filter((p) => p.moveNumber >= startMove);
    const hasRatedZones = ratedPoints.length >= 2;

    const upperLine = points
        .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.yUpper.toFixed(1)}`)
        .join(' ');
    const lowerLine = points
        .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.yLower.toFixed(1)}`)
        .join(' ');
    const lowerReverse = [...points]
        .reverse()
        .map((p) => `L${p.x.toFixed(1)},${p.yLower.toFixed(1)}`)
        .join(' ');

    const ratedUpperLine = ratedPoints
        .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.yUpper.toFixed(1)}`)
        .join(' ');
    const ratedLowerLine = ratedPoints
        .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.yLower.toFixed(1)}`)
        .join(' ');

    const ratedFirstX = hasRatedZones ? ratedPoints[0].x.toFixed(1) : '0';
    const ratedLastX = hasRatedZones ? ratedPoints[ratedPoints.length - 1].x.toFixed(1) : '0';
    const topY = top.toFixed(1);
    const bottomY = bottom.toFixed(1);

    const tooFastPath = `${ratedUpperLine} L${ratedLastX},${topY} L${ratedFirstX},${topY} Z`;
    const idealBandPath = `${upperLine} ${lowerReverse} Z`;
    const tooSlowPath = `${ratedLowerLine} L${ratedLastX},${bottomY} L${ratedFirstX},${bottomY} Z`;

    const midPoint = hasRatedZones ? ratedPoints[Math.floor(ratedPoints.length * 0.52)] : undefined;
    const labelPoints = hasRatedZones ? ratedPoints : points;
    const bandLabelPoint = labelPoints[Math.floor(labelPoints.length * 0.48)];

    const palette = light
        ? {
              fastFill: 'rgba(14, 165, 233, 0.09)',
              idealFill: 'rgba(34, 197, 94, 0.18)',
              idealStroke: 'rgba(22, 163, 74, 0.45)',
              slowFill: 'rgba(239, 68, 68, 0.11)',
              fastText: '#0369a1',
              idealText: '#15803d',
              slowText: '#b91c1c',
          }
        : {
              fastFill: 'rgba(56, 189, 248, 0.13)',
              idealFill: 'rgba(34, 197, 94, 0.24)',
              idealStroke: 'rgba(74, 222, 128, 0.5)',
              slowFill: 'rgba(239, 68, 68, 0.2)',
              fastText: '#7dd3fc',
              idealText: '#86efac',
              slowText: '#f87171',
          };

    return (
        <g style={{ pointerEvents: 'none' }}>
            <defs>
                <clipPath id={clipId}>
                    <rect x={left} y={top} width={width} height={height} />
                </clipPath>
            </defs>
            <g clipPath={`url(#${clipId})`}>
                {hasRatedZones && midPoint && (
                    <>
                        <path d={tooFastPath} fill={palette.fastFill} />
                        <path d={tooSlowPath} fill={palette.slowFill} />
                    </>
                )}
                <path d={idealBandPath} fill={palette.idealFill} />
                <path d={upperLine} fill='none' stroke={palette.idealStroke} strokeWidth={1} />
                <path d={lowerLine} fill='none' stroke={palette.idealStroke} strokeWidth={1} />

                {hasRatedZones && midPoint && midPoint.yUpper - top > 28 && (
                    <text
                        x={midPoint.x}
                        y={Math.max(top + 16, (top + midPoint.yUpper) / 2)}
                        textAnchor='middle'
                        fill={palette.fastText}
                        fontSize={11}
                        fontWeight={500}
                    >
                        Too Fast / Unused Clock
                    </text>
                )}

                {bandLabelPoint.yLower - bandLabelPoint.yUpper > 18 && (
                    <text
                        x={bandLabelPoint.x}
                        y={(bandLabelPoint.yUpper + bandLabelPoint.yLower) / 2 + 4}
                        textAnchor='middle'
                        fill={palette.idealText}
                        fontSize={10}
                        fontWeight={600}
                    >
                        {idealLabel}
                    </text>
                )}

                {hasRatedZones && midPoint && bottom - midPoint.yLower > 28 && (
                    <text
                        x={midPoint.x}
                        y={Math.min(bottom - 10, (midPoint.yLower + bottom) / 2 + 4)}
                        textAnchor='middle'
                        fill={palette.slowText}
                        fontSize={11}
                        fontWeight={500}
                    >
                        Time Trouble
                    </text>
                )}
            </g>
        </g>
    );
}

function getPaceStatusLabel(rating: number, area: number): string {
    if (rating >= IDEAL_PACE_RATING_THRESHOLD) {
        return 'Ideal';
    }
    if (area > 0) {
        return 'Too Fast';
    }
    if (area < 0) {
        return 'Too Slow';
    }
    return 'On Pace';
}

export function PlayerPaceSummaryCard({
    title,
    accentColor,
    borderColor,
    idealColor,
    rating,
    area,
    remainingSeconds,
    movedFasterTooltip,
    movedSlowerTooltip,
    idealPaceTooltip = 'Player stayed close to the ideal pace',
}: {
    title: string;
    accentColor: string;
    borderColor?: string;
    idealColor?: string;
    rating: number;
    area: number;
    remainingSeconds?: number;
    movedFasterTooltip: string;
    movedSlowerTooltip: string;
    idealPaceTooltip?: string;
}) {
    const isIdeal = rating >= IDEAL_PACE_RATING_THRESHOLD;
    const statusLabel = getPaceStatusLabel(rating, area);
    const remainingLabel =
        remainingSeconds !== undefined ? `${formatShortTime(remainingSeconds, true)} left` : null;

    return (
        <Card
            variant='outlined'
            sx={{
                flex: 1,
                p: 1.25,
                borderRadius: 2,
                borderColor: borderColor ?? 'divider',
            }}
        >
            <Stack spacing={0.5}>
                <Stack direction='row' spacing={0.5} sx={{ alignItems: 'center' }}>
                    <Person sx={{ fontSize: 16, color: accentColor }} />
                    <Typography variant='body2' noWrap sx={{ fontWeight: 600, color: accentColor }}>
                        {title}
                    </Typography>
                </Stack>
                <Stack
                    direction='row'
                    spacing={0.75}
                    sx={{ alignItems: 'center', flexWrap: 'wrap' }}
                >
                    <Typography variant='subtitle2' sx={{ fontWeight: 700, color: accentColor }}>
                        {rating >= 0 ? rating : '?'}
                    </Typography>
                    {isIdeal && (
                        <Tooltip title={idealPaceTooltip}>
                            <BullseyeIcon sx={{ fontSize: 16, color: idealColor ?? accentColor }} />
                        </Tooltip>
                    )}
                    {!isIdeal && area > 0 && (
                        <Tooltip title={movedFasterTooltip}>
                            <RabbitIcon sx={{ fontSize: 16, color: accentColor }} />
                        </Tooltip>
                    )}
                    {!isIdeal && area < 0 && (
                        <Tooltip title={movedSlowerTooltip}>
                            <TurtleIcon sx={{ fontSize: 16, color: accentColor }} />
                        </Tooltip>
                    )}
                    <Typography variant='caption' sx={{ color: 'text.secondary' }}>
                        {remainingLabel ? `${statusLabel} · ${remainingLabel}` : statusLabel}
                    </Typography>
                </Stack>
            </Stack>
        </Card>
    );
}

/** Seeks to the move of the series point closest to a click on the chart. */
function ClosestMoveClickHandler({
    series,
    onClick,
}: {
    series: RemainingSeries[];
    onClick: (move: Move | null) => void;
}) {
    const containerRef = useChartsLayerContainerRef();
    const drawingArea = useDrawingArea();
    const xScale = useXScale<'linear'>();
    const { yAxis } = useYAxes();

    useEffect(() => {
        const element = containerRef.current;
        if (!element) {
            return;
        }

        const onClickChart = (event: MouseEvent) => {
            const rect = element.getBoundingClientRect();
            const closest = getClosestMove(
                series,
                { x: event.clientX - rect.left, y: event.clientY - rect.top },
                drawingArea,
                (x) => xScale.invert(x),
                (yAxisId, value) => {
                    const axis = yAxis[yAxisId];
                    return axis ? getValueToPositionMapper(axis.scale)(value) : undefined;
                },
            );
            if (closest) {
                onClick(closest.move);
            }
        };

        element.addEventListener('click', onClickChart);
        return () => element.removeEventListener('click', onClickChart);
    }, [containerRef, drawingArea, xScale, yAxis, series, onClick]);

    return null;
}

export function TimeRatingCard({
    backgroundColor,
    title,
    titleColor,
    rating,
    ratingColor,
    area,
    movedFasterTooltip,
    movedSlowerTooltip,
    idealPaceTooltip = 'Player stayed close to the ideal pace',
    minWidth = 120,
}: {
    backgroundColor: string;
    title: string;
    titleColor: string;
    rating: number;
    ratingColor: string;
    area: number;
    movedFasterTooltip: string;
    movedSlowerTooltip: string;
    idealPaceTooltip?: string;
    /** Narrow places can let the card shrink below its usual width. */
    minWidth?: number;
}) {
    const isIdeal = rating >= IDEAL_PACE_RATING_THRESHOLD;

    return (
        <Card sx={{ p: 1, minWidth, backgroundColor }} elevation={10}>
            <Box
                sx={{
                    display: 'grid',
                    gridTemplateAreas: '". title ." " . rating icon"',
                    gridTemplateColumns: '1fr auto 1fr',
                    alignItems: 'center',
                }}
            >
                <Typography
                    component='div'
                    variant='caption'
                    sx={{
                        textAlign: 'center',
                        gridArea: 'title',
                        color: titleColor,
                    }}
                >
                    {title}
                </Typography>

                <Typography
                    variant='body1'
                    sx={{
                        fontWeight: 'bold',
                        gridArea: 'rating',
                        color: ratingColor,
                        align: 'center',
                    }}
                >
                    {rating >= 0 ? rating : '?'}
                </Typography>

                {isIdeal && (
                    <Tooltip title={idealPaceTooltip}>
                        <BullseyeIcon sx={{ gridArea: 'icon', color: ratingColor }} />
                    </Tooltip>
                )}
                {!isIdeal && area > 0 && (
                    <Tooltip title={movedFasterTooltip}>
                        <RabbitIcon sx={{ gridArea: 'icon', color: ratingColor }} />
                    </Tooltip>
                )}
                {!isIdeal && area < 0 && (
                    <Tooltip title={movedSlowerTooltip}>
                        <TurtleIcon sx={{ gridArea: 'icon', color: ratingColor }} />
                    </Tooltip>
                )}
            </Box>
        </Card>
    );
}

export default ClockUsage;
