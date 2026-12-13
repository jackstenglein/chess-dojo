import { describe, expect, it } from 'vitest';
import { SubscriptionStatus, SubscriptionTier } from '../database/user';
import { FREE_MOVE_CAP_PER_COLOR } from './config';
import { OpeningAccessRole, OpeningVisibility } from './database';
import {
    canEditRepertoire,
    canManageInvites,
    canSetVisibility,
    exceedsMoveBudget,
    isOpeningsCorePlus,
    moveCapForUser,
    remainingMoves,
    resolveAccessRole,
} from './entitlements';

const free = {
    subscriptionStatus: SubscriptionStatus.NotSubscribed,
    subscriptionTier: SubscriptionTier.Free,
};

const core = {
    subscriptionStatus: SubscriptionStatus.Subscribed,
    subscriptionTier: SubscriptionTier.Basic,
};

describe('isOpeningsCorePlus', () => {
    it('is false for free / canceled users', () => {
        expect(isOpeningsCorePlus(free)).toBe(false);
        expect(
            isOpeningsCorePlus({
                subscriptionStatus: SubscriptionStatus.Canceled,
                subscriptionTier: SubscriptionTier.Basic,
            }),
        ).toBe(false);
    });

    it('is true for subscribed Basic+', () => {
        expect(isOpeningsCorePlus(core)).toBe(true);
        expect(
            isOpeningsCorePlus({
                subscriptionStatus: SubscriptionStatus.Subscribed,
                subscriptionTier: SubscriptionTier.GameReview,
            }),
        ).toBe(true);
    });
});

describe('move budget', () => {
    it('caps free users at 150/color and leaves Core+ unlimited', () => {
        expect(moveCapForUser(free)).toBe(FREE_MOVE_CAP_PER_COLOR);
        expect(moveCapForUser(core)).toBeNull();
        expect(remainingMoves(40, free)).toBe(110);
        expect(remainingMoves(40, core)).toBeNull();
        expect(exceedsMoveBudget(140, 20, free)).toBe(true);
        expect(exceedsMoveBudget(140, 20, core)).toBe(false);
    });
});

describe('visibility and invites', () => {
    it('allows private and invites only for Core+', () => {
        expect(canSetVisibility(OpeningVisibility.public, free)).toBe(true);
        expect(canSetVisibility(OpeningVisibility.private, free)).toBe(false);
        expect(canSetVisibility(OpeningVisibility.private, core)).toBe(true);
        expect(canManageInvites(free)).toBe(false);
        expect(canManageInvites(core)).toBe(true);
    });
});

describe('access roles', () => {
    it('resolves owner, editor, viewer, and edit rights', () => {
        expect(
            resolveAccessRole({ owner: 'alice', callerUsername: 'alice' }),
        ).toBe('OWNER');
        expect(
            resolveAccessRole({
                owner: 'alice',
                callerUsername: 'bob',
                access: { bob: OpeningAccessRole.EDITOR },
            }),
        ).toBe('EDITOR');
        expect(
            canEditRepertoire({
                owner: 'alice',
                callerUsername: 'bob',
                access: { bob: OpeningAccessRole.VIEWER },
            }),
        ).toBe(false);
        expect(
            canEditRepertoire({
                owner: 'alice',
                callerUsername: 'bob',
                access: { bob: OpeningAccessRole.EDITOR },
            }),
        ).toBe(true);
    });
});
