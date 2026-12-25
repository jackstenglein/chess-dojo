'use client';

import { Help } from '@mui/icons-material';
import { Box, Container, Tooltip } from '@mui/material';
import { Fragment, ReactNode } from 'react';
import { BarRow } from './barRows';
import { DOJO } from './wrapped/tokens';
import { bodySx, condensedSx, displaySx } from './wrapped/type';

/** The ground of the postmortem page. The `dark` class keeps the charts light on it. */
export const postmortemPageSx = {
    bgcolor: DOJO.ink,
    color: DOJO.white,
    overflow: 'clip',
    '& :focus-visible': { outline: `2px solid ${DOJO.orange}`, outlineOffset: '3px' },
    '& ::selection': { bgcolor: DOJO.orange, color: DOJO.onOrange },
} as const;

export function PostmortemSection({
    title,
    lead,
    children,
}: {
    title?: ReactNode;
    lead?: ReactNode;
    children?: ReactNode;
}) {
    return (
        <Container
            component='section'
            maxWidth='lg'
            sx={{ py: { xs: '36px', md: '60px' }, scrollMarginTop: 'var(--navbar-height, 80px)' }}
        >
            {title ? <SectionTitle>{title}</SectionTitle> : null}
            {lead ? (
                <Box
                    component='p'
                    sx={{ ...bodySx, mt: 2, maxWidth: 704, fontSize: { xs: 18, md: 21 } }}
                >
                    {lead}
                </Box>
            ) : null}
            {children ? <Box sx={{ mt: title ? { xs: 4, md: 6 } : 0 }}>{children}</Box> : null}
        </Container>
    );
}

export function SectionTitle({ children }: { children: ReactNode }) {
    return (
        <Box
            component='h2'
            sx={{
                ...condensedSx,
                fontWeight: 500,
                fontSize: { xs: 34, md: 44 },
                lineHeight: 1.12,
                maxWidth: '22em',
                textWrap: 'balance',
            }}
        >
            {children}
        </Box>
    );
}

export interface PostmortemStat {
    label: string;
    value: ReactNode;
    help?: string;
}

/** Big numbers with a plain label under each. Only `accent` is orange when it is set. */
export function StatList({ stats, accent }: { stats: PostmortemStat[]; accent?: string }) {
    return (
        <Box
            component='dl'
            sx={{
                m: 0,
                display: 'flex',
                flexWrap: 'wrap',
                columnGap: { xs: 4, md: 7 },
                rowGap: 3,
            }}
        >
            {stats.map((stat) => (
                <Box
                    key={stat.label}
                    sx={{ display: 'flex', flexDirection: 'column-reverse', minWidth: 0 }}
                >
                    <Box
                        component='dt'
                        sx={{
                            ...bodySx,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 0.75,
                            fontSize: 15,
                            lineHeight: 1.4,
                            color: DOJO.white,
                        }}
                    >
                        {stat.label}
                        {stat.help ? (
                            <Tooltip title={stat.help}>
                                <Help
                                    aria-label={stat.help}
                                    tabIndex={0}
                                    sx={{ fontSize: 16, color: DOJO.muted }}
                                />
                            </Tooltip>
                        ) : null}
                    </Box>
                    <Box
                        component='dd'
                        sx={{
                            ...displaySx,
                            fontSize: { xs: 40, md: 56 },
                            lineHeight: 1.15,
                            fontVariantNumeric: 'tabular-nums',
                            color:
                                accent === undefined || accent === stat.label
                                    ? DOJO.orange
                                    : DOJO.white,
                        }}
                    >
                        {stat.value}
                    </Box>
                </Box>
            ))}
        </Box>
    );
}

/** A chart under its own title, with a hairline above it. */
export function ChartBlock({ title, children }: { title: string; children: ReactNode }) {
    return (
        <Box sx={{ minWidth: 0, pt: 2.5, borderTop: `1px solid ${DOJO.hairline}` }}>
            <Box component='h3' sx={{ ...condensedSx, mb: 1, fontSize: 22 }}>
                {title}
            </Box>
            {children}
        </Box>
    );
}

export function TwoColumns({ children }: { children: ReactNode }) {
    return (
        <Box
            sx={{
                display: 'grid',
                gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' },
                columnGap: 8,
                rowGap: 4,
                alignItems: 'start',
            }}
        >
            {children}
        </Box>
    );
}

/**
 * Bars with the figure written beside each one. `under` sets the bar below its label, for labels
 * too long to stand beside it.
 */
export function BarList({
    rows,
    under = false,
    legend,
}: {
    rows: BarRow[];
    under?: boolean;
    legend?: { label: string; color: string }[];
}) {
    const size = (row: BarRow) => row.parts.reduce((sum, part) => sum + part.value, 0);
    const most = Math.max(1, ...rows.map(size));
    return (
        <>
            {legend ? (
                <Box sx={{ ...bodySx, display: 'flex', gap: 2.5, mb: 1.5, fontSize: 15 }}>
                    {legend.map((item) => (
                        <Box
                            key={item.label}
                            component='span'
                            sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}
                        >
                            <Box sx={{ width: 12, height: 12, bgcolor: item.color }} />
                            {item.label}
                        </Box>
                    ))}
                </Box>
            ) : null}
            <Box
                component='dl'
                sx={{
                    ...bodySx,
                    display: 'grid',
                    gridTemplateColumns: under
                        ? 'minmax(0, 1fr) max-content'
                        : 'max-content minmax(0, 1fr) max-content',
                    columnGap: 2,
                    rowGap: under ? 0.75 : 1.25,
                    alignItems: 'center',
                    fontSize: { xs: 15, md: 16 },
                    lineHeight: 1.3,
                    fontVariantNumeric: 'tabular-nums',
                }}
            >
                {rows.map((row) => {
                    const bar = (
                        <Box
                            aria-hidden
                            sx={{
                                display: 'flex',
                                height: under ? 8 : 16,
                                ...(under ? { gridColumn: '1 / -1', mb: 1.25 } : {}),
                            }}
                        >
                            {row.parts.map((part, index) => (
                                <Box
                                    key={index}
                                    sx={{
                                        width: `${((part.value / most) * 100).toFixed(2)}%`,
                                        bgcolor: part.color,
                                    }}
                                />
                            ))}
                        </Box>
                    );
                    const empty = size(row) === 0;
                    return (
                        <Fragment key={row.label}>
                            <Box component='dt' sx={{ color: empty ? DOJO.muted : DOJO.white }}>
                                {row.label}
                            </Box>
                            {under ? null : bar}
                            <Box
                                component='dd'
                                sx={{
                                    m: 0,
                                    textAlign: 'right',
                                    color: empty ? DOJO.muted : DOJO.white,
                                }}
                            >
                                {row.text}
                            </Box>
                            {under ? bar : null}
                        </Fragment>
                    );
                })}
            </Box>
        </>
    );
}
