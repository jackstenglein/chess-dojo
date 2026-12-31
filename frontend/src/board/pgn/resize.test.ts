import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    applyChosenSizes,
    CONTAINER_ID,
    getBarsHiddenSizes,
    getChosenSizes,
    getNewSizes,
    getSizes,
    loadChosenSizes,
    resizeBoard,
    resizeSidePanel,
    RESTORE_GUTTER_WIDTH,
    saveChosenSizes,
    type AreaSizes,
} from './resize';

const originalInnerHeight = Object.getOwnPropertyDescriptor(window, 'innerHeight');

afterEach(() => {
    if (originalInnerHeight) {
        Object.defineProperty(window, 'innerHeight', originalInnerHeight);
    }
});

describe('commentary sizing', () => {
    const TOP = 128;
    const place = (paneWidth: number, height: number, textSize = 18) => {
        Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
        document.body.innerHTML = `<div id="${CONTAINER_ID}"></div>`;
        const pane = document.getElementById(CONTAINER_ID);
        if (pane) pane.getBoundingClientRect = () => ({ top: TOP }) as DOMRect;
        return getSizes(paneWidth, false, true, {
            showPgn: true,
            commentaryTextSize: textSize,
        });
    };
    afterEach(() => {
        document.body.innerHTML = '';
    });

    it.each([
        ['1024x768', 992, 768],
        ['1366x1024 beside the catalog', 1018, 1024],
        ['900x700', 868, 700],
        ['844x390 phone', 828, 390],
    ])('puts readable commentary beside the board at %s', (_, width, height) => {
        const { board, pgn, breakpoint } = place(width, height);
        expect(breakpoint).toBe('md');
        expect(pgn.width).toBeGreaterThanOrEqual(320);
        expect(pgn.width).toBeLessThanOrEqual(520);
        // The row wraps if it is wider than the pane, which a scrollbar can narrow by 17px.
        expect(board.width + 8 + pgn.width).toBeLessThanOrEqual(width - 17);
        // The board and its toolbar fit in the window.
        expect(board.height + 48 + 16).toBeLessThanOrEqual(height);
    });

    it.each([
        ['768x1024', 752, 1024],
        ['1024x1366', 992, 1366],
        ['820x1180', 804, 1180],
    ])('stacks a smaller board and full-width commentary at %s', (_, width, height) => {
        const { board, pgn, breakpoint } = place(width, height);
        expect(breakpoint).toBe('xs');
        expect(board.width).toBeLessThan(width * 0.8);
        expect(board.width).toBeGreaterThan(width * 0.6);
        expect(pgn.width).toBeGreaterThan(width * 0.98);
        expect(TOP + board.height + 48 + 4 + pgn.height + 16).toBeCloseTo(height);
    });

    it('gives larger text a wider column', () => {
        const usual = place(1018, 1024, 18);
        const large = place(1018, 1024, 24);
        expect(large.pgn.width).toBeGreaterThan(usual.pgn.width);
        expect(large.board.width).toBeGreaterThanOrEqual(480);
    });

    it('keeps the largest text beside the board when there is no height to stack', () => {
        const { board, pgn, breakpoint } = place(667, 512, 32);
        expect(breakpoint).toBe('md');
        expect(board.width).toBeGreaterThanOrEqual(320);
        expect(pgn.width).toBeGreaterThanOrEqual(320);
    });

    it('stops the commentary from being dragged too narrow to read', () => {
        expect(place(1018, 1024).pgn.minWidth).toBe(260);
    });

    it('lets the board keep its starting size in a short window', () => {
        const sizes = place(1018, 450);
        expect(getNewSizes(sizes, true, { showPgn: true }).board.maxWidth).toBe(sizes.board.width);
    });

    it('fits the board below the sticky navbar in a very short window', () => {
        vi.stubGlobal('innerWidth', 1366);
        expect(75 + place(1018, 400).board.height + 48).toBeLessThanOrEqual(400);
        vi.unstubAllGlobals();
    });

    it('ignores the inflated window height while a phone rotates', () => {
        const settled = place(344, 800);
        vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(800);
        expect(place(344, 947)).toEqual(settled);
        vi.restoreAllMocks();
    });

    it('keeps the full-width board on a phone', () => {
        const width = 390;
        const phone = place(width, 844);
        expect(phone).toEqual(getSizes(width, false, true, { showPgn: true }));
    });
});

