export const CONTAINER_ID = 'resize-container';

const breakpoints = {
    xs: 0,
    sm: 600,
    md: 900,
    lg: 1200,
    xl: 1536,
};

const minBoardSize = 275;
const navbarHeight = 80;
const playerHeaderHeight = 27.9833;
const controlsHeight = 40;
const controlsMargin = 8;
const margin = 64;
const defaultMaxPanelWidth = 470;

export interface BoardLayoutOptions {
    extraControlsHeight?: number;
    showPgn?: boolean;
    showPanelControls?: boolean;
    /**
     * Start with the board as big as the window allows, leaving the side panels only the width they
     * need. Without it the board takes at most 40% of the width (66% with one panel).
     */
    largeBoard?: boolean;
    /** Whether the buttons under the board are hidden. */
    hideBoardButtons?: boolean;
    /**
     * The commentary's text size in pixels. Larger text gets a wider side panel. The panel moves
     * below the board when the two do not fit side by side.
     */
    commentaryTextSize?: number;
}

/**
 * The narrowest a side panel is made when the board is given as much room as it can have.
 * Narrower than this, the explorer, engine lines and move list get squished, so the board
 * shrinks instead.
 */
const largeBoardPanelWidth = 260;

export const RESTORE_GUTTER_WIDTH = 36;

/**
 * Sizes for when the board's bars are hidden. The board grows to fill the room the bars and any
 * hidden panels freed, narrowing visible side panels (down to the large-board panel width) if it
 * needs their width. `boardSize` is a size the user chose in this mode; it is kept if it fits.
 * Side panels get back any width the board doesn't use. The normal layout is not changed.
 */
export function getBarsHiddenSizes(
    sizes: AreaSizes,
    visible: { underboard: boolean; pgn: boolean },
    options: BoardLayoutOptions = {},
    boardSize?: number | null,
): AreaSizes {
    if (sizes.breakpoint === 'xs') {
        // The side panels sit below the board, so the gutter can only come from the board.
        const size = Math.max(
            1,
            Math.min(boardSize ?? sizes.board.width, sizes.availableWidth - RESTORE_GUTTER_WIDTH),
        );
        return { ...sizes, board: { ...sizes.board, width: size, height: size } };
    }

    const maxHeight = getMaxBoardHeight(
        true,
        options.showPanelControls,
        true,
        options.extraControlsHeight,
    );
    const leftInRow = visible.underboard && sizes.breakpoint === 'md';
    const rightInRow = visible.pgn;
    let leftWidth = leftInRow ? sizes.underboard.width : 0;
    let rightWidth = rightInRow ? sizes.pgn.width : 0;
    const room = sizes.availableWidth - RESTORE_GUTTER_WIDTH;
    const target = Math.min(maxHeight, boardSize ?? Infinity);

    let needed = target - (room - leftWidth - rightWidth);
    for (const side of ['right', 'left'] as const) {
        if (needed <= 0) break;
        const width = side === 'right' ? rightWidth : leftWidth;
        const give = Math.max(0, Math.min(needed, width - largeBoardPanelWidth));
        if (side === 'right') rightWidth -= give;
        else leftWidth -= give;
        needed -= give;
    }

    const fits = Math.max(1, Math.min(maxHeight, room - leftWidth - rightWidth));
    const size = Math.min(target, fits);
    // Dragging may go as far as the panels can give way.
    const maxBoard = Math.max(
        size,
        Math.min(
            maxHeight,
            room - narrowestPanelWidth(leftWidth) - narrowestPanelWidth(rightWidth),
        ),
    );
    // Give the visible panels back whatever width the board leaves unused.
    const spare = room - leftWidth - rightWidth - size;
    if (spare > 0 && rightInRow) {
        rightWidth = Math.min(sizes.pgn.width, rightWidth + spare);
    }
    return {
        ...sizes,
        board: {
            ...sizes.board,
            width: size,
            height: size,
            maxWidth: maxBoard,
            maxHeight: maxBoard,
        },
        underboard: leftInRow ? { ...sizes.underboard, width: leftWidth } : sizes.underboard,
        pgn: rightInRow ? { ...sizes.pgn, width: rightWidth } : sizes.pgn,
    };
}

