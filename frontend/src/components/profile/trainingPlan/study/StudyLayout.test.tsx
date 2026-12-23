import { renderWithIntl } from '@/i18n/intl.test';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { StudyLayout } from './StudyLayout';

const theme = createTheme({ cssVariables: true, colorSchemes: { light: true, dark: true } });

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

it('preserves the mounted board when the window crosses the catalog breakpoint', () => {
    let wide = true;
    const listeners = new Set<() => void>();
    vi.stubGlobal('matchMedia', (query: string) => ({
        get matches() {
            // Only the md breakpoint follows the window size. Keep the color scheme fixed.
            return query.includes('min-width') ? wide : false;
        },
        media: query,
        addEventListener: (_: string, listener: () => void) => listeners.add(listener),
        removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
        addListener: (listener: () => void) => listeners.add(listener),
        removeListener: (listener: () => void) => listeners.delete(listener),
    }));

    const mounted = vi.fn();
    const unmounted = vi.fn();
    function EditorPaneStandIn() {
        useEffect(() => {
            mounted();
            return unmounted;
        }, []);
        return null;
    }

    renderWithIntl(
        <ThemeProvider theme={theme}>
            <StudyLayout catalog={() => null} catalogOpen onToggleCatalog={() => undefined}>
                <EditorPaneStandIn />
            </StudyLayout>
        </ThemeProvider>,
    );
    expect(mounted).toHaveBeenCalledTimes(1);

    act(() => {
        wide = false;
        listeners.forEach((listener) => listener());
    });
    act(() => {
        wide = true;
        listeners.forEach((listener) => listener());
    });
    expect.soft(unmounted).not.toHaveBeenCalled();
    expect.soft(mounted).toHaveBeenCalledTimes(1);
});

it('keeps the narrow catalog open for navigation and closes it after choosing a game', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
    }));
    vi.useFakeTimers();
    try {
        renderWithIntl(
            <ThemeProvider theme={theme}>
                <StudyLayout
                    catalog={(_, onNavigate) => (
                        <>
                            <button>Switch tab</button>
                            <button onClick={onNavigate}>Open game</button>
                        </>
                    )}
                    hasMilestones
                    catalogOpen
                    onToggleCatalog={() => undefined}
                >
                    Board
                </StudyLayout>
            </ThemeProvider>,
        );
        fireEvent.click(screen.getByRole('button', { name: 'catalog' }));
        fireEvent.click(screen.getByRole('button', { name: 'Switch tab' }));
        await act(() => vi.advanceTimersByTimeAsync(theme.transitions.duration.leavingScreen + 1));
        fireEvent.click(screen.getByRole('button', { name: 'Open game' }));
        await act(() => vi.advanceTimersByTimeAsync(theme.transitions.duration.leavingScreen + 1));
        expect(screen.queryByRole('button', { name: 'Open game' })).toBeNull();
    } finally {
        vi.useRealTimers();
    }
});
