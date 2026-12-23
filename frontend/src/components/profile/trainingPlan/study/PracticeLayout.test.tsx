import { CONTAINER_ID } from '@/board/pgn/resize';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PracticeLayout } from './PracticeLayout';

const theme = createTheme({ cssVariables: true, colorSchemes: { light: true, dark: true } });

let pane = { top: 0, width: 0 };

function setWindow(innerHeight: number, top: number, width: number) {
    vi.stubGlobal('innerHeight', innerHeight);
    pane = { top, width };
}

function renderLayout() {
    render(
        <ThemeProvider theme={theme}>
            <PracticeLayout
                board={<div>Board</div>}
                panel={<div>Panel</div>}
                boardKey='key'
                mode='lesson'
            />
        </ThemeProvider>,
    );
}

function boxHeight(content: string) {
    const box = screen.getByText(content).parentElement;
    if (!box) throw new Error(`Missing layout box for ${content}`);
    return parseFloat(getComputedStyle(box).height);
}

beforeEach(() => {
    vi.stubGlobal('matchMedia', (query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
    }));
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement,
    ) {
        return (this.id === CONTAINER_ID ? pane : { top: 0, width: 0 }) as DOMRect;
    });
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

it('fits the board below the top of the pane, also after a resize', async () => {
    setWindow(1080, 96, 1572);
    renderLayout();
    expect(boxHeight('Board')).toBe(920);
    expect(boxHeight('Panel')).toBe(968);

    setWindow(900, 136, 1572);
    act(() => {
        window.dispatchEvent(new Event('resize'));
    });
    await waitFor(() => expect(boxHeight('Board')).toBe(700));
    expect(boxHeight('Panel')).toBe(748);
});

it('ends the panel at the board toolbar when the width limits the board', () => {
    setWindow(900, 96, 932);
    renderLayout();
    expect(boxHeight('Board')).toBeLessThan(600);
    expect(boxHeight('Panel') - boxHeight('Board')).toBeCloseTo(48);
});

it('fits the actions below the board and above the phone viewport edge', () => {
    setWindow(844, 140, 390);
    renderLayout();
    expect(boxHeight('Board')).toBe(384);
    expect(140 + boxHeight('Board') + 4 + boxHeight('Panel') + 16).toBe(844);
});

it('keeps a readable panel on very short screens', () => {
    setWindow(580, 124, 360);
    renderLayout();
    expect(boxHeight('Panel')).toBeGreaterThanOrEqual(240);
});