const hiddenPanel: ResizableData = {
    width: 0,
    height: 0,
    minWidth: 0,
    maxWidth: 0,
    minHeight: 0,
    maxHeight: 0,
};

export interface ResizableData {
    width: number;
    minWidth: number;
    maxWidth: number;
    height: number;
    minHeight: number;
    maxHeight: number;
    order?: number;
}

export interface AreaSizes {
    breakpoint: 'xs' | 'sm' | 'md';
    availableWidth: number;
    board: ResizableData;
    underboard: ResizableData;
    pgn: ResizableData;
    padding: number;
    spacing: number;
    /** Whether `pgn.height` ends the panel at the bottom of the window. */
    fitsWindow?: boolean;
}

export function getSizes(
    parentWidth: number,
    showUnderboard?: boolean,
    hidePlayerHeaders?: boolean,
    options: BoardLayoutOptions = {},
): AreaSizes {
    let sizes: AreaSizes;
    if (options.commentaryTextSize && parentWidth > maxPhoneWidth) {
        sizes = commentarySizes(parentWidth, options.commentaryTextSize, hidePlayerHeaders);
    } else if (parentWidth < breakpoints.sm) {
        sizes = xsSizes(parentWidth, showUnderboard, hidePlayerHeaders, options);
    } else if (parentWidth < breakpoints.md) {
        sizes = smSizes(parentWidth, showUnderboard, hidePlayerHeaders, options);
    } else {
        sizes = mdSizes(parentWidth, showUnderboard, hidePlayerHeaders, options);
    }
    if (options.showPgn === false) sizes.pgn = { ...hiddenPanel };
    return sizes;
}

/**
 * While a phone rotates, Chrome reports a larger innerHeight that fits the previous, wider page and
 * sends no other window resize event.
 */
function getLayoutHeight(): number {
    return document.documentElement.clientHeight || window.innerHeight;
}

/** Phones keep a full-width board above the commentary. */
const maxPhoneWidth = 446;

/** The column beside the board grows with the text size from `preferred` to `max`. */
const commentaryWidth = { min: 320, preferred: 380, max: 520 };

/** The commentary narrows by up to 60px to keep the board at `comfortable`. */
const commentaryBoard = { min: 320, comfortable: 480 };

/**
 * Sizes for a board with commentary. In a landscape window the commentary goes beside the board, and
 * the board shrinks to leave it a readable width. Otherwise the commentary goes below the board at
 * full width, and the board takes at most 58% of the height.
 */