describe('collapsible panel sizing', () => {
    beforeEach(() => {
        Object.defineProperty(window, 'innerHeight', {
            configurable: true,
            writable: true,
            value: 1000,
        });
    });

    for (const width of [390, 599, 600, 899, 900, 1400]) {
        for (const left of [false, true]) {
            for (const right of [false, true]) {
                it(`fits ${width}px with left=${left}, right=${right}`, () => {
                    const options = { showPgn: right, showPanelControls: true };
                    const sizes = getSizes(width, left, false, options);
                    expect(sizes.board.width).toBe(sizes.board.height);
                    const rowWidth =
                        sizes.board.width +
                        (width >= 600 ? sizes.pgn.width : 0) +
                        (width >= 900 ? sizes.underboard.width : 0);
                    expect(rowWidth).toBeLessThanOrEqual(sizes.availableWidth + 0.001);
                    for (const data of [sizes.board, sizes.pgn, sizes.underboard]) {
                        expect(data.width).toBeGreaterThanOrEqual(data.minWidth);
                        expect(data.width).toBeLessThanOrEqual(data.maxWidth);
                        expect(data.height).toBeGreaterThanOrEqual(data.minHeight);
                        expect(data.height).toBeLessThanOrEqual(data.maxHeight);
                    }
                    if (width < 600) expect(sizes.board.width).toBe(width - sizes.padding);
                    if (left && width < 900) expect(sizes.underboard.order).toBe(1);

                    const resized = getNewSizes(
                        {
                            ...sizes,
                            board: {
                                ...sizes.board,
                                width: sizes.board.minWidth,
                                height: sizes.board.minHeight,
                            },
                        },
                        false,
                        options,
                    );
                    for (const [visible, panel] of [
                        [left, resized.underboard],
                        [right, resized.pgn],
                    ] as const) {
                        if (!visible) expect(Object.values(panel)).toEqual([0, 0, 0, 0, 0, 0]);
                    }
                    expect(resized.board.maxWidth).toBeGreaterThanOrEqual(resized.board.width);
                });
            }
        }
    }

    it('allocates initial desktop sizes based on available panels, symmetrically for either side', () => {
        window.innerHeight = 2000;
        const both = getSizes(1200, true, false, { showPanelControls: true });
        const leftOnly = getSizes(1200, true, false, { showPgn: false, showPanelControls: true });
        const rightOnly = getSizes(1200, false, false, { showPanelControls: true });
        const neither = getSizes(1200, false, false, { showPgn: false, showPanelControls: true });
        expect(leftOnly.board.width).toBeGreaterThan(both.board.width);
        expect(leftOnly.board.width).toBe(rightOnly.board.width);
        expect(neither.board.width).toBeGreaterThan(leftOnly.board.width);
        expect(neither.board.width).toBe(neither.availableWidth);
    });

    it.each([600, 900])('caps the board in a short viewport at %i px', (width) => {
        window.innerHeight = 400;
        const sizes = getSizes(width, true, false, { showPanelControls: true });
        const withoutHeaders = getSizes(width, true, true, { showPanelControls: true });
        expect(sizes.board.width).toBeCloseTo(400 - 80 - 64 - 48 - 2 * 27.9833);
        expect(sizes.board.minWidth).toBeLessThanOrEqual(sizes.board.maxWidth);
        expect(withoutHeaders.board.width - sizes.board.width).toBeCloseTo(2 * 27.9833);
    });

    it('uses the existing toolbar height without adding a row', () => {
        const legacy = getSizes(1800, true, false);
        const controls = getSizes(1800, true, false, { showPanelControls: true });
        expect(legacy.board.maxHeight - controls.board.maxHeight).toBe(0);
        expect(getSizes(800, true, false).board.width).toBe((800 - 6 - 4) * 0.66);
    });
});

