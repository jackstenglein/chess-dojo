import useGame from '@/context/useGame';
import { useWindowSizeEffect } from '@/style/useWindowSizeEffect';
import { Color } from '@lichess-org/chessground/types';
import { Stack } from '@mui/material';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import 'react-resizable/css/styles.css';
import { onInitializeFunc } from '../Board';
import KeyboardHandler from './KeyboardHandler';
import ResizableBoardArea from './ResizableBoardArea';
import NagControls, { NAG_CONTROLS_HEIGHT } from './boardTools/underboard/NagControls';
import Underboard, { UnderboardApi } from './boardTools/underboard/Underboard';
import { DefaultUnderboardTab, UnderboardTab } from './boardTools/underboard/underboardTabs';
import { restoreManualSizes, useManualSizesRef } from './manualSizes';
import { PgnTextBanners, ResizablePgnText } from './pgnText/PgnText';
import {
    AreaSizes,
    applyChosenSizes,
    getBarsHiddenSizes,
    getBoardAreaHeight,
    getChosenSizes,
    getNewSizes,
    getSizes,
    loadChosenSizes,
    resizeBoard,
    resizeSidePanel,
    saveChosenSizes,
} from './resize';

export const CONTAINER_ID = 'resize-container';

function getParentWidth() {
    return document.getElementById(CONTAINER_ID)?.getBoundingClientRect().width || 0;
}

function getPanelStorageKey(prefix: string | undefined, side: 'left' | 'right') {
    return prefix ? `${prefix}.${side}.tab` : undefined;
}

function getExplorerStorageKey(prefix: string | undefined, side: 'left' | 'right') {
    return prefix ? `${prefix}.${side}.explorerTab` : undefined;
}

function getSizesStorageKey(prefix: string | undefined) {
    return prefix ? `${prefix}.panelSizes` : undefined;
}

/** One element for every render, so that the panel holding it isn't rendered again. */
const pgnTextBanners = <PgnTextBanners />;

interface ResizableContainerProps {
    allowPanelHiding?: boolean;
    underboardTabs: UnderboardTab[];
    initialUnderboardTab?: string;
    rightTabs?: UnderboardTab[];
    initialRightTab?: string;
    tabStorageKeyPrefix?: string;
    sidePanelTabs?: DefaultUnderboardTab[];
    /** Start with the board as big as the window allows. */
    largeBoard?: boolean;
    pgn?: string;
    fen?: string;
    showPlayerHeaders?: boolean;
    /** Whether the control buttons under the board are hidden. */
    hideBoardButtons?: boolean;
    startOrientation?: Color;
    onInitialize: onInitializeFunc;
    /** Size the right panel for reading commentary at this text size. */
    commentaryTextSize?: number;
}