function commentarySizes(
    parentWidth: number,
    textSize: number,
    hidePlayerHeaders?: boolean,
): AreaSizes {
    const padding = 2;
    const spacing = 8;
    // A scrollbar that appears after measuring must not wrap the row.
    const scrollbarWidth = 17;
    const rowGap = 4;
    const minPanelHeight = 200;
    const bottomMargin = 16;
    const barsHeight = getBoardAreaHeight(0, hidePlayerHeaders);

    const windowHeight = getLayoutHeight();
    const container = document.getElementById(CONTAINER_ID);
    const top = container ? container.getBoundingClientRect().top + window.scrollY : 0;
    // In a very short window, fill the height that is left after scrolling. The navbar stays in
    // view from the md breakpoint.
    const stickyHeight = window.innerWidth >= breakpoints.md ? navbarHeight : 0;
    const height = Math.max(
        windowHeight - top - bottomMargin,
        Math.min(windowHeight - stickyHeight - bottomMargin, 360 + barsHeight),
    );

    const rootSize = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const preferredWidth = Math.min(
        commentaryWidth.max,
        Math.max(commentaryWidth.preferred, 20 * textSize * (rootSize / 16)),
    );
    const availableWidth = parentWidth - padding - spacing - scrollbarWidth;
    const maxBoardSize = height - barsHeight;
    const fitsStacked = maxBoardSize >= commentaryBoard.min + rowGap + minPanelHeight;
    const minWidth = fitsStacked ? preferredWidth - 60 : commentaryWidth.min;
    const roomForBoard = availableWidth - minWidth;

    if (parentWidth > height && roomForBoard >= Math.min(commentaryBoard.min, maxBoardSize)) {
        const boardSize = Math.min(
            maxBoardSize,
            Math.max(
                availableWidth - preferredWidth,
                Math.min(commentaryBoard.comfortable, roomForBoard),
            ),
        );
        const panelWidth = Math.min(availableWidth - boardSize, commentaryWidth.max);
        return {
            breakpoint: 'md',
            availableWidth,
            board: {
                width: boardSize,
                height: boardSize,
                minWidth: Math.min(minBoardSize, boardSize),
                minHeight: Math.min(minBoardSize, boardSize),
                maxWidth: boardSize,
                maxHeight: maxBoardSize,
            },
            pgn: {
                width: panelWidth,
                height,
                minWidth: narrowestPanelWidth(panelWidth),
                minHeight: Math.min(minPanelHeight, height),
                maxWidth: panelWidth,
                maxHeight: height,
            },
            underboard: { ...hiddenPanel },
            padding,
            spacing,
            fitsWindow: true,
        };
    }

    const fullWidth = parentWidth - padding;
    const boardSize = Math.min(
        fullWidth,
        Math.max(
            commentaryBoard.min,
            Math.min(height * 0.58, maxBoardSize - rowGap - minPanelHeight),
        ),
    );
    const panelHeight = Math.max(minPanelHeight, maxBoardSize - boardSize - rowGap);
    return {
        breakpoint: 'xs',
        availableWidth: fullWidth,
        board: {
            width: boardSize,
            height: boardSize,
            minWidth: boardSize,
            minHeight: boardSize,
            maxWidth: boardSize,
            maxHeight: boardSize,
        },
        pgn: {
            width: fullWidth,
            height: panelHeight,
            minWidth: fullWidth,
            minHeight: minPanelHeight,
            maxWidth: fullWidth,
            maxHeight: Infinity,
        },
        underboard: { ...hiddenPanel },
        padding,
        spacing: 0,
        fitsWindow: true,
    };
}

function xsSizes(
    parentWidth: number,
    showUnderboard?: boolean,
    hidePlayerHeaders?: boolean,
    { showPanelControls, commentaryTextSize }: BoardLayoutOptions = {},
): AreaSizes {
    const windowHeight = commentaryTextSize ? getLayoutHeight() : window.innerHeight;
    const padding = 6;
    const boardSize = parentWidth - padding;
    const playerHeadersHeight = hidePlayerHeaders ? 0 : 2 * playerHeaderHeight;

    return {
        breakpoint: 'xs',
        availableWidth: boardSize,
        board: {
            width: boardSize,
            minWidth: boardSize,
            maxWidth: boardSize,
            height: boardSize,
            minHeight: boardSize,
            maxHeight: boardSize,
        },
        pgn: {
            width: boardSize,
            minWidth: boardSize,
            maxWidth: boardSize,
            height: Math.max(
                showPanelControls ? 200 : -Infinity,
                windowHeight -
                    boardSize -
                    controlsHeight -
                    controlsMargin -
                    playerHeadersHeight -
                    16,
            ),
            minHeight: 200,
            maxHeight: Infinity,
        },
        underboard: showUnderboard
            ? {
                  width: boardSize,
                  minWidth: boardSize,
                  maxWidth: boardSize,
                  height: 512,
                  minHeight: 200,
                  maxHeight: Infinity,
                  order: 1,
              }
            : { ...hiddenPanel },
        padding,
        spacing: 0,
    };
}

