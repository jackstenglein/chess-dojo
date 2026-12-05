import { formatTime } from '@/database/requirement';
import { Check } from '@mui/icons-material';
import { alpha, Box, keyframes, Typography, useTheme } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

/** A light sweep across the fill, played when time is logged. */
const sweep = keyframes`
    from { transform: translateX(-100%); }
    to { transform: translateX(250%); }
`;

/** The fill's glow pulsing once when the goal is met. */
const pulse = (color: string) => keyframes`
    0% { box-shadow: 0 0 0 0 ${alpha(color, 0.7)}; }
    100% { box-shadow: 0 0 0 10px ${alpha(color, 0)}; }
`;

/** A spark flying out of the bar's end. */
const spark = keyframes`
    0% { transform: translate(0, 0) scale(1); opacity: 1; }
    100% { transform: translate(var(--dx), var(--dy)) scale(0.2); opacity: 0; }
`;

/** The check popping in once the goal is met. */
const pop = keyframes`
    0% { transform: scale(0); }
    60% { transform: scale(1.35); }
    100% { transform: scale(1); }
`;

/** The directions of the sparks, in px, fanning out from the bar's end. */
const SPARKS = Array.from({ length: 10 }, (_, i) => {
    const angle = (Math.PI * 2 * i) / 10 + 0.3;
    const distance = 18 + (i % 3) * 6;
    return { dx: Math.cos(angle) * distance, dy: Math.sin(angle) * distance * 0.7 };
});

const noMotion = { '@media (prefers-reduced-motion: reduce)': { animation: 'none' } };

/**
 * Remembers the last percent and counts how often it went up and how often it
 * crossed the goal, so the bar can play its sweep and celebration once each time.
 */
function useProgressEvents(percent: number) {
    const [last, setLast] = useState(percent);
    const [rises, setRises] = useState(0);
    const [completions, setCompletions] = useState(0);
    if (percent !== last) {
        setLast(percent);
        if (percent > last) {
            setRises(rises + 1);
        }
        if (last < 100 && percent >= 100) {
            setCompletions(completions + 1);
        }
    }
    return { rises, completions };
}

/**
 * A progress bar towards a goal. It fills in the given color with a soft glow at its
 * edge, sweeps with light when time is logged, and once the goal is met turns the
 * done color, pulses and throws a few sparks.
 */
