import { expect, test } from '@playwright/test';

const navbarStartItems = [
    'Training Plan',
    'Games',
    'Calendar',
    'Tournaments',
    'Live Classes',
    'Learn',
    'Social',
    'Shop',
];

const navbarEndItems = [
    { testId: 'help', name: 'Help' },
    { testId: 'search', name: 'Search Users' },
    { testId: 'Timer', name: 'Timer' },
    { testId: 'whats-new', name: "What's New" },
    { testId: 'Notifications', name: 'Notifications' },
    { testId: 'navbar-profile-button', name: '' },
];

// Every width is 40px more than before the What's New button was added.
const viewPortWidths = [
    { width: 1541, hidden: 0, endHidden: 0 },
    { width: 1539, hidden: 2, endHidden: 0 },
    { width: 1380, hidden: 3, endHidden: 0 },
    { width: 1256, hidden: 4, endHidden: 0 },
    { width: 1039, hidden: 5, endHidden: 0 },
    { width: 849, hidden: 6, endHidden: 0 },
    { width: 719, hidden: 6, endHidden: 1 },
    { width: 679, hidden: 6, endHidden: 2 },
    { width: 623, hidden: 6, endHidden: 3 },
    { width: 606, hidden: 6, endHidden: 4 },
    { width: 566, hidden: 6, endHidden: 5 },
    { width: 541, hidden: 6, endHidden: 6 },
    { width: 489, hidden: 8, endHidden: 6 },
];

test.describe('Navbar (unauthenticated)', () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test('should have limited options when unauthenticated', async ({ page }) => {
        await page.setViewportSize({ width: 1200, height: 660 });
        await page.goto('/');

        const navbar = page.getByTestId('navbar');
        await expect(navbar.getByText('Live Classes')).toBeVisible();
        await expect(navbar.getByText('Tournaments')).toBeVisible();
        await expect(navbar.getByText('Blog')).toBeVisible();
        await expect(navbar.getByText('Shop')).toBeVisible();
        await expect(navbar.getByText('Sign In')).toBeVisible();
        await expect(navbar.getByText('Sign Up').first()).toBeVisible();
        await expect(navbar.getByText('Profile')).not.toBeVisible();
        await expect(navbar.getByText('Sign Out')).not.toBeVisible();

        // Test mobile menu
        await page.setViewportSize({ width: 449, height: 660 });
        await page.getByTestId('navbar-more-button').click();

        const menu = page.locator('#menu-appbar');
        await expect(menu.getByRole('menuitem', { name: /Live Classes/ })).toBeVisible();
        await expect(menu.getByRole('menuitem', { name: 'Tournaments' })).toBeVisible();
        await expect(menu.getByRole('menuitem', { name: 'Blog' })).toBeVisible();
        await expect(menu.getByRole('menuitem', { name: 'Shop' })).toBeVisible();
        await expect(menu.getByRole('menuitem', { name: 'Sign In' })).toBeVisible();
        await expect(menu.getByRole('menuitem', { name: 'Sign Up' })).toBeVisible();
        await expect(menu.getByRole('menuitem', { name: 'Profile' })).not.toBeVisible();
    });
});

test.describe('Navbar Games dropdown', () => {
    test('has Repertoire Spy link that navigates to analysis with explorer param', async ({
        page,
    }) => {
        await page.setViewportSize({ width: 1501, height: 660 });
        await page.goto('/profile');

        const navbar = page.getByTestId('navbar');
        await navbar.getByText('Games').click();
        await page.getByRole('menuitem', { name: 'Repertoire Spy' }).click();

        await expect(page).toHaveURL(/\/games\/analysis\?explorer=player/);
        await expect(
            page.getByRole('tab', { name: 'Repertoire Spy', selected: true }),
        ).toBeVisible();
    });
});

test.describe('Navbar (authenticated)', () => {
    for (const { width, hidden, endHidden } of viewPortWidths) {
        test(`shows correct authenticated items with ${width}px width`, async ({ page }) => {
            await page.setViewportSize({ width, height: 660 });
            await page.goto('/profile');

            const navbar = page.getByTestId('navbar');

            // Check visible start items
            const visibleStartItems = navbarStartItems.slice(0, navbarStartItems.length - hidden);
            for (const item of visibleStartItems) {
                await expect(navbar.getByText(item, { exact: false })).toBeVisible();
            }

            // Check visible end items
            const visibleEndItems = navbarEndItems.slice(endHidden);
            for (const item of visibleEndItems) {
                await expect(page.getByTestId(item.testId)).toBeVisible();
            }

            // Check hidden items in menu
            if (hidden > 0) {
                await page.getByTestId('navbar-more-button').click();
                const menu = page.locator('#menu-appbar');

                const hiddenStartItems = navbarStartItems.slice(navbarStartItems.length - hidden);
                for (const item of hiddenStartItems) {
                    await expect(menu.getByRole('menuitem', { name: item })).toBeVisible();
                }

                const hiddenEndItems = navbarEndItems.slice(0, endHidden);
                for (const item of hiddenEndItems) {
                    if (item.testId === 'search') {
                        // It has no entry of its own here, only the one under Social.
                        await menu.getByRole('menuitem', { name: 'Social' }).click();
                    }
                    if (item.testId !== 'navbar-profile-button') {
                        await expect(menu.getByRole('menuitem', { name: item.name })).toBeVisible();
                    }
                }
            }
        });
    }
});