function smSizes(
    parentWidth: number,
    showUnderboard?: boolean,
    hidePlayerHeaders?: boolean,
    {
        showPgn = true,
        showPanelControls,
        hideBoardButtons,
        extraControlsHeight = 0,
    }: BoardLayoutOptions = {},
): AreaSizes {
    const padding = 6;
    const spacing = 4;
    const availableWidth = parentWidth - padding - (showPgn ? spacing : 0);
    const preferredBoardSize = availableWidth * (showPgn ? 0.66 : 1);
    const boardSize = showPanelControls
        ? Math.min(
              preferredBoardSize,
              getMaxBoardHeight(
                  hidePlayerHeaders,
                  showPanelControls,
                  hideBoardButtons,
                  extraControlsHeight,
              ),
          )
        : preferredBoardSize;
    const pgnWidth = availableWidth - boardSize;
    const boardAreaHeight =
        getBoardAreaHeight(boardSize, hidePlayerHeaders, hideBoardButtons) + extraControlsHeight;

    return {
        breakpoint: 'sm',
        availableWidth,
        board: {
            width: boardSize,
            minWidth: showPanelControls ? Math.min(minBoardSize, boardSize) : minBoardSize,
            maxWidth: boardSize,
            height: boardSize,
            minHeight: showPanelControls ? Math.min(minBoardSize, boardSize) : minBoardSize,
            maxHeight: boardSize,
        },
        pgn: {
            width: pgnWidth,
            minWidth: 100,
            maxWidth: pgnWidth,
            height: boardAreaHeight,
            minHeight: 100,
            maxHeight: boardAreaHeight,
        },
        underboard: showUnderboard
            ? {
                  width: parentWidth - padding,
                  minWidth: parentWidth - padding,
                  maxWidth: parentWidth - padding,
                  height: 512,
                  minHeight: 200,
                  maxHeight: Infinity,
                  order: 1,
              }
            : { ...hiddenPanel },
        padding,
        spacing,
    };
}

function mdSizes(
    parentWidth: number,
    showUnderboard?: boolean,
    hidePlayerHeaders?: boolean,
    {
        showPgn = true,
        showPanelControls,
        largeBoard,
        hideBoardButtons,
        extraControlsHeight = 0,
    }: BoardLayoutOptions = {},
): AreaSizes {
    const padding = 24;
    const spacing = 8;

    const panelCount = Number(Boolean(showUnderboard)) + Number(showPgn);
    const availableWidth = parentWidth - padding - (showPanelControls ? panelCount : 2) * spacing;
    const defaultBoardWidth =
        availableWidth * (panelCount === 2 ? 0.4 : panelCount === 1 ? 0.66 : 1);
    const maxBoardWidth = largeBoard
        ? Math.max(
              minBoardSize,
              defaultBoardWidth,
              availableWidth - panelCount * largeBoardPanelWidth,
          )
        : showPanelControls
          ? Math.max(
                Math.min(minBoardSize, availableWidth),
                Math.min(defaultBoardWidth, availableWidth - panelCount * largeBoardPanelWidth),
            )
          : defaultBoardWidth;
    const maxBoardHeight = getMaxBoardHeight(
        hidePlayerHeaders,
        showPanelControls,
        hideBoardButtons,
        extraControlsHeight,
    );
    const boardSize = Math.min(maxBoardWidth, maxBoardHeight);

    let panelWidth = panelCount ? (availableWidth - boardSize) / panelCount : 0;
    if (panelCount == 1) {
        panelWidth = Math.min(panelWidth, defaultMaxPanelWidth);
    }
    const pgnWidth = showPgn ? panelWidth : 0;
    const underboardWidth = showUnderboard ? panelWidth : 0;

    const maxBoardAreaHeight = showPanelControls
        ? Math.max(1, getMaxBoardAreaHeight())
        : getMaxBoardAreaHeight();

    return {
        breakpoint: 'md',
        availableWidth,
        board: {
            width: boardSize,
            height: boardSize,
            maxWidth: boardSize,
            maxHeight: maxBoardHeight,
            minWidth: showPanelControls ? Math.min(minBoardSize, boardSize) : minBoardSize,
            minHeight: showPanelControls ? Math.min(minBoardSize, boardSize) : minBoardSize,
        },
        pgn: {
            width: pgnWidth,
            height: maxBoardAreaHeight,
            maxWidth: pgnWidth,
            maxHeight: maxBoardAreaHeight,
            minWidth: narrowestPanelWidth(pgnWidth),
            minHeight: showPanelControls ? Math.min(200, maxBoardAreaHeight) : 200,
        },
        underboard: showUnderboard
            ? {
                  width: underboardWidth,
                  height: maxBoardAreaHeight,
                  maxWidth: underboardWidth,
                  maxHeight: maxBoardAreaHeight,
                  minWidth: narrowestPanelWidth(underboardWidth),
                  minHeight: showPanelControls ? Math.min(200, maxBoardAreaHeight) : 200,
              }
            : { ...hiddenPanel },
        padding,
        spacing,
    };
}