export function GoalBar({
    worked,
    goal,
    color,
    doneColor,
    height = 8,
    sparks = false,
    subtle = false,
    label,
}: {
    /** The time worked, in minutes. */
    worked: number;
    /** The goal, in minutes. With no goal, any time worked fills the bar. */
    goal: number;
    /** The fill color while the goal isn't met. */
    color: string;
    /** The fill color once the goal is met. */
    doneColor: string;
    /** The bar's height, in px. */
    height?: number;
    /** Whether to throw sparks when the goal is met. */
    sparks?: boolean;
    /**
     * A quieter bar for a breakdown under a main one: no glow, and a softer fill
     * until the goal is met.
     */
    subtle?: boolean;
    /** Text to write across the middle of the bar, such as the time worked. */
    label?: string;
}) {
    const percent = goal > 0 ? Math.min(100, (100 * worked) / goal) : worked > 0 ? 100 : 0;
    const done = percent >= 100;
    const fill = done ? doneColor : subtle ? alpha(color, 0.6) : color;
    const { rises, completions } = useProgressEvents(percent);
    const theme = useTheme();
    // The label contrasts with whatever is behind it: the text color on the empty
    // track, and black or white (whichever reads better) on the fill.
    const trackInk = theme.palette.text.primary;
    const fillInk = alpha(theme.palette.getContrastText(fill), 0.9);

    return (
        <Box
            role='progressbar'
            aria-valuenow={Math.round(percent)}
            aria-valuemin={0}
            aria-valuemax={100}
            sx={{
                position: 'relative',
                height,
                width: 1,
                borderRadius: height / 2,
                backgroundColor: 'action.hover',
            }}
        >
            <Box
                data-testid='goal-bar-fill'
                sx={{
                    position: 'absolute',
                    inset: 0,
                    right: 'auto',
                    width: `${percent}%`,
                    minWidth: percent > 0 ? height : 0,
                    overflow: 'hidden',
                    borderRadius: height / 2,
                    backgroundColor: fill,
                    boxShadow:
                        percent > 0 && !subtle ? `0 0 ${height}px ${alpha(fill, 0.45)}` : 'none',
                    transition:
                        'width 800ms cubic-bezier(0.22, 1, 0.36, 1), background-color 400ms, box-shadow 400ms',
                    animation:
                        completions > 0 ? `${pulse(doneColor)} 900ms ease-out 400ms` : 'none',
                    ...noMotion,
                }}
            >
                {rises > 0 && (
                    <Box
                        key={`sweep-${rises}`}
                        sx={{
                            position: 'absolute',
                            inset: 0,
                            width: '40%',
                            background: `linear-gradient(90deg, transparent, ${alpha('#fff', 0.7)}, transparent)`,
                            animation: `${sweep} 900ms ease-out 300ms both`,
                            ...noMotion,
                        }}
                    />
                )}
            </Box>

            {label && (
                // The label in the middle of the bar. Its color changes where the
                // fill passes it, so it reads on both.
                <>
                    {[
                        { color: trackInk, clip: 'none' },
                        {
                            color: fillInk, // Matches the fill, which is never narrower than the bar is tall.
                            clip:
                                percent > 0
                                    ? `inset(0 calc(100% - max(${percent}%, ${height}px)) 0 0)`
                                    : 'inset(0 100% 0 0)',
                        },
                    ].map(({ color: ink, clip }) => (
                        <Box
                            key={clip}
                            aria-hidden
                            data-testid='goal-bar-label'
                            sx={{
                                position: 'absolute',
                                inset: 0,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                pointerEvents: 'none',
                                color: ink,
                                clipPath: clip,
                                transition:
                                    'clip-path 800ms cubic-bezier(0.22, 1, 0.36, 1), color 400ms',
                            }}
                        >
                            <Typography
                                component='span'
                                sx={{
                                    fontSize: Math.round(height * 0.55),
                                    fontWeight: 700,
                                    lineHeight: 1,
                                    whiteSpace: 'nowrap',
                                    fontVariantNumeric: 'tabular-nums',
                                }}
                            >
                                {label}
                            </Typography>
                        </Box>
                    ))}
                </>
            )}

            {sparks && completions > 0 && (
                <Box
                    key={`sparks-${completions}`}
                    aria-hidden
                    sx={{
                        position: 'absolute',
                        right: 0,
                        top: '50%',
                        pointerEvents: 'none',
                        '@media (prefers-reduced-motion: reduce)': { display: 'none' },
                    }}
                >
                    {SPARKS.map(({ dx, dy }, i) => (
                        <Box
                            key={i}
                            sx={{
                                position: 'absolute',
                                width: 5,
                                height: 5,
                                mt: '-2.5px',
                                ml: '-2.5px',
                                borderRadius: '50%',
                                backgroundColor: i % 2 ? doneColor : '#fff',
                                opacity: 0,
                                '--dx': `${dx}px`,
                                '--dy': `${dy}px`,
                                animation: `${spark} 700ms ease-out ${450 + (i % 3) * 40}ms both`,
                            }}
                        />
                    ))}
                </Box>
            )}
        </Box>
    );
}

/**
 * The time worked against the goal. Once the goal is met a check pops in, the text
 * takes the done color.
 */
export function GoalTime({
    worked,
    goal,
    doneColor,
    variant = 'body1',
    fontWeight = 700,
    color = 'text.primary',
    checkOnly = false,
}: {
    worked: number;
    goal: number;
    doneColor: string;
    variant?: 'body1' | 'body2';
    fontWeight?: number;
    /** The text color while the goal isn't met. */
    color?: string;
    /** Whether to show only the check, for a bar that has the time written on it. */
    checkOnly?: boolean;
}) {
    const tTime = useTranslations('common');
    const done = goal > 0 ? worked >= goal : worked > 0;

    return (
        <Typography
            variant={variant}
            component='span'
            sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.5,
                fontWeight,
                whiteSpace: 'nowrap',
                fontVariantNumeric: 'tabular-nums',
                color: done ? doneColor : color,
                transition: 'color 400ms',
            }}
        >
            {done && (
                <Check
                    data-testid='goal-met'
                    sx={{
                        fontSize: variant === 'body1' ? '1.1rem' : '1rem',
                        animation: `${pop} 450ms cubic-bezier(0.34, 1.56, 0.64, 1) 350ms both`,
                        ...noMotion,
                    }}
                />
            )}
            {!checkOnly && `${formatTime(worked, tTime)} / ${formatTime(goal, tTime)}`}
        </Typography>
    );
}
