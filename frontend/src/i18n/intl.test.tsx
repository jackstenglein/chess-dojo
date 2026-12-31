/// <reference types="vitest/importMeta" />

import createCache from '@emotion/cache';
import { CacheProvider } from '@emotion/react';
import { render, RenderResult, screen } from '@testing-library/react';
import { NextIntlClientProvider, useTranslations } from 'next-intl';
import { JSX } from 'react';
import { onTestFinished } from 'vitest';
import en from '~/messages/en.json';
import { stripMeta } from './stripMeta';

const messages = stripMeta(en);

export function renderWithIntl(ui: JSX.Element): RenderResult {
    // Vitest reuses the window. Leftover styles slow down role queries in happy-dom.
    const cache = createCache({ key: 'test', speedy: true });
    onTestFinished(() => cache.sheet.flush());
    return render(ui, {
        wrapper: ({ children }) => (
            <CacheProvider value={cache}>
                <NextIntlClientProvider locale='en' messages={messages}>
                    {children}
                </NextIntlClientProvider>
            </CacheProvider>
        ),
    });
}

// Only register this test when Vitest runs this file directly.
if (import.meta.vitest) {
    const { it, expect } = import.meta.vitest;

    it('keeps English translations available after rerender', () => {
        function Duration({ minutes }: { minutes: number }) {
            const t = useTranslations('common');
            return <span>{t('timeMinutes', { minutes })}</span>;
        }

        const view = renderWithIntl(<Duration minutes={5} />);
        expect(screen.getByText('5m')).toBeVisible();
        view.rerender(<Duration minutes={10} />);
        expect(screen.getByText('10m')).toBeVisible();
    });
}