export function getNewSizes(
    currentSizes: AreaSizes,
    hidePlayerHeaders?: boolean,
    options: BoardLayoutOptions = {},
): AreaSizes {
    if (currentSizes.breakpoint === 'xs') {
        return currentSizes;
    }

    const maxBoardHeight = currentSizes.fitsWindow
        ? currentSizes.pgn.height - getBoardAreaHeight(0, hidePlayerHeaders)
        : getMaxBoardHeight(
              hidePlayerHeaders,
              options.showPanelControls,
              options.hideBoardButtons,
              options.extraControlsHeight,
          );
    const { availableWidth, board } = currentSizes;
    const leftInRow = currentSizes.breakpoint === 'md';

    // The board may grow into the side panels, which give way down to their narrowest width:
    // the right panel first, then the left.
    let pgnWidth = currentSizes.pgn.width;
    let underboardWidth = leftInRow ? currentSizes.underboard.width : 0;
    const maxBoardSize = Math.min(
        maxBoardHeight,
        availableWidth - narrowestPanelWidth(pgnWidth) - narrowestPanelWidth(underboardWidth),
    );
    let overflow = board.width + pgnWidth + underboardWidth - availableWidth;
    if (overflow > 0) {
        const fromPgn = Math.min(overflow, pgnWidth - narrowestPanelWidth(pgnWidth));
        pgnWidth -= fromPgn;
        overflow -= fromPgn;
        underboardWidth -= Math.max(
            0,
            Math.min(overflow, underboardWidth - narrowestPanelWidth(underboardWidth)),
        );
    }

    // Where the panels can be hidden, a panel may be widened into the board, down to its minimum.
    const boardRoom =
        options.showPanelControls && leftInRow
            ? Math.min(board.width, board.minWidth)
            : board.width;

    return {
        ...currentSizes,
        board: {
            ...board,
            maxWidth: maxBoardSize,
            maxHeight: maxBoardSize,
        },
        pgn: {
            ...currentSizes.pgn,
            width: pgnWidth,
            maxWidth: pgnWidth === 0 ? 0 : availableWidth - boardRoom - underboardWidth,
        },
        underboard: leftInRow
            ? {
                  ...currentSizes.underboard,
                  width: underboardWidth,
                  maxWidth: underboardWidth === 0 ? 0 : availableWidth - boardRoom - pgnWidth,
              }
            : currentSizes.underboard,
    };
}

/** How narrow a side panel may get when the board grows into it. */
function narrowestPanelWidth(width: number): number {
    return Math.min(width, largeBoardPanelWidth);
}

export function getBoardAreaHeight(
    boardSize: number,
    hidePlayerHeaders?: boolean,
    hideBoardButtons?: boolean,
): number {
    const playerHeadersHeight = hidePlayerHeaders ? 0 : 2 * playerHeaderHeight;
    const boardButtonHeight = hideBoardButtons ? 0 : controlsHeight + controlsMargin;
    return boardSize + playerHeadersHeight + boardButtonHeight;
}

