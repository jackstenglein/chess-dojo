import { describe, expect, it } from 'vitest';
import { detailText, inLastDays, pageSummaries, planText, testSummaries } from './landingStats';

const run = (test: string, rating: number, email?: string, createdAt = '2026-12-18T00:00:00Z') => ({
    visitorId: 'visitor-aaaaaaaa',
    runId: `${test}-${rating}`,
    test: test as 'openings',
    rating,
    sd: 200,
    answers: [],
    createdAt,
    solved: 6,
    total: 12,
    email,
});

describe('landing page stats', () => {
    it('counts what happened in the last days', () => {
        const now = new Date('2026-12-18T12:00:00Z');
        expect(
            inLastDays(
                [{ createdAt: '2026-12-17T00:00:00Z' }, { createdAt: '2026-12-01T00:00:00Z' }, {}],
                7,
                now,
            ),
        ).toBe(1);
    });

    it('sums each test: runs, runs with an email and the average rating', () => {
        const [openings, middlegames] = testSummaries([
            run('openings', 1400, 'a@example.com'),
            run('openings', 1601),
        ]);
        expect(openings).toMatchObject({
            runs: 2,
            withEmail: 1,
            averageRating: 1501,
            averageSolved: 6,
        });
        expect(middlegames).toMatchObject({ runs: 0, averageRating: undefined });
    });

    it('lists every landing page, with test runs on the tactics one', () => {
        const summaries = pageSummaries({
            generatedAt: '2026-12-18T12:00:00Z',
            signups: {
                TACTICS_ASSESSMENT: [
                    { email: 'a@example.com', createdAt: '2026-12-18T00:00:00Z', details: {} },
                    {
                        email: 'b@example.com',
                        details: {},
                        account: { username: 'b', subscriptionStatus: 'NOT_SUBSCRIBED' },
                    },
                ],
                RUSH_DEMO: [],
                LIVE_CLASS: [],
                WC_PREDICTION: [],
                WC_RESULTS: [],
            },
            tacticsRuns: [run('openings', 1400)],
        });
        expect(summaries).toHaveLength(5);
        expect(summaries[0]).toMatchObject({
            total: 2,
            lastWeek: 1,
            accounts: 1,
            subscribed: 0,
            runs: 1,
            runsLastWeek: 1,
        });
        expect(summaries[1].runs).toBeUndefined();
    });

    it('shows what a sign-up sent, without the visitor id or code', () => {
        expect(
            detailText({
                email: 'a@example.com',
                details: { overall: 1400, visitorId: 'v', code: 'TACTICS20', scores: [3, 5] },
            }),
        ).toBe('overall: 1400 · scores: [3,5]');
    });

    it('says whether a sign-up made an account and pays', () => {
        const signup = (account?: { subscriptionStatus: string; subscriptionTier?: string }) => ({
            email: 'a@example.com',
            details: {},
            account: account && { username: 'a', ...account },
        });
        expect(planText(signup())).toBe('No account');
        expect(planText(signup({ subscriptionStatus: 'NOT_SUBSCRIBED' }))).toBe('Free');
        expect(planText(signup({ subscriptionStatus: 'CANCELED' }))).toBe('Canceled');
        expect(
            planText(signup({ subscriptionStatus: 'SUBSCRIBED', subscriptionTier: 'GAME_REVIEW' })),
        ).toBe('Paid · Game Review');
        expect(planText(signup({ subscriptionStatus: 'SUBSCRIBED' }))).toBe('Paid');
    });
});
