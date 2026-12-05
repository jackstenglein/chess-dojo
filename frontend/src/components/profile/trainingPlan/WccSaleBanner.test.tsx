import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import messages from '../../../../messages/en.json';
import { isWccSaleActive, WCC_SALE, WccSaleBanner } from './WccSaleBanner';

function renderBanner() {
    return render(
        <NextIntlClientProvider locale='en' messages={messages}>
            <WccSaleBanner />
        </NextIntlClientProvider>,
    );
}

describe('isWccSaleActive', () => {
    it('runs from the start up to the end', () => {
        expect(isWccSaleActive(new Date(WCC_SALE.start))).toBe(true);
        expect(isWccSaleActive(new Date('2026-12-12T23:00:00-08:00'))).toBe(true);
        expect(isWccSaleActive(new Date(Date.parse(WCC_SALE.start) - 1))).toBe(false);
        expect(isWccSaleActive(new Date(WCC_SALE.end))).toBe(false);
    });
});

describe('WccSaleBanner', () => {
    afterEach(() => {
        cleanup();
        vi.useRealTimers();
        localStorage.clear();
    });

    it('shows the code and links to the prices page during the sale', () => {
        vi.useFakeTimers({ now: new Date('2026-12-05T12:00:00Z'), toFake: ['Date'] });
        renderBanner();
        const banner = screen.getByTestId('wcc-sale-banner');
        expect(banner.textContent).toContain('25% off');
        expect(banner.textContent).toContain('WCC2026');
        expect(screen.getByRole('link').getAttribute('href')).toBe(
            'https://www.chessdojo.club/prices',
        );
    });

    it('stays hidden once dismissed', () => {
        vi.useFakeTimers({ now: new Date('2026-12-05T12:00:00Z'), toFake: ['Date'] });
        renderBanner();
        fireEvent.click(screen.getByLabelText('Dismiss'));
        expect(screen.queryByTestId('wcc-sale-banner')).toBeNull();
        cleanup();
        renderBanner();
        expect(screen.queryByTestId('wcc-sale-banner')).toBeNull();
    });

    it('is hidden outside the sale', () => {
        vi.useFakeTimers({ now: new Date('2026-12-14T00:00:00Z'), toFake: ['Date'] });
        renderBanner();
        expect(screen.queryByTestId('wcc-sale-banner')).toBeNull();
    });
});