function getMaxBoardHeight(
    hidePlayerHeaders?: boolean,
    showPanelControls?: boolean,
    hideBoardButtons?: boolean,
    extraControlsHeight = 0,
): number {
    const playerHeadersHeight = hidePlayerHeaders ? 0 : 2 * playerHeaderHeight;
    const effectiveControlsHeight = hideBoardButtons ? 0 : controlsHeight + controlsMargin;
    return Math.max(
        showPanelControls ? 1 : -Infinity,
        getMaxBoardAreaHeight() -
            playerHeadersHeight -
            effectiveControlsHeight -
            extraControlsHeight -
            (extraControlsHeight ? 8 : 0),
    );
}

function getMaxBoardAreaHeight(): number {
    const top = document.getElementById(CONTAINER_ID)?.getBoundingClientRect().top;
    return window.innerHeight - (top ? top + 16 : navbarHeight + margin);
}

/**
 * Resize a side panel without changing its height. A narrowed panel gives the width it frees to
 * the square board. A widened panel takes the free space beside the board first, so the board stays
 * the size the user made it, and only then narrows the board.
 */
export function resizeSidePanel(
    sizes: AreaSizes,
    area: 'underboard' | 'pgn',
    width: number,
    hidePlayerHeaders?: boolean,
    options: BoardLayoutOptions = {},
): AreaSizes {
    let { board } = sizes;
    if (options.showPanelControls && sizes.breakpoint === 'md') {
        const other = area === 'pgn' ? sizes.underboard : sizes.pgn;
        const room = sizes.availableWidth - other.width - width;
        const size = Math.max(Math.min(board.width, board.minWidth), Math.min(board.width, room));
        board = { ...board, width: size, height: size };
    }
    const next = getNewSizes(
        { ...sizes, board, [area]: { ...sizes[area], width } },
        hidePlayerHeaders,
        options,
    );
    if (sizes.breakpoint === 'xs' || (area === 'underboard' && sizes.breakpoint === 'sm'))
        return next;

    const leftWidth = next.breakpoint === 'md' ? next.underboard.width : 0;
    const boardSize = Math.min(
        next.board.width + Math.max(0, sizes[area].width - next[area].width),
        next.availableWidth - leftWidth - next.pgn.width,
        next.board.maxWidth,
    );
    return getNewSizes(
        { ...next, board: { ...next.board, width: boardSize, height: boardSize } },
        hidePlayerHeaders,
        options,
    );
}

/**
 * Resize the board. The visible side panels beside it share the width a smaller board frees, and
 * share giving it back when the board grows again.
 */
export function resizeBoard(
    sizes: AreaSizes,
    size: number,
    visible: { underboard: boolean; pgn: boolean },
    hidePlayerHeaders?: boolean,
    options: BoardLayoutOptions = {},
): AreaSizes {
    const board = { ...sizes.board, width: size, height: size };
    const panels = (['underboard', 'pgn'] as const).filter(
        (area) => visible[area] && sizes[area].width > 0,
    );
    if (!options.showPanelControls || sizes.breakpoint !== 'md' || !panels.length) {
        return getNewSizes({ ...sizes, board }, hidePlayerHeaders, options);
    }

    const next = { ...sizes, board };
    const used = size + sizes.underboard.width + sizes.pgn.width;
    // Positive when the board shrank, negative when it needs room the panels have.
    const change =
        size < sizes.board.width
            ? sizes.board.width - size
            : Math.min(0, sizes.availableWidth - used);
    for (const area of panels) {
        const width = sizes[area].width;
        next[area] = {
            ...sizes[area],
            width: Math.max(narrowestPanelWidth(width), width + change / panels.length),
        };
    }
    // Whatever a panel at its minimum couldn't give comes from the other one.
    return getNewSizes(next, hidePlayerHeaders, options);
}

/** The widths a user dragged the areas to, which are kept when the page or window changes. */
export interface ChosenSizes {
    /** The room the areas shared when they were dragged. */
    availableWidth: number;
    board: number;
    underboard: number;
    pgn: number;
}

