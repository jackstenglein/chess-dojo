import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
    getBarsHiddenSizes,
    getNewSizes,
    getSizes,
    resizeSidePanel,
    RESTORE_GUTTER_WIDTH,
} from './resize';

const originalInnerHeight = Object.getOwnPropertyDescriptor(window, 'innerHeight');

afterEach(() => {
    if (originalInnerHeight) {
        Object.defineProperty(window, 'innerHeight', originalInnerHeight);
    }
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

it('uses the available vertical space for the board when side panels can fit', () => {
    Object.defineProperty(window, 'innerHeight', {
        configurable: true,
        writable: true,
        value: 1000,
    });
    const sizes = getSizes(1800, true, false, { showPanelControls: true });
    expect(sizes.board.height).toBe(sizes.board.maxHeight);
    expect(sizes.board.width).toBe(sizes.board.height);
    expect(sizes.underboard.width).toBeGreaterThanOrEqual(100);
    expect(sizes.pgn.width).toBeGreaterThanOrEqual(100);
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
