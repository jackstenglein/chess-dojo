import { expect, Page, test } from '@playwright/test';
import { getEnv } from '../../../lib/env';

const API = getEnv('apiBaseUrl');

async function idToken(page: Page): Promise<string> {
    const cookies = await page.context().cookies();
    const cookie = cookies.find((c) => c.name.endsWith('.idToken'));
    if (!cookie) throw new Error('no id token cookie');
    return cookie.value;
}

async function ownCohort(page: Page): Promise<string> {
    const headers = { Authorization: `Bearer ${await idToken(page)}` };
    const user = (await (await page.request.get(`${API}/user`, { headers })).json()) as {
        dojoCohort: string;
    };
    return user.dojoCohort;
}

async function mockStudy(page: Page, cohort: string) {
    const course = {
        type: 'STUDY',
        id: 'reader-master-games',
        name: 'Master Games',
        cohorts: [cohort],
        chapters: [
            {
                name: 'Opening principles',
                modules: [
                    {
                        id: 'opening',
                        name: 'Opening principles',
                        type: 'PGN_VIEWER',
                        pgns: ['1. e4 e5 2. Nf3 *'],
                    },
                ],
            },
        ],
    };
    const task = {
        id: 'reader-study',
        name: 'Study Master Games',
        category: 'Middlegames + Strategy',
        counts: { [cohort]: 1 },
        startCount: 0,
        progressBarSuffix: 'Games',
        material: [{ kind: 'COURSE', courseType: course.type, courseId: course.id }],
    };
    await page.route(`${API}/requirements/ALL_COHORTS*`, (route) =>
        route.fulfill({ json: { requirements: [task] } }),
    );
    await page.route(`${API}/courses/${course.type}/${course.id}`, (route) =>
        route.fulfill({ json: { course, isBlocked: false } }),
    );
    return task;
}

test.describe('Reader overview', () => {
    test('opens an assigned chapter from Learn with progress enabled', async ({ page }) => {
        test.setTimeout(120_000);
        const task = await mockStudy(page, await ownCohort(page));
        await page.setViewportSize({ width: 1920, height: 1080 });
        await page.goto('/');
        await page.getByRole('banner').getByRole('button', { name: 'Learn', exact: true }).click();
        await page.getByRole('menuitem', { name: 'Reader' }).click();
        await expect(page).toHaveURL(/\/study$/);

        const study = page.getByTestId('reader-cohort-study');
        await expect(study.getByRole('heading', { name: task.name })).toBeVisible({
            timeout: 30_000,
        });
        await expect(study.getByTestId('reader-continue')).toContainText(
            'Start · Opening principles',
        );
        await study.getByTestId('reader-continue').click();
        await expect(page).toHaveURL((url) => url.pathname === `/study/${task.id}`);
        await expect(page.getByTestId('study-panel')).toBeVisible({ timeout: 30_000 });
        await expect(page.getByTestId('study-catalog')).toContainText(task.name);
        await expect(page.getByTestId('chessground-board').first()).toBeVisible();
        await expect(page.getByTestId('study-mark-done')).toBeVisible();
        await expect(page.getByTestId('study-browse-notice')).toHaveCount(0);
    });

    test('opens a direct link to another cohort without recording progress', async ({ page }) => {
        test.setTimeout(120_000);
        const cohort = (await ownCohort(page)) === '1500-1600' ? '1600-1700' : '1500-1600';
        const task = await mockStudy(page, cohort);
        await page.goto(`/study/${task.id}?cohort=${cohort}`);
        await expect(page.getByTestId('study-browse-notice')).toBeVisible({ timeout: 30_000 });
        await expect(page.getByTestId('study-catalog')).toContainText(task.name);
        await expect(page.getByTestId('study-mark-done')).toHaveCount(0);
        await expect(page.getByTestId('study-start-timer')).toHaveCount(0);
    });
});
