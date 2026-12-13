import { expect, test } from '@playwright/test';

test.describe('Openings home', () => {
    test('signed-out visitors see sign-in prompt', async ({ page }) => {
        await page.goto('/openings');
        await expect(page.getByText(/Sign in to build and drill/i)).toBeVisible();
    });

    test('Learn menu includes Openings', async ({ page }) => {
        await page.goto('/');
        const navbar = page.getByTestId('navbar');
        await navbar.getByText('Learn', { exact: false }).click();
        await expect(page.getByRole('link', { name: 'Openings' }).first()).toBeVisible();
    });
});
