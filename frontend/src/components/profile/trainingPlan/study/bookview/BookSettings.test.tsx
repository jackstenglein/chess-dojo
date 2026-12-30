import { createTheme, ThemeProvider } from '@mui/material/styles';
import { act, cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bookTypography, panelTypography, useBookSettings } from '../ReaderTypography';

const auth = vi.hoisted(() => ({ user: undefined as { username: string } | undefined }));

vi.mock('@/auth/Auth', () => ({ useAuth: () => ({ user: auth.user }) }));

const theme = createTheme({ cssVariables: true, colorSchemes: { light: true, dark: true } });
const wrapper = ({ children }: { children: ReactNode }) => (
    <ThemeProvider theme={theme}>{children}</ThemeProvider>
);

const SHARED = 'study.bookSettings';
const saved = { font: 'literata', size: 21, spacing: 'loose' };
// The width preset is no longer read.
const stored = JSON.stringify({ ...saved, width: 'narrow' });

function openAs(username?: string) {
    const signIn = (name?: string) => {
        auth.user = name ? { username: name } : undefined;
    };
    signIn(username);
    const { result, rerender } = renderHook(() => useBookSettings(), { wrapper });
    return {
        settings: () => result.current[0],
        change: (settings: Parameters<(typeof result.current)[1]>[0]) =>
            act(() => result.current[1](settings)),
        switchTo: (name?: string) => {
            signIn(name);
            rerender();
        },
    };
}

describe('typography defaults', () => {
    it('uses Literata in Book and Roboto in the other modes', () => {
        expect(bookTypography({})).toEqual({ font: 'literata', spacing: 'regular' });
        expect(panelTypography({})).toEqual({ font: 'roboto', spacing: 'compact' });
    });

    it('applies a chosen font to every mode and keeps the default spacing of each', () => {
        const chosen = { font: 'sourceSerif4' } as const;
        expect(bookTypography(chosen)).toEqual({ ...chosen, spacing: 'regular' });
        expect(panelTypography(chosen)).toEqual({ ...chosen, spacing: 'compact' });
    });
});

describe('Book settings by account', () => {
    beforeEach(() => localStorage.clear());
    afterEach(() => {
        cleanup();
        localStorage.clear();
    });

    it('gives the formerly shared settings to the first account only', () => {
        localStorage.setItem(SHARED, stored);
        const reader = openAs('student');
        expect(reader.settings()).toEqual(saved);
        expect(localStorage.getItem(`${SHARED}:student`)).toBe(stored);
        expect(localStorage.getItem(SHARED)).toBeNull();

        reader.switchTo('other');
        expect(reader.settings()).toEqual({});
        reader.switchTo('student');
        expect(reader.settings()).toEqual(saved);
    });

    it('leaves the shared settings alone until an account signs in', () => {
        localStorage.setItem(SHARED, stored);
        const reader = openAs();
        expect(reader.settings()).toEqual({});
        expect(localStorage.getItem(SHARED)).toBe(stored);
        expect(localStorage).toHaveLength(1);

        reader.switchTo('student');
        expect(reader.settings()).toEqual(saved);
    });

    it('does not replace settings the account already has', () => {
        const own = JSON.stringify({ size: 14 });
        localStorage.setItem(SHARED, stored);
        localStorage.setItem(`${SHARED}:student`, own);
        expect(openAs('student').settings()).toEqual({ size: 14 });
        expect(localStorage.getItem(`${SHARED}:student`)).toBe(own);
        expect(localStorage.getItem(SHARED)).toBe(stored);
    });

    it.each(['not json', 'null', '"large"', '[]'])(
        'starts from the defaults and keeps the unreadable shared value %s',
        (unreadable) => {
            localStorage.setItem(SHARED, unreadable);
            expect(openAs('student').settings()).toEqual({});
            expect(localStorage.getItem(SHARED)).toBe(unreadable);
            expect(localStorage.getItem(`${SHARED}:student`)).toBeNull();
        },
    );

    it('keeps the valid fields of partly invalid settings', () => {
        localStorage.setItem(SHARED, JSON.stringify({ ...saved, size: 99 }));
        expect(openAs('student').settings()).toEqual({ font: 'literata', spacing: 'loose' });
    });

    it('changes one account without touching another', () => {
        const reader = openAs('student');
        reader.change({ font: 'roboto', size: 30, spacing: 'compact' });
        reader.switchTo('other');
        expect(reader.settings()).toEqual({});
        reader.change({ font: 'literata', spacing: 'regular' });
        reader.switchTo('student');
        expect(reader.settings()).toEqual({ font: 'roboto', size: 30, spacing: 'compact' });
    });
});
