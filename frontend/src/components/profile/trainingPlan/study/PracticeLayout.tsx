import { restoreManualSizes, useManualSizesRef } from '@/board/pgn/manualSizes';
import { AreaSizes, CONTAINER_ID, getBoardAreaHeight, getSizes } from '@/board/pgn/resize';
import { useLightMode } from '@/style/useLightMode';
import { useWindowSizeEffect } from '@/style/useWindowSizeEffect';
import { Box, Card, Stack } from '@mui/material';
import { ReactNode, useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useReaderTextSize } from './ReaderTextSettings';

const ROW_GAP = 4;

function getPanelHeight({ breakpoint, pgn, fitsWindow }: AreaSizes, top: number): number {
    const height = fitsWindow ? pgn.height : Math.max(pgn.minHeight, pgn.height - top - ROW_GAP);
    // The stacked layout can use the space Read reserves for its board toolbar.
    return breakpoint === 'xs' ? height + getBoardAreaHeight(0, true) : height;
}

export function PracticeLayout({
    board,
    panel,
    boardKey,
    mode,
}: {
    board: ReactNode;
    panel: ReactNode;
    boardKey: string;
    mode: 'solve' | 'lesson';
}) {
    const light = useLightMode();
    const paneRef = useRef<HTMLDivElement>(null);
    const [sizes, setSizes] = useState<AreaSizes & { panelHeight: number }>();
    const manualSizesRef = useManualSizesRef();
    const { size: commentaryTextSize } = useReaderTextSize();
    const measure = useCallback(() => {
        const pane = paneRef.current?.getBoundingClientRect();
        if (!pane) return;
        const options = { showPgn: true, commentaryTextSize };
        const measured = getSizes(pane.width, false, true, options);
        const next = restoreManualSizes(measured, manualSizesRef?.current, true, options);
        setSizes({ ...next, panelHeight: getPanelHeight(next, pane.top + window.scrollY) });
    }, [manualSizesRef, commentaryTextSize]);
    const onWindowResize = useCallback(() => {
        if (manualSizesRef) manualSizesRef.current = undefined;
        measure();
    }, [manualSizesRef, measure]);
    useLayoutEffect(measure, [measure]);
    useWindowSizeEffect(onWindowResize);
    const sideBySide = sizes?.breakpoint !== 'xs';

    return (
        <Stack
            ref={paneRef}
            id={CONTAINER_ID}
            direction='row'
            data-testid={`study-${mode}-pane`}
            data-board-key={boardKey}
            sx={{
                width: 1,
                justifyContent: 'center',
                flexWrap: 'wrap',
                rowGap: `${ROW_GAP}px`,
                columnGap: { xs: 0.5, md: 1 },
            }}
        >
            {sizes && (
                <>
                    <Box sx={{ width: sizes.board.width, height: sizes.board.width }}>{board}</Box>
                    <Stack
                        sx={{
                            width: sizes.pgn.width,
                            height: sideBySide ? sizes.panelHeight : undefined,
                            // BoardButtons uses half the usual top margin below md.
                            pb: sideBySide ? { xs: 0.5, md: 0 } : 0,
                        }}
                    >
                        <Card
                            elevation={light ? undefined : 3}
                            variant={light ? 'outlined' : 'elevation'}
                            sx={{
                                mt: sideBySide ? { xs: 1, md: 0 } : 0,
                                height: sizes.panelHeight,
                                minHeight: 0,
                                // On a short screen the browsing notice would cover the prompt.
                                '&:has([data-testid="study-browse-notice"])': sideBySide
                                    ? undefined
                                    : { minHeight: '20.5rem' },
                                display: 'flex',
                                flexDirection: 'column',
                                boxShadow: 'none',
                            }}
                        >
                            {panel}
                        </Card>
                    </Stack>
                </>
            )}
        </Stack>
    );
}