describe('side panel width', () => {
    it('keeps both side panels at least 260px wide when the window has room', () => {
        for (const width of [900, 1000, 1200, 1440]) {
            window.innerHeight = 2000;
            const sizes = getSizes(width, true, false, { showPanelControls: true });
            expect(sizes.pgn.width).toBeGreaterThanOrEqual(259.999);
            expect(sizes.underboard.width).toBeGreaterThanOrEqual(259.999);
            expect(sizes.pgn.minWidth).toBe(260);
        }
    });
});

describe('growing the board into side panels', () => {
    it('narrows the right panel, then the left, down to 260px', () => {
        window.innerHeight = 2000;
        const base = getSizes(1800, true, false, { showPanelControls: true });
        const sizes = {
            ...base,
            board: { ...base.board, width: 800, height: 800 },
            pgn: { ...base.pgn, width: 400 },
            underboard: { ...base.underboard, width: base.availableWidth - 1200 },
        };
        const limits = getNewSizes(sizes, false, { showPanelControls: true });
        expect(limits.board.maxWidth).toBe(sizes.availableWidth - 520);
        const grown = getNewSizes(
            { ...sizes, board: { ...sizes.board, width: limits.board.maxWidth } },
            false,
            { showPanelControls: true },
        );
        expect(grown.pgn.width).toBe(260);
        expect(grown.underboard.width).toBe(260);
        const nudged = getNewSizes(
            { ...sizes, board: { ...sizes.board, width: sizes.board.width + 50 } },
            false,
            { showPanelControls: true },
        );
        expect(nudged.pgn.width).toBe(sizes.pgn.width - 50);
        expect(nudged.underboard.width).toBe(sizes.underboard.width);
    });
});

describe('board sizing with hidden bars', () => {
    const both = { underboard: true, pgn: true };

    it('fills the freed height without changing the normal layout', () => {
        window.innerHeight = 800;
        const normal = getSizes(1800, true, false, { showPanelControls: true });
        const saved = structuredClone(normal);
        const hidden = getBarsHiddenSizes(normal, both, { showPanelControls: true });
        expect(hidden.board.width).toBeGreaterThan(normal.board.width);
        expect(hidden.board.width).toBe(hidden.board.height);
        expect(hidden.board.width).toBeLessThanOrEqual(800 - 80 - 64);
        expect(normal).toEqual(saved);
    });

    it('fits the row, narrowing visible panels no further than the large-board width', () => {
        for (const width of [600, 899, 900, 1100, 1400, 1800]) {
            for (const height of [400, 1000, 2000]) {
                window.innerHeight = height;
                const normal = getSizes(width, true, false, { showPanelControls: true });
                for (const underboard of [false, true]) {
                    for (const pgn of [false, true]) {
                        const hidden = getBarsHiddenSizes(
                            normal,
                            { underboard, pgn },
                            { showPanelControls: true },
                        );
                        const left = underboard && width >= 900 ? hidden.underboard.width : 0;
                        const right = pgn ? hidden.pgn.width : 0;
                        expect(
                            hidden.board.width + left + right + RESTORE_GUTTER_WIDTH,
                        ).toBeLessThanOrEqual(normal.availableWidth + 0.001);
                        if (pgn) {
                            expect(hidden.pgn.width).toBeGreaterThanOrEqual(
                                Math.min(200, normal.pgn.width),
                            );
                        }
                    }
                }
            }
        }
    });

    it('grows into hidden panels and keeps a size the user chose', () => {
        window.innerHeight = 2000;
        const normal = getSizes(1400, true, false, { showPanelControls: true });
        const withPanels = getBarsHiddenSizes(normal, both, { showPanelControls: true });
        const alone = getBarsHiddenSizes(
            normal,
            { underboard: false, pgn: false },
            { showPanelControls: true },
        );
        expect(alone.board.width).toBeGreaterThan(withPanels.board.width);
        const chosen = getBarsHiddenSizes(normal, both, { showPanelControls: true }, 300);
        expect(chosen.board.width).toBe(300);
        expect(chosen.pgn.width).toBe(normal.pgn.width);
    });
});

