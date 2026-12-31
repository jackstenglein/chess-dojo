import {
    SubscriptionStatus,
    SubscriptionTier,
} from '@jackstenglein/chess-dojo-common/src/database/user';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ send: vi.fn() }));

vi.mock('@aws-sdk/client-dynamodb', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    DynamoDBClient: class {
        send = mocks.send;
    },
}));

import { marshall } from '@aws-sdk/util-dynamodb';
import { handler as setCoaches } from './admin/setCoaches';
import { resetWorkshopCourseCache } from './courseAccess';
import { handler as getHomework } from './getHomework';
import { handler as setHomework } from './setHomework';

const PGN = '[Event "HW 1"]\n[FEN "8/8/8/8/8/8/8/K1k5 w - - 0 1"]\n\n*';

function event(fields: object) {
    return {
        requestContext: { authorizer: { jwt: { claims: { 'cognito:username': 'user' } } } },
        ...fields,
    };
}

const getEvent = event({ queryStringParameters: { classId: 'class-1', date: '2026-01-18' } });
const setEvent = event({
    body: JSON.stringify({ classId: 'class-1', date: '2026-01-18', name: 'HW 1', pgn: PGN }),
});

/** Runs a handler with the given user in the database. */
async function run(handler: unknown, handlerEvent: object, user: object, item?: object) {
    mocks.send.mockResolvedValueOnce({ Item: marshall({ username: 'user', ...user }) });
    if (handler === getHomework && !(user as { isAdmin?: boolean }).isAdmin) {
        mocks.send.mockResolvedValueOnce({ Items: [] });
    }
    mocks.send.mockResolvedValueOnce(
        item ? { Item: marshall(item), Attributes: marshall(item) } : {},
    );
    return (handler as (e: object) => Promise<{ statusCode: number; body: string }>)(handlerEvent);
}

const subscribed = (subscriptionTier: SubscriptionTier) => ({
    subscriptionStatus: SubscriptionStatus.Subscribed,
    subscriptionTier,
});

const coachedBy = (username: string) => ({ coaches: [{ username, displayName: 'Coach' }] });

describe('homework handlers', () => {
    beforeEach(() => {
        mocks.send.mockReset();
        resetWorkshopCourseCache();
    });

    it.each([
        ['free', {}],
        ['Core', subscribed(SubscriptionTier.Basic)],
        [
            'canceled Workshops',
            {
                subscriptionStatus: SubscriptionStatus.NotSubscribed,
                subscriptionTier: SubscriptionTier.Lecture,
            },
        ],
    ])('does not return homework to %s members', async (_, user) => {
        const result = await run(getHomework, getEvent, user, { pgn: PGN });
        expect(result.statusCode).toBe(403);
        expect(result.body).not.toContain('HW 1');
        // The user, the workshop catalogue, and the coaches of the class, but not the homework.
        expect(mocks.send).toHaveBeenCalledTimes(3);
    });

    it.each([
        ['Workshops', subscribed(SubscriptionTier.Lecture)],
        ['Sensei Review', subscribed(SubscriptionTier.GameReview)],
        ['admin', { isAdmin: true }],
    ])('returns homework to %s members', async (_, user) => {
        const result = await run(getHomework, getEvent, user, { name: 'HW 1', pgn: PGN });
        expect(result.statusCode).toBe(200);
        expect(JSON.parse(result.body).homework.pgn).toBe(PGN);
        const homeworkCall = mocks.send.mock.calls.at(-1)?.[0].input.Key.id.S;
        expect(homeworkCall).toBe('class-1/2026-01-18');
    });

    it('returns 404 when the recording has no homework', async () => {
        const result = await run(getHomework, getEvent, { isAdmin: true });
        expect(result.statusCode).toBe(404);
    });

    it.each([
        ['members', subscribed(SubscriptionTier.GameReview), undefined],
        ['coaches of other classes', { isCoach: true }, undefined],
        ['members when the class has another coach', {}, coachedBy('someone-else')],
    ])('does not let %s set homework', async (_, user, coaches) => {
        const result = await run(setHomework, setEvent, user, coaches);
        expect(result.statusCode).toBe(403);
        expect(mocks.send).toHaveBeenCalledTimes(2);
        expect(mocks.send.mock.calls[1][0].input.Key).toEqual(
            marshall({ type: 'LIVE_CLASS_COACHES', id: 'class-1' }),
        );
    });

    it('lets coaches of the class set and download its homework', async () => {
        mocks.send.mockResolvedValue({
            Item: marshall({ name: 'HW 1', pgn: PGN }),
            Attributes: marshall({ name: 'HW 1' }),
        });
        for (const [handler, handlerEvent] of [
            [setHomework, setEvent],
            [getHomework, getEvent],
        ]) {
            const result = await run(handler, handlerEvent, {}, coachedBy('user'));
            expect(result.statusCode).toBe(200);
            expect(mocks.send.mock.lastCall?.[0].input.Key.id.S).toBe('class-1/2026-01-18');
        }
    });

    it('only lets admins set coaches', async () => {
        const coaches = [{ username: 'coach', displayName: 'Coach' }];
        const coachesEvent = event({ body: JSON.stringify({ classId: 'class-1', coaches }) });
        const denied = await run(setCoaches, coachesEvent, { isCoach: true });
        expect(denied.statusCode).toBe(403);
        expect(mocks.send).toHaveBeenCalledTimes(1);

        mocks.send.mockReset();
        const saved = await run(setCoaches, coachesEvent, { isAdmin: true }, { coaches });
        expect(JSON.parse(saved.body)).toEqual({ coaches });
    });

    it('saves homework from admins', async () => {
        const result = await run(setHomework, setEvent, { isAdmin: true }, { name: 'HW 1' });
        expect(result.statusCode).toBe(200);
        expect(mocks.send.mock.calls[1][0].input.Key.id.S).toBe('class-1/2026-01-18');
    });
});
