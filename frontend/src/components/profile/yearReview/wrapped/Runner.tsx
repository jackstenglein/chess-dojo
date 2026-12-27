'use client';

import { Box } from '@mui/material';
import { useState } from 'react';
import { RUNNER_ART, RUNNER_BOX, RUNNER_FILL, RUNNER_LINE } from './art';
import { DOJO } from './tokens';

function RunnerDrawing({ kind }: { kind: 'rabbit' | 'turtle' }) {
    const art = RUNNER_ART[kind];
    return (
        <svg
            viewBox={`0 0 ${RUNNER_BOX.width} ${RUNNER_BOX.height}`}
            style={{ display: 'block', width: '100%', overflow: 'visible' }}
        >
            <g
                stroke={DOJO.ink}
                strokeWidth={RUNNER_LINE}
                strokeLinejoin='round'
                strokeLinecap='round'
            >
                {art.cells.map((cell, index) => (
                    <path key={index} d={cell.d} fill={RUNNER_FILL[cell.tone]} />
                ))}
                {[...art.lines, ...art.strokes].map((line, index) => (
                    <path key={`l${index}`} d={line} fill='none' />
                ))}
            </g>
            {art.marks.map((mark, index) => (
                <path key={`m${index}`} d={mark.d} fill={RUNNER_FILL[mark.tone]} />
            ))}
        </svg>
    );
}

/**
 * The rabbit or the turtle comes in once and stops on the disc. The first press plays it again,
 * the next one moves the story on, so a viewer who taps through is never held here.
 */
export function Runner({
    pace,
    reduced,
    again,
    onPress,
    onNext,
}: {
    pace: 'fast' | 'slow';
    reduced: boolean;
    /** The accessible name of the replay press. */
    again: string;
    /** The viewer played it again. The slide waits for them. */
    onPress: () => void;
    onNext: () => void;
}) {
    const [run, setRun] = useState(0);
    const fast = pace === 'fast';
    return (
        <Box
            component='button'
            type='button'
            aria-label={again}
            data-testid='wrapped-runner'
            onClick={(event) => {
                event.stopPropagation();
                if (reduced || run > 0) {
                    onNext();
                    return;
                }
                onPress();
                setRun(1);
            }}
            sx={{
                display: 'block',
                width: '100%',
                p: 0,
                border: 0,
                bgcolor: 'transparent',
                cursor: 'pointer',
                pointerEvents: 'auto',
                touchAction: 'manipulation',
                WebkitTapHighlightColor: 'transparent',
                '&:focus-visible': { outline: `2px solid ${DOJO.white}`, outlineOffset: '3px' },
            }}
        >
            <Box
                key={run}
                sx={{
                    animation: reduced
                        ? 'none'
                        : fast
                          ? 'wrapped-hop-across 1500ms linear both'
                          : 'wrapped-walk-across 2600ms cubic-bezier(0.3, 0, 0.3, 1) both',
                }}
            >
                <Box
                    sx={{
                        transformOrigin: '50% 80%',
                        transform: fast ? 'rotate(-7deg)' : 'none',
                        animation: reduced
                            ? 'none'
                            : fast
                              ? 'wrapped-hop 1500ms linear both'
                              : 'wrapped-plod 325ms ease-in-out 8 alternate both',
                    }}
                >
                    <RunnerDrawing kind={fast ? 'rabbit' : 'turtle'} />
                </Box>
            </Box>
        </Box>
    );
}

export const runnerKeyframes = {
    '@keyframes wrapped-hop-across': {
        '0%': { transform: 'translateX(-130%)' },
        '50%': { transform: 'translateX(-60%)' },
        '100%': { transform: 'translateX(0)' },
    },
    // Up quickly, down faster, and a small squash where it lands.
    '@keyframes wrapped-hop': {
        '0%': {
            transform: 'translateY(30%) rotate(-14deg) scale(1.05, 0.92)',
            animationTimingFunction: 'cubic-bezier(0.2, 0.7, 0.4, 1)',
        },
        '25%': {
            transform: 'translateY(-24%) rotate(-2deg) scale(1)',
            animationTimingFunction: 'cubic-bezier(0.6, 0, 0.8, 0.3)',
        },
        '50%': {
            transform: 'translateY(30%) rotate(8deg) scale(1.06, 0.9)',
            animationTimingFunction: 'cubic-bezier(0.2, 0.7, 0.4, 1)',
        },
        '80%': {
            transform: 'translateY(-26%) rotate(-12deg) scale(1)',
            animationTimingFunction: 'cubic-bezier(0.3, 0, 0.2, 1)',
        },
        '100%': { transform: 'translateY(0) rotate(-7deg) scale(1)' },
    },
    '@keyframes wrapped-walk-across': {
        from: { transform: 'translateX(-130%)' },
        to: { transform: 'translateX(0)' },
    },
    '@keyframes wrapped-plod': {
        from: { transform: 'translateY(0) rotate(0deg)' },
        to: { transform: 'translateY(-3%) rotate(-1.6deg)' },
    },
} as const;