it('keeps side panels tall and grows the board when panel width is freed', () => {
    const sizes = getSizes(1800, true, false, { showPanelControls: true });
    const resized = resizeSidePanel(sizes, 'underboard', sizes.underboard.width - 100, false, {
        showPanelControls: true,
    });
    expect(resized.underboard.height).toBe(sizes.underboard.height);
    expect(resized.pgn.height).toBe(sizes.pgn.height);
    expect(resized.board.width).toBeGreaterThanOrEqual(sizes.board.width);
    expect(resized.board.width).toBe(resized.board.height);
    expect(resized.board.height).toBeLessThanOrEqual(resized.board.maxHeight);
});

describe('starting sizes with side panels', () => {
    const options = { showPanelControls: true };

    it.each([
        [960, 1300],
        [1100, 1300],
        [1280, 1400],
        [1440, 1400],
        [2560, 2000],
    ])('gives the board at most 40%% of a tall %ix%i window', (width, height) => {
        window.innerHeight = height;
        const { board, underboard, pgn, availableWidth } = getSizes(width, true, false, options);
        expect(board.width).toBeLessThanOrEqual(availableWidth * 0.4 + 0.001);
        expect(underboard.width).toBeCloseTo(pgn.width);
        expect(underboard.width + board.width + pgn.width).toBeCloseTo(availableWidth);
    });

    it('lets the board be dragged bigger, until the panels are 260px', () => {
        window.innerHeight = 1400;
        const start = getNewSizes(getSizes(1280, true, false, options), false, options);
        expect(start.board.maxWidth).toBeCloseTo(start.availableWidth - 520);
    });
});

describe('resizing the board', () => {
    const options = { showPanelControls: true };
    const both = { underboard: true, pgn: true };

    function start() {
        window.innerHeight = 1400;
        return getNewSizes(getSizes(1440, true, false, options), false, options);
    }

    it('shares the freed width between the panels, and takes it back evenly', () => {
        const before = start();
        let sizes = before;
        for (let step = 1; step <= 10; step++) {
            sizes = resizeBoard(sizes, before.board.width - step * 10, both, false, options);
        }
        expect(sizes.board.width).toBeCloseTo(before.board.width - 100);
        expect(sizes.underboard.width).toBeCloseTo(before.underboard.width + 50);
        expect(sizes.pgn.width).toBeCloseTo(before.pgn.width + 50);
        sizes = resizeBoard(sizes, before.board.width, both, false, options);
        expect(sizes.underboard.width).toBeCloseTo(before.underboard.width);
        expect(sizes.pgn.width).toBeCloseTo(before.pgn.width);
    });

    it('gives all of it to the only visible panel, and none to hidden ones', () => {
        const before = start();
        const size = before.board.width - 100;
        const rightOnly = resizeBoard(
            before,
            size,
            { underboard: false, pgn: true },
            false,
            options,
        );
        expect(rightOnly.pgn.width).toBeCloseTo(before.pgn.width + 100);
        expect(rightOnly.underboard.width).toBe(before.underboard.width);
        const neither = resizeBoard(
            before,
            size,
            { underboard: false, pgn: false },
            false,
            options,
        );
        expect(neither.pgn.width).toBe(before.pgn.width);
        expect(neither.underboard.width).toBe(before.underboard.width);
    });

    it('takes the rest from the wider panel once the other is at its minimum', () => {
        const before = start();
        const uneven = {
            ...before,
            underboard: { ...before.underboard, width: 270 },
            pgn: { ...before.pgn, width: before.availableWidth - before.board.width - 270 },
        };
        const sizes = resizeBoard(uneven, before.board.width + 100, both, false, options);
        expect(sizes.underboard.width).toBeCloseTo(260);
        expect(sizes.pgn.width).toBeCloseTo(uneven.pgn.width - 90);
    });

    it('leaves the panels of boards without panel controls alone', () => {
        window.innerHeight = 1400;
        const before = getSizes(1440, true, false);
        const sizes = resizeBoard(before, before.board.width - 100, both);
        expect(sizes.pgn.width).toBe(before.pgn.width);
        expect(sizes.underboard.width).toBe(before.underboard.width);
    });

    it('widens a panel into the board, never making the board smaller than its minimum', () => {
        const before = start();
        const wider = resizeSidePanel(before, 'pgn', before.pgn.width + 60, false, options);
        expect(wider.pgn.width).toBeCloseTo(before.pgn.width + 60);
        expect(wider.board.width).toBeCloseTo(before.board.width - 60);
        expect(wider.underboard.width).toBe(before.underboard.width);
        const widest = resizeSidePanel(before, 'pgn', before.pgn.maxWidth, false, options);
        expect(widest.board.width).toBeCloseTo(before.board.minWidth);
    });
});