/** The widths to remember, or null if the side panels aren't beside the board. */
export function getChosenSizes(sizes: AreaSizes): ChosenSizes | null {
    if (sizes.breakpoint !== 'md') return null;
    const { availableWidth, board, underboard, pgn } = sizes;
    return {
        availableWidth,
        board: board.width,
        underboard: underboard.width,
        pgn: pgn.width,
    };
}

/**
 * Apply remembered widths to a fresh layout. In a window of another width the areas keep their
 * proportions, except that the board always fits the window's height and the side panels never get
 * narrower than their minimum.
 */
export function applyChosenSizes(
    sizes: AreaSizes,
    chosen: ChosenSizes,
    hidePlayerHeaders?: boolean,
    options: BoardLayoutOptions = {},
): AreaSizes {
    if (sizes.breakpoint !== 'md') return sizes;

    const { availableWidth } = sizes;
    const scale = availableWidth / chosen.availableWidth;
    const maxBoardSize = getMaxBoardHeight(
        hidePlayerHeaders,
        options.showPanelControls,
        options.hideBoardButtons,
        options.extraControlsHeight,
    );
    const chosenBoard = chosen.board * scale;
    let boardSize = Math.min(maxBoardSize, Math.max(sizes.board.minWidth, chosenBoard));

    // The panels share the width of a board that is too tall for the window.
    const panelCount = Number(sizes.underboard.width > 0) + Number(sizes.pgn.width > 0);
    const spare = panelCount ? Math.max(0, chosenBoard - boardSize) / panelCount : 0;
    const panelWidth = (panel: ResizableData, width: number) => {
        if (panel.width === 0) return 0;
        // A panel that wasn't shown when the widths were chosen has none to restore.
        return width ? Math.max(panel.minWidth, width * scale + spare) : panel.width;
    };
    let underboardWidth = panelWidth(sizes.underboard, chosen.underboard);
    let pgnWidth = panelWidth(sizes.pgn, chosen.pgn);

    // Panels held at their minimum need more than their share: the board gives way first.
    let overflow = Math.max(0, underboardWidth + pgnWidth + boardSize - availableWidth);
    const fromBoard = Math.min(overflow, Math.max(0, boardSize - sizes.board.minWidth));
    boardSize -= fromBoard;
    overflow -= fromBoard;
    const fromPgn = Math.min(overflow, Math.max(0, pgnWidth - sizes.pgn.minWidth));
    pgnWidth -= fromPgn;
    overflow -= fromPgn;
    underboardWidth -= Math.min(overflow, Math.max(0, underboardWidth - sizes.underboard.minWidth));

    return getNewSizes(
        {
            ...sizes,
            board: { ...sizes.board, width: boardSize, height: boardSize },
            underboard: { ...sizes.underboard, width: underboardWidth },
            pgn: { ...sizes.pgn, width: pgnWidth },
        },
        hidePlayerHeaders,
        options,
    );
}

/** Read remembered widths, ignoring anything that isn't usable. */
export function loadChosenSizes(storageKey: string): ChosenSizes | null {
    try {
        const value = JSON.parse(
            localStorage.getItem(storageKey) ?? 'null',
        ) as Partial<ChosenSizes> | null;
        if (!value) return null;
        const { availableWidth, board, underboard, pgn } = value;
        const isWidth = (width: unknown): width is number =>
            typeof width === 'number' && Number.isFinite(width) && width >= 0;
        if (!isWidth(availableWidth) || !availableWidth) return null;
        if (!isWidth(board) || !isWidth(underboard) || !isWidth(pgn)) return null;
        return { availableWidth, board, underboard, pgn };
    } catch {
        return null;
    }
}

export function saveChosenSizes(storageKey: string, sizes: ChosenSizes): void {
    try {
        localStorage.setItem(storageKey, JSON.stringify(sizes));
    } catch {
        // Without storage the widths last until the page or window changes.
    }
}
