'use strict';

import {
    OpeningAccessRole,
    OpeningCallerRole,
    OpeningRepertoire,
    OpeningVisibility,
} from '@jackstenglein/chess-dojo-common/src/openings/database';
import {
    canAdminRepertoire,
    canEditRepertoire,
    canReadRepertoire,
    moveCapForUser,
    OpeningsEntitlementUser,
    resolveAccessRole,
} from '@jackstenglein/chess-dojo-common/src/openings/entitlements';
import { ApiError } from '../directoryService/api';
import { getUser } from './database';

export async function loadEntitlementUser(username: string): Promise<OpeningsEntitlementUser> {
    return getUser(username);
}

export function requireReadable(
    repertoire: OpeningRepertoire,
    callerUsername: string | undefined,
): OpeningCallerRole | undefined {
    if (
        !canReadRepertoire({
            owner: repertoire.owner,
            visibility: repertoire.visibility,
            callerUsername,
            access: repertoire.access,
        })
    ) {
        throw new ApiError({
            statusCode: 403,
            publicMessage:
                'This repertoire is private. Ask the owner to make it public or share it with you.',
        });
    }
    return resolveAccessRole({
        owner: repertoire.owner,
        callerUsername,
        access: repertoire.access,
    });
}

export function requireEditable(
    repertoire: OpeningRepertoire,
    callerUsername: string,
): OpeningCallerRole {
    if (
        !canEditRepertoire({
            owner: repertoire.owner,
            callerUsername,
            access: repertoire.access,
        })
    ) {
        throw new ApiError({
            statusCode: 403,
            publicMessage: 'Missing required editor permissions on the repertoire',
        });
    }
    return resolveAccessRole({
        owner: repertoire.owner,
        callerUsername,
        access: repertoire.access,
    })!;
}

export function requireOwner(repertoire: OpeningRepertoire, callerUsername: string): void {
    if (
        !canAdminRepertoire({
            owner: repertoire.owner,
            callerUsername,
        })
    ) {
        throw new ApiError({
            statusCode: 403,
            publicMessage: 'Only the owner can perform this action',
        });
    }
}

export function colorCapFor(user: OpeningsEntitlementUser): number | null {
    return moveCapForUser(user);
}

export type { OpeningAccessRole, OpeningCallerRole, OpeningVisibility };