describe('dragging a side panel after making the board smaller', () => {
    const options = { showPanelControls: true };

    function withSmallerBoard(width: number) {
        Object.defineProperty(window, 'innerHeight', {
            configurable: true,
            writable: true,
            value: 900,
        });
        const start = getNewSizes(getSizes(width, true, false, options), false, options);
        const size = start.board.width - 150;
        return getNewSizes(
            { ...start, board: { ...start.board, width: size, height: size } },
            false,
            options,
        );
    }

    for (const width of [1000, 1440, 1800]) {
        for (const area of ['pgn', 'underboard'] as const) {
            it(`keeps the ${area} width and the board size in a ${width}px window`, () => {
                const small = withSmallerBoard(width);
                const start = small[area].width;
                let sizes = small;
                // A drag is many small steps, each limited by the sizes from the one before.
                for (let step = 1; step <= 10; step++) {
                    const next = Math.min(start + step * 10, sizes[area].maxWidth);
                    sizes = resizeSidePanel(sizes, area, next, false, options);
                }
                expect(sizes[area].width).toBeCloseTo(start + 100);
                expect(sizes.board.width).toBe(small.board.width);
                const other = area === 'pgn' ? 'underboard' : 'pgn';
                expect(sizes[other].width).toBe(small[other].width);
            });
        }
    }

    it('gives the board only the width a narrowed panel frees', () => {
        const small = withSmallerBoard(1440);
        const resized = resizeSidePanel(small, 'pgn', small.pgn.width - 50, false, options);
        expect(resized.pgn.width).toBeCloseTo(small.pgn.width - 50);
        expect(resized.board.width).toBeCloseTo(small.board.width + 50);
    });
});

describe('large board layout', () => {
    beforeEach(() => {
        Object.defineProperty(window, 'innerHeight', {
            configurable: true,
            writable: true,
            value: 1000,
        });
    });

    it('gives the board as much room as the window height allows', () => {
        const normal = getSizes(1400, true, true, { showPgn: true });
        const large = getSizes(1400, true, true, { showPgn: true, largeBoard: true });
        expect(large.board.width).toBeGreaterThan(normal.board.width);
        // The height is what stops it growing further.
        expect(large.board.width).toBeLessThanOrEqual(window.innerHeight);
    });

    it('is limited by the width on a small window, leaving the panels their minimum', () => {
        const large = getSizes(1000, true, true, { showPgn: true, largeBoard: true });
        expect(large.pgn.width).toBeGreaterThanOrEqual(199);
        expect(large.underboard.width).toBeGreaterThanOrEqual(199);
        expect(large.board.width + large.pgn.width + large.underboard.width).toBeLessThanOrEqual(
            large.availableWidth + 0.001,
        );
    });

    it('never makes the board smaller than before', () => {
        for (const width of [900, 1000, 1200, 1400, 1800]) {
            for (const left of [false, true]) {
                const normal = getSizes(width, left, true, { showPgn: true });
                const large = getSizes(width, left, true, { showPgn: true, largeBoard: true });
                expect(large.board.width).toBeGreaterThanOrEqual(normal.board.width - 0.001);
            }
        }
    });

    it('changes nothing on a phone-sized window', () => {
        expect(getSizes(500, true, true, { showPgn: true, largeBoard: true })).toEqual(
            getSizes(500, true, true, { showPgn: true }),
        );
    });
});

