import {
    getSubscriptionStatus,
    getSubscriptionTier,
    SubscriptionStatus,
    SubscriptionTier,
    User,
} from '../database/user';
import { FREE_MOVE_CAP_PER_COLOR } from './config';
import { OpeningAccessRole, OpeningCallerRole, OpeningVisibility } from './database';

/** Minimal user fields needed for Openings entitlements. */
export type OpeningsEntitlementUser = Pick<User, 'subscriptionStatus' | 'subscriptionTier'>;

/**
 * Returns true if the user has Core+ Openings entitlements
 * (subscribed with tier at least Basic).
 */
export function isOpeningsCorePlus(user?: OpeningsEntitlementUser): boolean {
    // OpeningsEntitlementUser is a Pick<> of User; status helpers take the full User type.
    const u = user as User | undefined;
    if (getSubscriptionStatus(u) !== SubscriptionStatus.Subscribed) {
        return false;
    }
    const tier = getSubscriptionTier(u);
    return (
        tier === SubscriptionTier.Basic ||
        tier === SubscriptionTier.Lecture ||
        tier === SubscriptionTier.GameReview
    );
}

/**
 * Move cap for a color. `null` means unlimited (Core+).
 */
export function moveCapForUser(user?: OpeningsEntitlementUser): number | null {
    return isOpeningsCorePlus(user) ? null : FREE_MOVE_CAP_PER_COLOR;
}

/**
 * Remaining moves under the free cap, or `null` when unlimited.
 */
export function remainingMoves(
    colorMoveCount: number,
    user?: OpeningsEntitlementUser,
): number | null {
    const cap = moveCapForUser(user);
    if (cap === null) {
        return null;
    }
    return Math.max(0, cap - colorMoveCount);
}

/**
 * Whether writing `proposedMoveCount` additional moves for a color would exceed the free budget.
 * Core+ never exceeds. Invitee edits should not call this against the owner budget.
 */
export function exceedsMoveBudget(
    colorMoveCount: number,
    proposedAdditionalMoves: number,
    user?: OpeningsEntitlementUser,
): boolean {
    const cap = moveCapForUser(user);
    if (cap === null) {
        return false;
    }
    return colorMoveCount + proposedAdditionalMoves > cap;
}

/**
 * Any signed-in user may create or keep public or private repertoires.
 * Username invites remain Core+ via {@link canManageInvites}.
 */
export function canSetVisibility(
    visibility: OpeningVisibility,
    _user?: OpeningsEntitlementUser,
): boolean {
    return visibility === OpeningVisibility.public || visibility === OpeningVisibility.private;
}

/**
 * Only Core+ owners may invite Viewers/Editors.
 * Existing Editors remain after downgrade; this gates *new* invites / share map writes.
 */
export function canManageInvites(user?: OpeningsEntitlementUser): boolean {
    return isOpeningsCorePlus(user);
}

/**
 * Resolves the caller's role on a repertoire.
 */
export function resolveAccessRole(params: {
    owner: string;
    callerUsername: string | undefined;
    access?: Record<string, OpeningAccessRole>;
}): OpeningCallerRole | undefined {
    const { owner, callerUsername, access } = params;
    if (!callerUsername) {
        return undefined;
    }
    if (callerUsername === owner) {
        return OpeningCallerRole.enum.OWNER;
    }
    const role = access?.[callerUsername];
    if (role === OpeningAccessRole.EDITOR) {
        return OpeningCallerRole.enum.EDITOR;
    }
    if (role === OpeningAccessRole.VIEWER) {
        return OpeningCallerRole.enum.VIEWER;
    }
    return undefined;
}

/**
 * Whether the caller may read the repertoire (owner, access, or public).
 */
export function canReadRepertoire(params: {
    owner: string;
    visibility: OpeningVisibility;
    callerUsername: string | undefined;
    access?: Record<string, OpeningAccessRole>;
}): boolean {
    if (params.visibility === OpeningVisibility.public) {
        return true;
    }
    return resolveAccessRole(params) !== undefined;
}

/**
 * Whether the caller may edit PGN / metadata / active / annotations.
 * Owner and Editors only (Viewers read-only). Applies to public and private.
 */
export function canEditRepertoire(params: {
    owner: string;
    callerUsername: string | undefined;
    access?: Record<string, OpeningAccessRole>;
}): boolean {
    const role = resolveAccessRole(params);
    return role === OpeningCallerRole.enum.OWNER || role === OpeningCallerRole.enum.EDITOR;
}

/**
 * Whether the caller may change visibility, delete, or manage the share map.
 * Owner only.
 */
export function canAdminRepertoire(params: {
    owner: string;
    callerUsername: string | undefined;
}): boolean {
    return (
        !!params.callerUsername &&
        resolveAccessRole({ ...params, access: undefined }) === OpeningCallerRole.enum.OWNER
    );
}
