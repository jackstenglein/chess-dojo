import { expect, test } from '@playwright/test';

test.describe('Openings home (unauthenticated)', () => {
    // E2E project defaults to a signed-in storageState; clear it for the guest path.
    test.use({ storageState: { cookies: [], origins: [] } });

    test('signed-out visitors are sent to the landing page with openings redirect', async ({
        page,
    }) => {
        await page.goto('/openings');
        // proxy.ts redirects unauthenticated scoreboard routes to /?redirectUri=…
        await expect(page).toHaveURL(/redirectUri=%2Fopenings/);
        await expect(page.getByTestId('title')).toContainText('Your personal training program');
        await expect(page.getByRole('link', { name: /Sign Up For Free/i }).first()).toHaveAttribute(
            'href',
            /redirectUri=%2Fopenings/,
        );
    });
});

test.describe('Openings home (authenticated)', () => {
    test('Learn menu includes Openings', async ({ page }) => {
        // Wide enough that Learn stays in the primary navbar (see navbar.spec.ts).
        await page.setViewportSize({ width: 1691, height: 660 });
        await page.goto('/profile');

        const navbar = page.getByTestId('navbar');
        await navbar.getByText('Learn', { exact: false }).click();
        // MUI MenuItem + Next Link exposes menuitem, not link (same as Games submenu).
        const openings = page.getByRole('menuitem', { name: 'Openings' });
        await expect(openings).toBeVisible();
        await openings.click();
        await expect(page).toHaveURL(/\/openings\/?$/);
        await expect(page.getByRole('heading', { name: 'Openings' })).toBeVisible();
    });

    test('home shows repertoire actions', async ({ page }) => {
        await page.goto('/openings');
        await expect(page.getByRole('heading', { name: 'Openings' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'New repertoire' })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Drill' })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Shared with me' })).toBeVisible();
        // Import / Spar live on the repertoire editor (CoveragePanel), not the home page.
        // Suggested repertoires only render when training-plan requirements resolve for the cohort.
    });
});