describe('remembering dragged widths', () => {
    const options = { showPanelControls: true };

    beforeEach(() => {
        localStorage.clear();
        Object.defineProperty(window, 'innerHeight', {
            configurable: true,
            writable: true,
            value: 900,
        });
    });

    const fresh = (width: number) =>
        getNewSizes(getSizes(width, true, false, options), false, options);

    const bothVisible = { underboard: true, pgn: true };

    const widths = (sizes: AreaSizes) =>
        [sizes.underboard.width, sizes.board.width, sizes.pgn.width].map(Math.round);

    /** A 1440px window with a smaller board and a wider right panel. */
    function dragged() {
        const start = fresh(1440);
        const small = getNewSizes(
            { ...start, board: { ...start.board, width: 500, height: 500 } },
            false,
            options,
        );
        return resizeSidePanel(small, 'pgn', small.pgn.width + 60, false, options);
    }

    function choose(sizes: AreaSizes) {
        const chosen = getChosenSizes(sizes);
        if (!chosen) throw new Error('Expected widths to remember');
        return chosen;
    }

    it('restores the same widths in the same window', () => {
        const sizes = dragged();
        const restored = applyChosenSizes(fresh(1440), choose(sizes), false, options);
        expect(widths(restored)).toEqual(widths(sizes));
        expect(restored.board.height).toBe(restored.board.width);
        expect(restored.pgn.maxWidth).toBeCloseTo(sizes.pgn.maxWidth);
    });

    for (const width of [900, 1000, 1200, 1439]) {
        it(`fits in a ${width}px window with usable panels`, () => {
            const restored = applyChosenSizes(fresh(width), choose(dragged()), false, options);
            const { underboard, board, pgn, availableWidth } = restored;
            expect(underboard.width + board.width + pgn.width).toBeLessThanOrEqual(
                availableWidth + 0.01,
            );
            expect(underboard.width).toBeGreaterThanOrEqual(underboard.minWidth);
            expect(pgn.width).toBeGreaterThanOrEqual(pgn.minWidth);
            expect(board.width).toBeGreaterThanOrEqual(board.minWidth);
        });
    }

    it('keeps the proportions in a bigger window', () => {
        window.innerHeight = 1400;
        const sizes = dragged();
        const restored = applyChosenSizes(fresh(1900), choose(sizes), false, options);
        const share = (s: AreaSizes) =>
            [s.underboard, s.board, s.pgn].map((area) => area.width / s.availableWidth);
        share(restored).forEach((value, i) => expect(value).toBeCloseTo(share(sizes)[i]));
    });

    it('gives the panels the width of a board too tall for the window', () => {
        window.innerHeight = 1400;
        const chosen = choose(resizeBoard(fresh(1440), 800, bothVisible, false, options));
        window.innerHeight = 700;
        const { underboard, board, pgn, availableWidth } = applyChosenSizes(
            fresh(1440),
            chosen,
            false,
            options,
        );
        expect(board.width).toBeLessThan(500);
        expect(underboard.width + board.width + pgn.width).toBeCloseTo(availableWidth);
    });

    it('leaves phone and tablet layouts alone', () => {
        for (const width of [390, 700]) {
            const sizes = fresh(width);
            expect(getChosenSizes(sizes)).toBeNull();
            expect(applyChosenSizes(sizes, choose(dragged()), false, options)).toBe(sizes);
        }
    });

    it('stores widths and ignores unusable ones', () => {
        const chosen = choose(dragged());
        saveChosenSizes('test.panelSizes', chosen);
        expect(loadChosenSizes('test.panelSizes')).toEqual(chosen);
        expect(loadChosenSizes('missing')).toBeNull();
        for (const bad of [
            '{',
            '5',
            '{}',
            '{"availableWidth":0,"board":1,"underboard":1,"pgn":1}',
            '{"availableWidth":900,"board":null,"underboard":1,"pgn":1}',
        ]) {
            localStorage.setItem('test.panelSizes', bad);
            expect(loadChosenSizes('test.panelSizes')).toBeNull();
        }
    });
});