const ResizableContainer: React.FC<ResizableContainerProps> = ({
    allowPanelHiding = false,
    underboardTabs,
    initialUnderboardTab,
    rightTabs,
    initialRightTab,
    tabStorageKeyPrefix,
    sidePanelTabs,
    showPlayerHeaders,
    hideBoardButtons,
    pgn,
    fen,
    startOrientation,
    onInitialize,
    largeBoard,
    commentaryTextSize,
}) => {
    const { isOwner } = useGame();
    const showNagControls =
        isOwner &&
        [...underboardTabs, ...(rightTabs ?? [])].some(
            (tab) => tab === DefaultUnderboardTab.Tags || tab === DefaultUnderboardTab.Editor,
        );

    const underboardRef = useRef<UnderboardApi>(null);
    const hasLeftPanel = underboardTabs.length > 0;
    const hasRightPanel = rightTabs === undefined || rightTabs.length > 0;
    const [leftVisible, setLeftVisible] = useState(true);
    const [rightVisible, setRightVisible] = useState(true);
    const showLeft = useCallback(() => setLeftVisible(true), []);
    const showRight = useCallback(() => setRightVisible(true), []);
    const showUnderboard = hasLeftPanel && (!allowPanelHiding || leftVisible);
    const showPgn = hasRightPanel && (!allowPanelHiding || rightVisible);
    const extraControlsHeight = showNagControls && !hasRightPanel ? NAG_CONTROLS_HEIGHT : 0;
    const showPanelControls = allowPanelHiding && (hasLeftPanel || hasRightPanel);

    const [boardAreaHeight, setBoardAreaHeight] = useState<number>();
    /**
     * Drags of the right panel are measured from here, not from the panel itself: narrowing the
     * panel lets the board grow and push it along, which would count as more mouse movement.
     */
    const [boardArea, setBoardArea] = useState<HTMLElement>();
    const [sizes, setSizes] = useState<AreaSizes | null>(null);
    const [barsHiddenState, setBarsHidden] = useState(false);
    const barsHidden = allowPanelHiding && barsHiddenState;
    /** A board size the user chose while the bars are hidden; null means as big as fits. */
    const [hiddenBoardSize, setHiddenBoardSize] = useState<number | null>(null);

    const sizesStorageKey = getSizesStorageKey(tabStorageKeyPrefix);
    const calcSizes = useCallback(
        (saved?: AreaSizes) => {
            const parentWidth = getParentWidth();

            // Hiding a panel should preserve its saved dimensions.
            const options = {
                hideBoardButtons,
                extraControlsHeight,
                showPgn: hasRightPanel,
                showPanelControls,
                largeBoard,
                commentaryTextSize,
            };
            // getNewSizes includes side panel space in the board's drag limit.
            const measured = getNewSizes(
                getSizes(parentWidth, hasLeftPanel, !showPlayerHeaders, options),
                !showPlayerHeaders,
                options,
            );
            const chosen = sizesStorageKey ? loadChosenSizes(sizesStorageKey) : null;
            if (chosen) return applyChosenSizes(measured, chosen, !showPlayerHeaders, options);
            return restoreManualSizes(measured, saved, !showPlayerHeaders, options);
        },
        [
            sizesStorageKey,
            hasLeftPanel,
            showPlayerHeaders,
            hasRightPanel,
            showPanelControls,
            largeBoard,
            commentaryTextSize,
            hideBoardButtons,
            extraControlsHeight,
        ],
    );

    const manualSizesRef = useManualSizesRef();
    const dragged = useRef(false);

    const measure = useCallback(() => {
        setSizes(calcSizes(manualSizesRef?.current));
    }, [calcSizes, manualSizesRef]);

    const onWindowResize = useCallback(() => {
        dragged.current = false;
        if (manualSizesRef) manualSizesRef.current = undefined;
        measure();
    }, [measure, manualSizesRef]);

    useLayoutEffect(measure, [measure]);

    useEffect(() => {
        if (sizes && dragged.current && manualSizesRef) manualSizesRef.current = sizes;
    }, [sizes, manualSizesRef]);

    useWindowSizeEffect(onWindowResize);

    useEffect(() => {
        if (!sizes || !dragged.current || !sizesStorageKey) return;
        const chosen = getChosenSizes(sizes);
        if (chosen) saveChosenSizes(sizesStorageKey, chosen);
    }, [sizes, sizesStorageKey]);

    const onResize = useCallback(
        (area: 'board' | 'underboard' | 'pgn') => (width: number) => {
            if (barsHidden && area === 'board') {
                setHiddenBoardSize(width);
                return;
            }
            dragged.current = true;
            setSizes((sizes) => {
                if (!sizes) {
                    sizes = calcSizes();
                }
                if (area !== 'board') {
                    return resizeSidePanel(sizes, area, width, !showPlayerHeaders, {
                        showPgn: hasRightPanel,
                        showPanelControls,
                        hideBoardButtons,
                        extraControlsHeight,
                    });
                }
                return resizeBoard(
                    sizes,
                    width,
                    { underboard: showUnderboard, pgn: showPgn },
                    !showPlayerHeaders,
                    {
                        showPgn: hasRightPanel,
                        showPanelControls,
                        hideBoardButtons,
                        extraControlsHeight,
                    },
                );
            });
        },
        [
            setSizes,
            calcSizes,
            showPlayerHeaders,
            hasRightPanel,
            showPanelControls,
            hideBoardButtons,
            extraControlsHeight,
            barsHidden,
            showUnderboard,
            showPgn,
        ],
    );

    const toggleBars = useCallback(() => {
        setBarsHidden((hidden) => !hidden);
        setHiddenBoardSize(null);
    }, []);

    const panelControls = useMemo(
        () =>
            showPanelControls
                ? {
                      left: hasLeftPanel
                          ? {
                                visible: showUnderboard,
                                onToggle: () => setLeftVisible((value) => !value),
                            }
                          : undefined,
                      right: hasRightPanel
                          ? {
                                visible: showPgn,
                                onToggle: () => setRightVisible((value) => !value),
                            }
                          : undefined,
                  }
                : undefined,
        [showPanelControls, hasLeftPanel, hasRightPanel, showUnderboard, showPgn],
    );

    if (!sizes) {
        return null;
    }

    const displayedSizes = barsHidden
        ? getBarsHiddenSizes(
              sizes,
              { underboard: showUnderboard, pgn: showPgn },
              { showPanelControls, extraControlsHeight },
              hiddenBoardSize,
          )
        : sizes;

    // Beside the board and the left panel, the right panel is as tall as the window allows.
    const fullHeight = showPanelControls && sizes.breakpoint === 'md';
    let paneHeight = fullHeight ? sizes.pgn.height : boardAreaHeight;
    if (sizes.fitsWindow) {
        const { breakpoint, board, pgn } = sizes;
        const plannedHeight = getBoardAreaHeight(board.height, !showPlayerHeaders);
        // The toolbar wraps under a small board and takes height from the stacked panel.
        const wrapped =
            breakpoint === 'xs' ? Math.max(0, (boardAreaHeight ?? 0) - plannedHeight) : 0;
        paneHeight = Math.max(pgn.minHeight, pgn.height - wrapped);
    }
    const showRightSymbols = showNagControls && hasRightPanel && showPgn;
    const notationSize = {
        ...displayedSizes.pgn,
        height: Math.max(
            100,
            Math.min(
                displayedSizes.pgn.height,
                fullHeight
                    ? Infinity
                    : barsHidden
                      ? displayedSizes.board.height
                      : (paneHeight ??
                        getBoardAreaHeight(
                            displayedSizes.board.height,
                            !showPlayerHeaders,
                            hideBoardButtons,
                        )),
            ) - (showRightSymbols ? NAG_CONTROLS_HEIGHT : 0),
        ),
    };

    return (
        <Stack
            direction='row'
            spacing={{ xs: 0, sm: 0 }}
            sx={{
                width: 1,
                maxWidth: 1,
                justifyContent: 'center',
                alignItems: 'flex-start',
                px: { xs: 0, sm: 0 },
                flexWrap: 'wrap',
                rowGap: 0.5,
                columnGap: { xs: 0.5, md: 1, lg: 1 },
            }}
        >
            <KeyboardHandler underboardRef={underboardRef} />

            {hasLeftPanel && (
                <Underboard
                    hidden={!showUnderboard}
                    onReveal={showLeft}
                    ref={underboardRef}
                    tabs={underboardTabs}
                    initialTab={initialUnderboardTab}
                    resizeData={displayedSizes.underboard}
                    onResize={onResize('underboard')}
                    storageKey={getPanelStorageKey(tabStorageKeyPrefix, 'left')}
                    explorerStorageKey={getExplorerStorageKey(tabStorageKeyPrefix, 'left')}
                    sidePanelTabs={sidePanelTabs}
                />
            )}

            <ResizableBoardArea
                {...{
                    showNagControls: showNagControls && !hasRightPanel,
                    onHeightChange: setBoardAreaHeight,
                    onAreaElement: setBoardArea,
                    resizeData: displayedSizes.board,
                    onResize: onResize('board'),
                    hideResize: sizes.breakpoint === 'xs',
                    barsHidden,
                    onToggleBars: allowPanelHiding ? toggleBars : undefined,
                    showPlayerHeaders,
                    hideBoardButtons,
                    pgn,
                    fen,
                    startOrientation,
                    onInitialize,
                    underboardRef,
                    panelControls,
                }}
            />

            <Stack
                data-notation-pane
                sx={{
                    display: showPgn ? 'flex' : 'contents',
                    minHeight: 0,
                    boxSizing: 'border-box',
                    '& > [data-testid="board-nag-controls"]': { mt: 'auto', flexShrink: 0 },
                }}
                style={
                    showPgn
                        ? {
                              width: displayedSizes.pgn.width,
                              height: paneHeight,
                          }
                        : undefined
                }
            >
                {rightTabs ? (
                    <Underboard
                        hidden={!showPgn}
                        onReveal={showRight}
                        tabs={rightTabs}
                        initialTab={initialRightTab}
                        resizeData={notationSize}
                        onResize={onResize('pgn')}
                        dragOrigin={boardArea}
                        resizeFromLeft={showPanelControls}
                        storageKey={getPanelStorageKey(tabStorageKeyPrefix, 'right')}
                        explorerStorageKey={getExplorerStorageKey(tabStorageKeyPrefix, 'right')}
                        buttonTestIdPrefix='right-'
                        header={pgnTextBanners}
                        sidePanelTabs={sidePanelTabs}
                    />
                ) : (
                    <ResizablePgnText
                        hidden={!showPgn}
                        resizeData={notationSize}
                        onResize={onResize('pgn')}
                        dragOrigin={boardArea}
                        resizeFromLeft={showPanelControls}
                    />
                )}
                {showRightSymbols && <NagControls underboardRef={underboardRef} />}
            </Stack>
        </Stack>
    );
};

export default ResizableContainer;
