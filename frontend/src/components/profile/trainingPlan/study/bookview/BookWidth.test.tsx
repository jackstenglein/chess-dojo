import { createTheme, ThemeProvider } from '@mui/material/styles';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { DetachedWindowAPI } from 'happy-dom';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import messages from '~/messages/en.json';
import { useBookSettings } from '../ReaderTypography';
import { BookSettings } from './BookSettings';
import { columnWidth, useBookWidth } from './BookWidth';

declare const happyDOM: DetachedWindowAPI;

const mocks = vi.hoisted(() => ({ user: { username: 'student' } }));

vi.mock('@/auth/Auth', () => ({ useAuth: () => ({ user: mocks.user }) }));

const theme = createTheme({ cssVariables: true, colorSchemes: { light: true, dark: true } });

function Providers({ children }: { children: ReactNode }) {
    return (
        <ThemeProvider theme={theme}>
            <NextIntlClientProvider
                locale='en'
                messages={{ study: { bookView: messages.study.bookView } }}
            >
                {children}
            </NextIntlClientProvider>
        </ThemeProvider>
    );
}

function Reader() {
    const [settings, change, size] = useBookSettings();
    const width = useBookWidth();
    return (
        <>
            <div data-testid='column'>{width.css}</div>
            <BookSettings
                settings={settings}
                size={size}
                change={change}
                width={width}
                screen={false}
                toggle={vi.fn()}
                container={() => document.body}
                error={null}
            />
        </>
    );
}

function open() {
    const view = render(<Reader />, { wrapper: Providers });
    fireEvent.click(screen.getByRole('button', { name: 'Book settings' }));
    return view;
}

const slider = () => screen.getByRole<HTMLInputElement>('slider', { name: 'Text width' });
const slide = (value: number) => fireEvent.change(slider(), { target: { value } });
const output = () => screen.getByText('Text width').nextElementSibling;
const column = () => screen.getByTestId('column').textContent;

describe('Book text width', () => {
    beforeEach(() => {
        localStorage.clear();
        mocks.user = { username: 'student' };
    });
    afterEach(() => {
        cleanup();
        localStorage.clear();
    });

    it('maps the width slider to a narrow column, a 64ch midpoint and the full pane', () => {
        const lower = 'calc(min(36ch, 80%) + (min(64ch, 90%) - min(36ch, 80%))';
        const upper = 'calc(min(64ch, 90%) + (100% - min(64ch, 90%))';
        expect(columnWidth(0)).toBe(`${lower} * 0)`);
        expect(columnWidth(25)).toBe(`${lower} * 0.5)`);
        expect(columnWidth(50)).toBe(`${lower} * 1)`);
        expect(columnWidth(75)).toBe(`${upper} * 0.5)`);
        expect(columnWidth(100)).toBe(`${upper} * 1)`);
    });

    it('starts in the middle and ignores the former shared preset', () => {
        localStorage.setItem('study.bookSettings', JSON.stringify({ size: 21, width: 'narrow' }));
        open();
        expect(slider()).toHaveValue('50');
        expect(column()).toBe(columnWidth(50));
        expect(screen.getByRole('slider', { name: 'Text size' })).toHaveValue('21');
    });

    it('starts at full width on a phone and uses the same widths from there', () => {
        const original = window.innerWidth;
        onTestFinished(() => happyDOM.setViewport({ width: original }));
        happyDOM.setViewport({ width: 390 });
        open();
        expect(slider()).toHaveValue('100');
        expect(column()).toBe(columnWidth(100));
        slide(90);
        expect(column()).toBe(columnWidth(90));
    });

    it('updates the column, the shown value and the stored width from one slider', () => {
        open();
        expect(slider()).toHaveAttribute('min', '0');
        expect(slider()).toHaveAttribute('max', '100');
        expect(slider()).toHaveAttribute('step', '1');
        expect(output()).toHaveTextContent(/^50$/);
        for (const value of [75, 100, 0]) {
            slide(value);
            expect(slider()).toHaveValue(String(value));
            expect(output()).toHaveTextContent(new RegExp(`^${value}$`));
            expect(column()).toBe(columnWidth(value));
            expect(localStorage.getItem('study.bookWidth:student')).toBe(String(value));
        }
    });

    it('rounds a fractional stored width without rewriting it', () => {
        localStorage.setItem('study.bookWidth:student', '33.7');
        open();
        expect(slider()).toHaveValue('34');
        expect(output()).toHaveTextContent(/^34$/);
        expect(column()).toBe(columnWidth(34));
        expect(localStorage.getItem('study.bookWidth:student')).toBe('33.7');
    });

    it('restores the saved width for each account after a reload or account switch', () => {
        const view = open();
        slide(0);
        view.unmount();

        const reloaded = open();
        expect(slider()).toHaveValue('0');

        mocks.user = { username: 'other' };
        reloaded.rerender(<Reader />);
        expect(slider()).toHaveValue('50');
        slide(100);

        mocks.user = { username: 'student' };
        reloaded.rerender(<Reader />);
        expect(slider()).toHaveValue('0');
    });

    it('restores the default on Reset only for the current account', () => {
        localStorage.setItem('study.bookWidth:other', '80');
        localStorage.setItem('study.bookWidth:student', '10');
        const view = open();
        expect(slider()).toHaveValue('10');
        fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
        expect(slider()).toHaveValue('50');
        expect(column()).toBe(columnWidth(50));
        view.unmount();

        const reloaded = open();
        expect(slider()).toHaveValue('50');
        mocks.user = { username: 'other' };
        reloaded.rerender(<Reader />);
        expect(slider()).toHaveValue('80');
    });

    it.each(['"wide"', '-5', '101', 'not json'])('falls back to the default for %s', (stored) => {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        onTestFinished(() => {
            vi.restoreAllMocks();
        });
        localStorage.setItem('study.bookWidth:student', stored);
        open();
        expect(slider()).toHaveValue('50');
        expect(column()).toBe(columnWidth(50));
    });
});
